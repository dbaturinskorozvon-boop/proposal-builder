import { Proposal } from "../entities/proposal.entity";

/**
 * Excel русской локали ждёт UTF-8 с BOM, разделитель «;» и запятую в дробях —
 * иначе первая колонка уезжает в одну строку, а суммы становятся текстом (ТЗ 3.6).
 */
export const CSV_HEADER = [
  "Дата (Тюмень)",
  "Время (Тюмень)",
  "Менеджер",
  "Направление",
  "Компания",
  "Тип КП",
  "Ссылка на сделку",
  "ID сделки",
  "Версия",
  "Последняя",
  "Продукт",
  "Допы",
  "Итого",
  "Скидка",
  "Позиций допов",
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
        row.departmentKey,
        row.company,
        row.proposalType,
        row.dealUrl,
        row.dealId,
        row.versionNumber,
        yesNo(row.isLatest),
        csvMoney(row.productTotal),
        csvMoney(row.extrasTotal),
        csvMoney(row.total),
        csvMoney(row.discountAmount),
        row.addonsCount ?? "",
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
