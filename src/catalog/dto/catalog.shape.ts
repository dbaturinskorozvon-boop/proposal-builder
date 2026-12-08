import type { Infer } from "superstruct";
import { shape, text } from "../../shape/shape";

/**
 * Тело сохранения прайса: sha базовой версии (конкурентная защита), новое содержимое
 * (строка JSON) и сообщение коммита. Все поля приводятся к строкам; отсутствие sha —
 * отказ сервиса, а не падение схемы.
 */
export const catalogSaveShape = shape({
  sha: text(""),
  content: text(""),
  message: text(""),
});
export type CatalogSaveInput = Infer<typeof catalogSaveShape>;

export const catalogRestoreShape = shape({
  sha: text(""),
});
export type CatalogRestoreInput = Infer<typeof catalogRestoreShape>;
