import { Controller, Get, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { PUBLIC_ROOT } from "../project-root";
import { sendPublicFile } from "./static-files";
import { ADMIN_ROOT, sectionByPath } from "./sections";

/**
 * Страницы отдаёт это приложение: один контейнер, один порт. Разметку рисует Vue-бандл из
 * public/vue, поэтому серверные контроллеры страниц остались только как редиректы старых
 * адресов и раздача публичных файлов (иконки, robots.txt). hbs-шаблоны удалены на этапе 6.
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

  /**
   * Конструктор доступен вошедшим (ТЗ 3.2): автор записи берётся из сессии, поэтому анонимный
   * вход означал бы реестр, где менеджеры — те, чью фамилию выбрали в форме. Адрес ведёт на
   * Vue-конструктор: гард приложения сам уводит анонимного на вход, а с выданным паролем —
   * на страницу смены.
   */
  @Get()
  constructorPage(@Res() res: Response): void {
    res.redirect(302, "/admin-vue/builder");
  }

  @Get(`${ADMIN_ROOT.slice(1)}.html`)
  adminOldAddress(@Res() res: Response): void {
    // старый адрес мог остаться в закладках
    res.redirect(301, ADMIN_ROOT);
  }

  @Get(ADMIN_ROOT.slice(1))
  adminHome(@Res() res: Response): void {
    res.redirect(302, "/admin-vue/dashboard");
  }

  @Get(`${ADMIN_ROOT.slice(1)}/:section`)
  adminSection(@Param("section") section: string, @Res() res: Response): void {
    // адреса, которого нет в списке разделов, не существует: 404, а не тихий показ обзора
    if (!sectionByPath(section)) {
      res.status(404).send("Такого раздела админки нет.");
      return;
    }
    res.redirect(302, `/admin-vue/${section}`);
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
