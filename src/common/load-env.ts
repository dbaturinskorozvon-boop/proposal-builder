import { config } from "dotenv";
import { readableEnvFile } from "./env-file";

/**
 * Запуск вне контейнера: ключи и путь к базе можно положить в .env рядом с проектом.
 * Импортится первым — переменные должны попасть в process.env до того, как data-source
 * посчитает путь к базе, а AppModule соберёт конфигурацию.
 */
const file = readableEnvFile();
if (file) config({ path: file });
