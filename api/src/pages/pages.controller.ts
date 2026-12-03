import { Controller, Get, Param, Query, Req, Res } from "@nestjs/common";
import { join } from "path";
import type { Request, Response } from "express";
import { AuthService } from "../auth/auth.service";
import { CatalogService } from "../catalog/catalog.service";
import { PROJECT_ROOT } from "../project-root";
import { readSessionCookie } from "../auth/session-auth.guard";
import { loginModel, notFoundModel, sectionModel } from "./page-model";
import { sendPublicFile } from "./static-files";
import { ADMIN_SECTIONS, ADMIN_ROOT, sectionByPath, AdminSection } from "./sections";
import { flatQuery } from "./query";

/**
 * Страницы отдаёт это приложение: один контейнер, один порт. Отдельного веб-сервера
 * для статики нет — был второй контейнер с nginx, от него отказались по решению заказчика.
 *
 * Порядок маршрутов важен: /api/* и /data.json зарегистрированы в своих контроллерах раньше,
 * сюда попадают только адреса страниц и файлов фронтенда.
 */
@Controller()
export class PagesController {
    constructor(private readonly auth: AuthService, private readonly catalog: CatalogService) {}

    private get webRoot(): string {
        // разметка и файлы фронтенда лежат в репозитории вокруг api/; в контейнере он смонтирован в /srv/kp
        return PROJECT_ROOT;
    }

    private async currentUser(request: Request) {
        return this.auth.userFromToken(readSessionCookie(request));
    }

    /** пункт меню виден тем же людям, которым доступен раздел: права всё равно проверяет API */
    private canSee(section: AdminSection, role: string | null): boolean {
        if (!section.roles) return true;
        return !!role && section.roles.includes(role as any);
    }

    @Get()
    async constructorPage(@Res() res: Response): Promise<void> {
        // адрес конструктора — корень сайта: страница КП открывается по главной
        if (await sendPublicFile(this.webRoot, "index.html", res)) return;
        res.status(404).render("error", notFoundModel(this.webRoot, "Не удалось прочитать страницу конструктора."));
    }

    @Get(`${ADMIN_ROOT.slice(1)}.html`)
    adminOldAddress(@Res() res: Response): void {
        // старый адрес мог остаться в закладках
        res.redirect(301, ADMIN_ROOT);
    }

    @Get(ADMIN_ROOT.slice(1))
    async adminHome(@Req() request: Request, @Query() query: Record<string, unknown>, @Res() res: Response): Promise<void> {
        this.adminPage(request, res, null, query);
    }

    @Get(`${ADMIN_ROOT.slice(1)}/:section`)
    async adminSection(@Param("section") section: string, @Req() request: Request, @Query() query: Record<string, unknown>, @Res() res: Response): Promise<void> {
        this.adminPage(request, res, section, query);
    }

    /** остальное — файлы фронтенда (стили, скрипты, картинки) из каталога репозитория */
    @Get(":file+")
    async asset(@Param() params: Record<string, string>, @Res() res: Response): Promise<void> {
        const path = String(params.file || "");
        if (await sendPublicFile(this.webRoot, path, res)) return;
        res.status(404).render("error", notFoundModel(this.webRoot, "Страницы или файла с таким адресом нет."));
    }

    /**
     * Страница раздела целиком собирается на сервере (views/…): человек не вошёл — экран входа,
     * вошёл — каркас с меню по роли и готовыми строками раздела. Клиенту нечего досчитывать,
     * поэтому второго кадра «сначала пусто, потом данные» нет.
     */
    private async adminPage(request: Request, res: Response, section: string | null, query: Record<string, unknown> = {}): Promise<void> {
        const user = await this.currentUser(request);

        // адреса, которого нет в списке разделов, не существует: 404, а не тихий показ обзора
        if (section && !sectionByPath(section)) {
            res.status(404).render("error", notFoundModel(this.webRoot, "Такого раздела админки нет."));
            return;
        }

        res.setHeader("Cache-Control", "no-store");       // разделы не кэшируем: роль могла измениться

        if (!user) {
            // не вошёл: отдаём только экран входа — админной разметки в ответе нет
            res.render("login", loginModel(this.webRoot));
            return;
        }

        // чужой раздел показываем не будем: уводим на обзор, меню лишнего всё равно не содержит
        const requested = section ? sectionByPath(section) : ADMIN_SECTIONS[0];
        const active = requested && this.canSee(requested, user.role) ? requested : ADMIN_SECTIONS[0];
        const doc = await this.catalog.read();

        res.render(`sections/${active.id}`, sectionModel(this.webRoot, {
            section: active.id,
            query: flatQuery(query),
            catalog: {
                body: Buffer.from(String(doc.content), "base64").toString("utf8"),
                sha: doc.sha,
                updatedAt: doc.updatedAt,
            },
        }, user));
    }
}
