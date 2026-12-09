import { Controller, Get, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { join } from "path";
import { PROJECT_ROOT, PUBLIC_ROOT } from "../project-root";
import { sendPublicFile } from "./static-files";
import { ADMIN_ROOT, sectionByPath } from "./sections";

/**
 * Страницы отдаёт это приложение: один контейнер, один порт. Разметку рисует Vue-бандл из
 * public/vue на настоящих адресах: / — конструктор КП, /admin/* — разделы админки, /login и
 * /password — формы входа. Старые адреса (/admin-vue/*, /admin.html) уезжают 301 на новые.
 * hbs-шаблоны удалены на этапе 6.
 *
 * Порядок маршрутов важен: /api/* и /data.json зарегистрированы в своих контроллерах раньше,
 * сюда попадают только адреса страниц и файлов фронтенда.
 */
@Controller()
export class PagesController {
  private get assetsRoot(): string {
    // наружу отдаётся только public/: иконки, robots.txt и прочие публичные файлы
    return PUBLIC_ROOT;
  }

  /** Оболочка Vue: index.html без кэша — после деплоя браузер обязан увидеть новые хэши ассетов. */
  private sendShell(res: Response): void {
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(join(PROJECT_ROOT, "public", "vue", "index.html"));
  }

  /** Корень — конструктор КП: главная команда менеджера, открывается сразу, без цепочки редиректов. */
  @Get()
  builderPage(@Res() res: Response): void {
    this.sendShell(res);
  }

  /** /admin.html — старый адрес мог остаться в закладках */
  @Get("admin.html")
  adminOldAddress(@Res() res: Response): void {
    res.redirect(301, ADMIN_ROOT);
  }

  /** /admin — вход в админку; Vue-гард сам уводит на обзор или на форму входа */
  @Get(ADMIN_ROOT.slice(1))
  adminHome(@Res() res: Response): void {
    this.sendShell(res);
  }

  /** /admin/<section> — настоящие адреса разделов: перезагрузка страницы держит адрес */
  @Get(`${ADMIN_ROOT.slice(1)}/:section`)
  adminSection(@Param("section") section: string, @Res() res: Response): void {
    // адреса, которого нет в списке разделов, не существует: 404, а не тихий показ обзора
    if (!sectionByPath(section)) {
      res.status(404).send("Такого раздела админки нет.");
      return;
    }
    this.sendShell(res);
  }

  /** /login и /password — формы входа и принудительной смены пароля */
  @Get(["login", "password"])
  authPages(@Res() res: Response): void {
    this.sendShell(res);
  }

  /** /dev/ui — демонстрация ui-kit: тот же бандл, отдельный корневой компонент */
  @Get("dev/ui")
  devUiPage(@Res() res: Response): void {
    this.sendShell(res);
  }

  /**
   * /admin-vue/* — старый Vue-адрес: одна таблица редиректов на новые. Пустой хвост и
   * неизвестный раздел уезжают в /admin, конструктор — в корень, assets — на /assets
   * (хэш в имени файла не меняется).
   */
  @Get(["admin-vue", "admin-vue/*"])
  adminVueOld(@Req() request: Request, @Res() res: Response): void {
    const tail = request.path.replace(/^\/admin-vue\/?/, "");
    let target = ADMIN_ROOT;
    if (tail === "builder") target = "/";
    else if (tail === "login" || tail === "password") target = `/${tail}`;
    else if (tail === "dev/ui") target = "/dev/ui";
    else if (tail.startsWith("assets/")) target = `/${tail}`;
    else if (tail && sectionByPath(tail)) target = `${ADMIN_ROOT}/${tail}`;
    res.redirect(301, target);
  }

  /**
   * Остальное — файлы фронтенда (иконки, robots.txt) из public/. Адрес берётся целиком
   * из запроса, а не из параметров маршрута: `:file+` отдаёт в параметре только последнее
   * колено, и тогда /любой/путь/robots.txt отдал бы не то, что просили.
   */
  @Get(":file+")
  async asset(@Req() request: Request, @Res() res: Response): Promise<void> {
    const path = decodeURIComponent(request.path.replace(/^\/+/, ""));
    if (await sendPublicFile(this.assetsRoot, path, res)) return;
    res.status(404).send("Страницы или файла с таким адресом нет.");
  }
}
