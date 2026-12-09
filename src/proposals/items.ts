import { literal, union, type Infer } from "superstruct";
import { clip, numberOr, nullableText, number, shape } from "../shared/shape";

/**
 * Позиция состава КП — строка реестра (ТЗ 3.4, 3.6). Конструктор присылает, из чего сложилось КП:
 * имя как в PDF, категория «продукт/доп-услуга», сумма в месяц и разовая. Суммы строк сходятся
 * с итогами КП; ссылка на прайс (`ref`) — чтобы сервер мог позже пересчитать состав по актуальному
 * прайсу и повторное открытие в конструкторе могли собрать форму заново.
 */
export const proposalItemShape = shape({
  /** ссылка на справочник: "operatorLicense.pro", "feature.auto_redial"; null — цена задана вручную */
  ref: nullableText(120),
  /** имя позиции так, как она показана в КП */
  name: clip(300, ""),
  category: union([literal("product"), literal("addon")]),
  /** сумма позиции в месяц (уже с количеством); contribution = monthly * periodMonths + oneTime */
  monthly: number(0),
  /** разовая сумма позиции */
  oneTime: number(0),
  /** количество (операторы, номера…) — для отчётов, на сумму не влияет */
  qty: number(0),
  /** горизонт расчёта в месяцах */
  periodMonths: number(0),
});
export type ProposalItem = Infer<typeof proposalItemShape>;

/**
 * Состав из тела запроса: массив строк с именем и категорией. Числа приводятся, мусор отбрасывается;
 * если валидных строк нет — null (строка остаётся без состава, как у старых записей).
 */
export function normalizeItems(value: unknown): ProposalItem[] | null {
  if (!Array.isArray(value)) return null;
  const rows: ProposalItem[] = [];
  for (const entry of value.slice(0, 200)) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const item = entry as Record<string, unknown>;
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 300) : "";
    if (!name) continue;
    rows.push({
      ref: typeof item.ref === "string" && item.ref.trim() ? item.ref.trim().slice(0, 120) : null,
      name,
      category: item.category === "addon" ? "addon" : "product",
      monthly: numberOr(item.monthly),
      oneTime: numberOr(item.oneTime),
      qty: numberOr(item.qty, 1) || 1,
      periodMonths: numberOr(item.periodMonths, 1) || 1,
    });
  }
  return rows.length ? rows : null;
}

/** Имена позиций состава — для реестра и CSV; старые записи хранят массив строк, новые — объекты. */
export function compositionNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) =>
      typeof entry === "string"
        ? entry
        : entry && typeof entry === "object"
          ? String((entry as { name?: unknown }).name ?? "")
          : "",
    )
    .map((name) => name.trim())
    .filter(Boolean);
}
