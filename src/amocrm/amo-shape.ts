import type { Infer } from "superstruct";
import { flag, int, list, number, shape, text } from "../shape/shape";
import { rawList } from "../shape/shape";

/**
 * Схемы ответов amoCRM. Составлены не по документации, а по фактическим ответам нашего аккаунта
 * (замеры — в docs/amocrm-api.md): ответ лежит в `_embedded.<сущность>`, цена duplicated в `price`
 * и `price_with_minor_units`, у этапов нет флагов `is_won`/`is_lost`, значения полей — массив
 * `values` с `value`/`enum_id`. Если amoCRM что-то изменит или пришлёт null вместо объекта,
 * схема отдаст дефолты, и разбор не упадёт.
 */

export const amoEnumValue = shape({
  id: int(-1),
  value: text(""),
  sort: int(0),
});

export const amoFieldDefinition = shape({
  id: int(0),
  name: text(""),
  type: text(""), // text | select | multiselect | date | tracking_data …
  enums: list(amoEnumValue),
});

export const amoFieldValue = shape({
  value: text(""),
  enum_id: int(-1),
});

export const amoFieldValues = shape({
  field_id: int(0),
  field_name: text(""),
  values: list(amoFieldValue),
});

export const amoTag = shape({
  id: int(0),
  name: text(""),
});

export const amoStatus = shape({
  id: int(0),
  name: text(""),
  sort: int(0),
  type: int(0), // 1 — «неразобранное», 0 — обычный этап
  pipeline_id: int(0),
  is_won: flag(false), // в нашем аккаунте флага нет ни у одного этапа
  is_lost: flag(false),
});

export const amoPipeline = shape({
  id: int(0),
  name: text(""),
  sort: int(0),
  is_default: flag(false),
  statuses: list(amoStatus), // заполняется, если пришла с ?with=statuses
});

export const amoLead = shape({
  id: int(0),
  name: text(""),
  price: number(0),
  price_with_minor_units: number(0),
  responsible_user_id: int(0),
  status_id: int(0),
  pipeline_id: int(0),
  created_at: int(0),
  updated_at: int(0),
  closed_at: int(0),
  is_deleted: flag(false),
  custom_fields_values: list(amoFieldValues),
  tags: list(amoTag), // arrives via ?with=tags as _embedded.tags — см. amoLeads()
});

export const amoUser = shape({
  id: int(0),
  name: text(""),
  first_name: text(""),
  last_name: text(""),
});

export const amoAccount = shape({
  id: int(0),
  name: text(""),
  subdomain: text(""),
  currency: text("RUB"),
});

/**
 * Типы выводятся из самих схем: `Infer<typeof amoLead>` — это ровно тот набор полей и ровно те
 * типы, которые гарантирует приведение. Отдельно описывать интерфейс незачем, и расхождение
 * между схемой и типом невозможно: поменял схему — тип поменялся сам.
 */
export type AmoEnumValue = Infer<typeof amoEnumValue>;
export type AmoField = Infer<typeof amoFieldDefinition>;
export type AmoFieldValue = Infer<typeof amoFieldValue>;
export type AmoFieldValues = Infer<typeof amoFieldValues>;
export type AmoTag = Infer<typeof amoTag>;
export type AmoLead = Infer<typeof amoLead>;
export type AmoStage = Infer<typeof amoStatus>;
export type AmoPipeline = Infer<typeof amoPipeline>;
export type AmoUser = Infer<typeof amoUser>;
export type AmoAccount = Infer<typeof amoAccount>;

/**
 * Список сделок. Теги приходят отдельно от полей сделки (в _embedded.tags самой сделки), а наша
 * схема берёт только известные поля, поэтому за тегами идём в сырой элемент и приводим его отдельно.
 */
export const amoLeads = (body: unknown): AmoLead[] =>
  rawList(body, "leads").map((entry) => {
    const lead = amoLead.create(entry);
    const embedded = entry && typeof entry === "object" ? (entry as Record<string, unknown>)["_embedded"] : null;
    const tags = embedded && typeof embedded === "object" ? (embedded as Record<string, unknown>)["tags"] : null;
    lead.tags = Array.isArray(tags) ? tags.map((tag) => amoTag.create(tag)) : [];
    return lead;
  });

export const amoStatuses = (body: unknown): AmoStage[] =>
  rawList(body, "statuses").map((entry) => amoStatus.create(entry));
export const amoPipelines = (body: unknown): AmoPipeline[] =>
  rawList(body, "pipelines").map((entry) => amoPipeline.create(entry));
export const amoFields = (body: unknown): AmoField[] =>
  rawList(body, "custom_fields").map((entry) => amoFieldDefinition.create(entry));
export const amoUsers = (body: unknown): AmoUser[] => rawList(body, "users").map((entry) => amoUser.create(entry));
export const amoAccountInfo = (body: unknown): AmoAccount => amoAccount.create(body);

/** все значения поля сделки по имени (для мультиселектов — несколько строк) */
export const fieldValuesByName = (lead: { custom_fields_values: AmoFieldValues[] }, name: string): string[] =>
  lead.custom_fields_values
    .filter((entry) => entry.field_name === name)
    .flatMap((entry) => entry.values.map((value) => value.value))
    .filter(Boolean);

/** то же по id поля — id постоянные, имена в аккаунте правят */
export const fieldValuesById = (lead: { custom_fields_values: AmoFieldValues[] }, fieldId: number): string[] =>
  lead.custom_fields_values
    .filter((entry) => entry.field_id === fieldId)
    .flatMap((entry) => entry.values.map((value) => value.value))
    .filter(Boolean);

/** сумма сделки: мелкая единица точнее, но её может не быть */
export const leadPrice = (lead: { price: number; price_with_minor_units: number }): number =>
  lead.price_with_minor_units || lead.price || 0;

/** строгость вывода amoCRM-схем: `any` в любом листе ломает сборку на этих строках */
type Exact<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const contractPrice: Exact<AmoLead["price"], number> = true;
const contractFields: Exact<AmoLead["custom_fields_values"], AmoFieldValues[]> = true;
const contractTags: Exact<AmoLead["tags"], AmoTag[]> = true;
const contractStageName: Exact<AmoStage["name"], string> = true;
const contractWon: Exact<AmoStage["is_won"], boolean> = true;
const contractPipelineStatuses: Exact<AmoPipeline["statuses"], AmoStage[]> = true;
const contractEnums: Exact<AmoField["enums"], AmoEnumValue[]> = true;
export const amoShapeContract = [
  contractPrice,
  contractFields,
  contractTags,
  contractStageName,
  contractWon,
  contractPipelineStatuses,
  contractEnums,
];
