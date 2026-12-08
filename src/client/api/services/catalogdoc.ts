import type { Infer } from "superstruct";
import {
  catalogHistoryShape,
  catalogMutationShape,
  catalogRestoreShape,
  catalogSaveShape,
  type CatalogHistory,
  type CatalogMutation,
} from "@shared/contracts/catalog.shape";
import { int, jsonTree, list, nullableText, shape, text } from "@shared/shape";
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

const managerShape = shape({
  id: int(),
  name: text(),
  email: nullableText(),
  phone: nullableText(),
  telegram: nullableText(),
  max: nullableText(),
  photo: nullableText(),
  directions: list(text()),
});
const directionShape = shape({ id: text(), name: text(), label: nullableText() });
const offerBonusShape = shape({
  title: text(),
  intro: nullableText(),
  items: list(text()),
});
const specialOfferShape = shape({
  id: text(),
  title: text(),
  description: nullableText(),
  directions: list(text()),
  bonuses: list(offerBonusShape),
});
const bonusShape = shape({
  id: text(),
  icon: nullableText(),
  title: text(),
  description: nullableText(),
  directions: list(text()),
});
/**
 * Весь документ справочника: редактируемые срезы типизированы, служебные (тарифы, возможности,
 * контакты) проходят через jsonTree и сохраняются как есть — правка менеджеров не задевает прайс.
 */
export const catalogContentShape = shape({
  managers: list(managerShape),
  sharedContacts: jsonTree(),
  clientProblems: jsonTree(),
  specialOffers: list(specialOfferShape),
  tariffs: jsonTree(),
  features: jsonTree(),
  discoveryProducts: jsonTree(),
  bonuses: list(bonusShape),
  clientLogos: jsonTree(),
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

/** Сохранение справочника: sha текущей версии защищает от перезаписи чужой правки. */
export const saveCatalog = (content: string, sha: string, message = ""): Promise<CatalogMutation> =>
  request("/api/doc/data.json", catalogMutationShape, {
    method: "PUT",
    body: JSON.stringify(catalogSaveShape.create({ content, sha, message })),
  });

/** История версий справочника: массив строк без обёртки. */
export const listCatalogHistory = (): Promise<CatalogHistory> =>
  request("/api/doc/data.json/history", catalogHistoryShape);

/** Возврат к версии по sha: сервер сам ставит replacedAt/replacedBy. */
export const restoreCatalog = (sha: string): Promise<CatalogMutation> =>
  request("/api/doc/data.json/restore", catalogMutationShape, {
    method: "POST",
    body: JSON.stringify(catalogRestoreShape.create({ sha })),
  });
