import { Module } from "@nestjs/common";
import { PagesController } from "./pages.controller";

/**
 * Страницы (конструктор, разделы админки, файлы фронтенда) обслуживает само API:
 * один контейнер, один порт. Модуль подключаем последним — его перехватывающий маршрут
 * не должен затенить /api/* и /data.json.
 */
@Module({
    controllers: [PagesController]
})
export class PagesModule {}
