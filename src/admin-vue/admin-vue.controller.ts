import { Controller, Get, Res } from "@nestjs/common";
import type { Response } from "express";
import { join } from "path";
import { PROJECT_ROOT } from "../project-root";

/**
 * Тестовый маршрут фазы 0: собранное Vue-приложение отдаётся на /admin-vue.
 * Ассеты раздаёт статика в main.ts, здесь — только index.html, иначе прямой заход
 * на маршрут возвращал бы 404 вместо приложения.
 */
@Controller("admin-vue")
export class AdminVueController {
  @Get(["", "/", "*"])
  index(@Res() res: Response): void {
    res.sendFile(join(PROJECT_ROOT, "public", "vue", "index.html"));
  }
}
