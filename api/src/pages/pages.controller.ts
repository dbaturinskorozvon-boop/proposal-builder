import { Controller, Get, Param, Req, Res } from "@nestjs/common";
import { join } from "path";
import type { Request, Response } from "express";
import { AuthService } from "../auth/auth.service";
import { readSessionCookie } from "../auth/session-auth.guard";
import { renderAdminPage, renderNotFound } from "./admin-layout";
import { sendPublicFile } from "./static-files";
import { ADMIN_SECTIONS, ADMIN_ROOT, sectionByPath, AdminSection } from "./sections";

/**
 * Страницы отдаёт это приложение: один контейнер, один порт. Отдельного веб-сервера
 * для статики нет — был второй контейнер с nginx, от него отказались по решению заказчика.
 *
 * Порядок маршрутов важен: /api/* и /data.json зарегистрированы в своих контроллерах раньше,
 * сюда попадают только адреса страниц и файлов фронтенда.
 */
@Controller()
export class PagesController {
    constructor(private readonly auth: AuthService) {}

    private get webRoot(): string {
        // в контейнере репозиторий смонтирован целиком: /srv/kp (api работает из /srv/kp/api)
        return process.env.KP_WEB_ROOT || join(__dirname, "..", "..", "..");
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
        res.status(404).type("html").send(renderNotFound());
    }

    @Get(`${ADMIN_ROOT.slice(1)}.html`)
    adminOldAddress(@Res() res: Response): void {
        // старый адрес мог остаться в закладках
        res.redirect(301, ADMIN_ROOT);
    }

    @Get(ADMIN_ROOT.slice(1))
    async adminHome(@Req() request: Request, @Res() res: Response): Promise<void> {
        this.adminPage(request, res, null);
    }

    @Get(`${ADMIN_ROOT.slice(1)}/:section`)
    async adminSection(@Param("section") section: string, @Req() request: Request, @Res() res: Response): Promise<void> {
        this.adminPage(request, res, section);
    }

    /** остальное — файлы фронтенда (стили, скрипты, картинки) из каталога репозитория */
    @Get(":file+")
    async asset(@Param() params: Record<string, string>, @Res() res: Response): Promise<void> {
        const path = String(params.file || "");
        if (await sendPublicFile(this.webRoot, path, res)) return;
        res.status(404).type("html").send(renderNotFound());
    }

    private async adminPage(request: Request, res: Response, section: string | null): Promise<void> {
        const user = await this.currentUser(request);
        const role = user ? user.role : null;

        // адреса, которого нет в списке разделов, не существует: 404, а не тихий показ обзора
        if (section && !sectionByPath(section)) {
            res.status(404).type("html").send(renderNotFound());
            return;
        }

        // чужой раздел показываем не будем: уводим на обзор, меню лишнего всё равно не содержит
        const requested = section ? sectionByPath(section) : ADMIN_SECTIONS[0];
        const active = requested && this.canSee(requested, role) ? requested : ADMIN_SECTIONS[0];

        const canSee = (candidate: AdminSection) => this.canSee(candidate, role);
        res.setHeader("Cache-Control", "no-store");       // разделы не кэшируем: роль могла измениться
        res.type("html").send(renderAdminPage(this.webRoot, active, canSee));
    }
}
