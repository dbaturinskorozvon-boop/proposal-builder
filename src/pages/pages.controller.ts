import { Controller, Get, Param, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthService } from "../auth/auth.service";
import { CatalogService } from "../catalog/catalog.service";
import { PUBLIC_ROOT } from "../project-root";
import { readSessionCookie } from "../auth/session-auth.guard";
import { changePasswordModel, loginModel, notFoundModel, sectionModel } from "./page-model";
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
  constructor(
    private readonly auth: AuthService,
    private readonly catalog: CatalogService,
  ) {}

  private get assetsRoot(): string {
    // наружу отдаётся только public/: страницы, стили, скрипты, картинки
    return PUBLIC_ROOT;
  }

  private async currentUser(request: Request) {
    return this.auth.userFromToken(readSessionCookie(request));
  }

  /** пункт меню виден тем же людям, которым доступен раздел: права всё равно проверяет API */
  private canSee(section: AdminSection, role: string | null): boolean {
    if (!section.roles) return true;
    return !!role && section.roles.includes(role as any);
  }

  /**
   * Конструктор доступен вошедшим (ТЗ 3.2): автор записи берётся из сессии, поэтому анонимный
   * вход означал бы реестр, где менеджеры — те, чью фамилию выбрали в форме. Без сессии отдаём
   * тот же экран входа, а после входа страница перезагружается уже конструктором.
   */
  @Get()
  async constructorPage(
    @Req() request: Request,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ): Promise<void> {
    const user = await this.currentUser(request);
    if (!user) {
      res.render("login", loginModel(this.assetsRoot, { ...flatQuery(query), gate: "constructor" }));
      return;
    }
    if (user.mustChangePassword) {
      res.render("change_password", changePasswordModel(this.assetsRoot, user));
      return;
    }
    // адрес конструктора — корень сайта: страница КП открывается по главной
    if (await sendPublicFile(this.assetsRoot, "index.html", res)) return;
    res.status(404).render("error", notFoundModel(this.assetsRoot, "Не удалось прочитать страницу конструктора."));
  }

  @Get(`${ADMIN_ROOT.slice(1)}.html`)
  adminOldAddress(@Res() res: Response): void {
    // старый адрес мог остаться в закладках
    res.redirect(301, ADMIN_ROOT);
  }

  @Get(ADMIN_ROOT.slice(1))
  async adminHome(
    @Req() request: Request,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ): Promise<void> {
    // админка переехала на Vue: вошедшим даём новый раздел по умолчанию, анонимам — экран входа
    await this.adminGate(request, query, res, null);
  }

  @Get(`${ADMIN_ROOT.slice(1)}/:section`)
  async adminSection(
    @Req() request: Request,
    @Query() query: Record<string, string>,
    @Param("section") section: string,
    @Res() res: Response,
  ): Promise<void> {
    await this.adminGate(request, query, res, section);
  }

  /**
   * Старый адрес /admin/* живёт пока как вход в Vue-админку: анонимный получает экран входа,
   * с выданным паролем — страницу смены, чужой или несуществующий раздел — 404,
   * вошедшего без ограничений redirects на /admin-vue/<section> (разметку рисует Vue).
   */
  private async adminGate(
    request: Request,
    query: Record<string, string>,
    res: Response,
    section: string | null,
  ): Promise<void> {
    const user = await this.currentUser(request);
    if (section && !sectionByPath(section)) {
      res.status(404).render("error", notFoundModel(this.assetsRoot, "Такого раздела админки нет."));
      return;
    }
    if (!user) {
      res.render("login", loginModel(this.assetsRoot, flatQuery(query)));
      return;
    }
    if (user.mustChangePassword) {
      res.render("change_password", changePasswordModel(this.assetsRoot, user));
      return;
    }
    const active = section && sectionByPath(section) ? sectionByPath(section)! : ADMIN_SECTIONS[0];
    res.redirect(302, `/admin-vue/${active.id}`);
  }

  /**
   * Остальное — файлы фронтенда (стили, скрипты, картинки) из public/. Адрес берётся целиком
   * из запроса, а не из параметров маршрута: `:file+` отдаёт в параметре только последнее
   * колено, и тогда /любой/путь/admin.css отдал бы admin.css вместо 404.
   */
  @Get(":file+")
  async asset(@Req() request: Request, @Query() query: Record<string, string>, @Res() res: Response): Promise<void> {
    const path = decodeURIComponent(request.path.replace(/^\/+/, ""));
    // конструктор по старому адресу тоже проходит через вход: иначе страница открывалась бы в обход него
    if (path === "index.html") {
      await this.constructorPage(request, query, res);
      return;
    }
    if (await sendPublicFile(this.assetsRoot, path, res)) return;
    res.status(404).render("error", notFoundModel(this.assetsRoot, "Страницы или файла с таким адресом нет."));
  }

  /**
   * Страница раздела целиком собирается на сервере (views/…): человек не вошёл — экран входа,
   * вошёл — каркас с меню по роли и готовыми строками раздела. Клиенту нечего досчитывать,
   * поэтому второго кадра «сначала пусто, потом данные» нет.
   */
  private async adminPage(
    request: Request,
    res: Response,
    section: string | null,
    query: Record<string, unknown> = {},
  ): Promise<void> {
    const user = await this.currentUser(request);

    // адреса, которого нет в списке разделов, не существует: 404, а не тихий показ обзора
    if (section && !sectionByPath(section)) {
      res.status(404).render("error", notFoundModel(this.assetsRoot, "Такого раздела админки нет."));
      return;
    }

    res.setHeader("Cache-Control", "no-store"); // разделы не кэшируем: роль могла измениться

    if (!user) {
      // не вошёл: отдаём только экран входа — админной разметки в ответе нет
      res.render("login", loginModel(this.assetsRoot, flatQuery(query)));
      return;
    }

    if (user.mustChangePassword) {
      // выданный пароль пока свой не заменили: API на это отвечает 423, а страницей — форма смены
      res.render("change_password", changePasswordModel(this.assetsRoot, user));
      return;
    }

    // чужой раздел показываем не будем: уводим на обзор, меню лишнего всё равно не содержит
    const requested = section ? sectionByPath(section) : ADMIN_SECTIONS[0];
    const active = requested && this.canSee(requested, user.role) ? requested : ADMIN_SECTIONS[0];
    const doc = await this.catalog.read();

    res.render(
      `sections/${active.id}`,
      sectionModel(
        this.assetsRoot,
        {
          section: active.id,
          query: flatQuery(query),
          catalog: {
            body: Buffer.from(String(doc.content), "base64").toString("utf8"),
            sha: doc.sha,
            updatedAt: doc.updatedAt,
          },
        },
        user,
      ),
    );
  }
}
