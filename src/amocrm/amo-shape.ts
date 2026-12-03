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

export type AmoTag = { id: number; name: string };
export type AmoFieldValue = { value: string; enum_id: number };
export type AmoFieldValues = { field_id: number; field_name: string; values: AmoFieldValue[] };
export type AmoLead = {
  id: number;
  name: string;
  price: number;
  price_with_minor_units: number;
  responsible_user_id: number;
  status_id: number;
  pipeline_id: number;
  created_at: number;
  updated_at: number;
  closed_at: number;
  is_deleted: boolean;
  custom_fields_values: AmoFieldValues[];
  tags: AmoTag[];
};
export type AmoStage = {
  id: number;
  name: string;
  sort: number;
  type: number;
  pipeline_id: number;
  is_won: boolean;
  is_lost: boolean;
};
export type AmoPipeline = { id: number; name: string; sort: number; is_default: boolean; statuses: AmoStage[] };
export type AmoUser = { id: number; name: string; first_name: string; last_name: string };
export type AmoField = { id: number; name: string; type: string; enums: { id: number; value: string; sort: number }[] };

/**
 * Список сделок. Теги приходят отдельно от полей сделки (в _embedded.tags самой сделки), а наша
 * схема берёт только известные поля, поэтому за тегами идём в сырой элемент и приводим его отдельно.
 */
export const amoLeads = (body: unknown): AmoLead[] =>
  rawList(body, "leads").map((entry) => {
    const lead = amoLead.create(entry) as AmoLead;
    const tags = entry && typeof entry === "object" ? (entry as Record<string, any>)._embedded?.tags : null;
    lead.tags = Array.isArray(tags) ? tags.map((tag: unknown) => amoTag.create(tag) as AmoTag) : [];
    return lead;
  });

export const amoStatuses = (body: unknown): AmoStage[] =>
  rawList(body, "statuses").map((entry) => amoStatus.create(entry) as AmoStage);
export const amoPipelines = (body: unknown): AmoPipeline[] =>
  rawList(body, "pipelines").map((entry) => amoPipeline.create(entry) as AmoPipeline);
export const amoFields = (body: unknown): AmoField[] =>
  rawList(body, "custom_fields").map((entry) => amoFieldDefinition.create(entry) as AmoField);
export const amoUsers = (body: unknown): AmoUser[] =>
  rawList(body, "users").map((entry) => amoUser.create(entry) as AmoUser);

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
