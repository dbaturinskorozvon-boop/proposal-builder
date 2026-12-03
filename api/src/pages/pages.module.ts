import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { PagesController } from "./pages.controller";

/**
 * Страницы (конструктор, разделы админки, файлы фронтенда) обслуживает само API:
 * один контейнер, один порт. Модуль подключаем последним — его перехватывающий маршрут
 * не должен затенить /api/* и /data.json.
 *
 * Справочник нужен самому: строки разделов рисует сервер, а не скрипт.
 */
@Module({
    imports: [CatalogModule],
    controllers: [PagesController]
})
export class PagesModule {}
