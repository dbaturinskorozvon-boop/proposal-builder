import { Proposal } from "../entities/proposal.entity";
import { compositionNames } from "./items";
import { snapshotNames } from "../common/utils";

/**
 * Excel русской локали ждёт UTF-8 с BOM, разделитель «;» и запятую в дробях —
 * иначе первая колонка уезжает в одну строку, а суммы становятся текстом (ТЗ 3.6).
 */
export const CSV_HEADER = [
  "Дата (Тюмень)",
  "Время (Тюмень)",
  "Менеджер",
  "РОП",
  "Направление",
  "Компания",
  "Тип КП",
  "Ссылка на сделку",
  "ID сделки",
  "Версия",
  "Последняя",
  "Статус",
  "Продукт",
  "Допы",
  "Итого",
  "Сверка",
  "Скидка",
  "Позиций допов",
  "Состав",
  "Версия прайса",
  "Кем записано",
  "IP",
];

const csvMoney = (value: number | null): string =>
  (Math.round((Number(value) || 0) * 100) / 100).toFixed(2).replace(".", ",");

const cell = (value: unknown): string => {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
};

const yesNo = (value: number): string => (Number(value) === 1 ? "да" : "нет");

const statusLabel = (status: string): string => (status === "draft" ? "черновик" : "выставлено");

/** серверный пересчёт против клиентских сумм (ТЗ 3.4): расхождение или «сходится», пусто — пересчёта не было */
const mismatchCell = (row: Proposal): string => {
  if (!row.clientTotals) return "";
  let client: { productTotal?: number; extrasTotal?: number; total?: number } | null = null;
  try {
    client = JSON.parse(row.clientTotals);
  } catch {
    return "";
  }
  if (!client) return "";
  const diff =
    Math.abs((client.total ?? 0) - row.total) > 1 ||
    Math.abs((client.productTotal ?? 0) - row.productTotal) > 1 ||
    Math.abs((client.extrasTotal ?? 0) - row.extrasTotal) > 1;
  return diff ? `расхождение: клиент ${csvMoney(client.total ?? 0)} / сервер ${csvMoney(row.total)}` : "сходится";
};

const namesCell = (value: unknown): string => {
  let parsed = value;
  if (typeof value === "string" && value) {
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = null;
    }
  }
  return compositionNames(parsed).join("; ");
};

/** время по Тюмени из ISO UTC */
const timeLocal = (iso: string): string => {
  const date = new Date(new Date(iso).getTime() + 5 * 60 * 60 * 1000);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(11, 16);
};

export function proposalsCsv(rows: Proposal[]): string {
  const lines = [CSV_HEADER.map(cell).join(";")];
  for (const row of rows) {
    lines.push(
      [
        row.dayLocal,
        timeLocal(row.createdAt),
        row.managerName,
        snapshotNames(row.ropSnapshot).join("; "),
        row.departmentKey,
        row.company,
        row.proposalType,
        row.dealUrl,
        row.dealId,
        row.versionNumber,
        yesNo(row.isLatest),
        statusLabel(row.status),
        csvMoney(row.productTotal),
        csvMoney(row.extrasTotal),
        csvMoney(row.total),
        mismatchCell(row),
        csvMoney(row.discountAmount),
        row.addonsCount ?? "",
        namesCell(row.composition),
        row.priceVersion,
        row.source,
        row.ip,
      ]
        .map(cell)
        .join(";"),
    );
  }
  // BOM в начале — единственное, что заставляет Excel открыть кириллицу правильно
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
