import { accessSync, constants, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Файл .env — удобство для запуска вне контейнера, а не условие жизни приложения.
 * Он может быть недоступен: лежит с правами 600 и принадлежит root, а проверку гоняет другой
 * пользователь. Ронять процесс из-за этого нельзя: ключи берутся из окружения контейнера, где
 * файла нет вовсе. Возвращаем путь, только если файл действительно читается.
 */
export function readableEnvFile(name = ".env"): string | null {
  const path = join(process.cwd(), name);
  if (!existsSync(path)) return null;
  try {
    accessSync(path, constants.R_OK);
    return path;
  } catch {
    console.warn(`${name} существует, но не читается этим пользователем — настройки берём из окружения`);
    return null;
  }
}
