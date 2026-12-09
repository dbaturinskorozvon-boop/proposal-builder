import { Module } from "@nestjs/common";
import { PagesController } from "./pages.controller";

/**
 * Страницы (оболочка Vue на / и /admin/*, 301 старых адресов, публичные файлы) обслуживает само API: один контейнер,
 * один порт. Модуль подключаем последним — его перехватывающий маршрут :file+
 * не должен затенить /api/* и /data.json. Разметку с этапа 6 рисует Vue из public/vue.
 */
@Module({
  controllers: [PagesController],
})
export class PagesModule {}
