import type { Infer } from "superstruct";
import { int, list, nullableText, shape, text } from "../shared/shape";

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

/**
 * Версии справочника: строка истории без обёртки (массив), размер — байты содержимого.
 * replacedAt/replacedBy заполняются только у версий, которые возвращали обратно.
 */
export const catalogHistoryRowShape = shape({
  sha: text(),
  updatedAt: text(),
  updatedBy: text(),
  replacedAt: nullableText(),
  replacedBy: nullableText(),
  size: int(),
});
export const catalogHistoryShape = list(catalogHistoryRowShape);
export type CatalogHistory = Infer<typeof catalogHistoryShape>;

/** Ответ сохранения и возврата версии: новая sha и время коммита. */
export const catalogMutationShape = shape({ sha: text(), updatedAt: text() });
export type CatalogMutation = Infer<typeof catalogMutationShape>;
