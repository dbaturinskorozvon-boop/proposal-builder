import type { Infer } from "superstruct";
import { int, list, nullableText, shape, text } from "@shared/shape";
import { request } from "../core";

/**
 * Каталог-документ /api/doc/data.json: base64-контент + sha версии. Менеджеры и направления
 * нужны фильтрам отчёта и подписям реестра; тяжёлый список менеджеров не держим в памяти долго.
 */
export const catalogDocShape = shape({
  content: text(),
  sha: text(),
  updatedAt: nullableText(),
});
export type CatalogDoc = Infer<typeof catalogDocShape>;

const managerShape = shape({ id: int(), name: text(), directions: list(text()) });
const directionShape = shape({ id: text(), name: text() });
export const catalogContentShape = shape({
  managers: list(managerShape),
  directions: list(directionShape),
});
export type CatalogContent = Infer<typeof catalogContentShape>;

export const getCatalogDoc = (): Promise<CatalogDoc> => request("/api/doc/data.json", catalogDocShape);

/** Декодирует base64-контент каталога в JSON (структура проверяется схемой). */
export const decodeCatalog = (doc: CatalogDoc): CatalogContent => {
  const bytes = Uint8Array.from(atob(doc.content), (char) => char.charCodeAt(0));
  const json: unknown = JSON.parse(new TextDecoder().decode(bytes));
  return catalogContentShape.create(json);
};
