/**
 * Формат чисел и дат для Vue-представлений: рубли через Intl, даты — локальным коротким форматом.
 * Суммы округляются до рублей: копейки в админке не показывают, но и не теряются в расчётах.
 */
const moneyFormatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const dateFormatter = new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
const dateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
// проценты держат один знак: денежный формат округляет до целого и съедал бы дробь
const percentFormatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

export const formatMoney = (value: number): string => `${moneyFormatter.format(Math.round(value))} ₽`;

export const formatNumber = (value: number): string => moneyFormatter.format(Math.round(value));

export const formatPercent = (value: number): string => `${percentFormatter.format(Math.round(value * 10) / 10)}%`;

export const formatDate = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateFormatter.format(date);
};

export const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTimeFormatter.format(date);
};

/** Маска телефона +7 (999) 123-45-67: цифры набираются как есть, остальное добирается само. */
export function maskPhone(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits[0] === "8") digits = `7${digits.slice(1)}`;
  if (digits[0] !== "7") digits = `7${digits}`;
  const p = digits.slice(1, 11);
  const [a, b, c, e] = [p.slice(0, 3), p.slice(3, 6), p.slice(6, 8), p.slice(8, 10)];
  let out = "+7";
  if (a) out += ` (${a}`;
  if (b) out += `) ${b}`;
  if (c) out += `-${c}`;
  if (e) out += `-${e}`;
  return out;
}

/** Почта без мусора по краям и без регистра — единая для всех форм нормализация. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Русское склонение числительных: plural(5, ["день","дня","дней"]) → «дней». */
export function plural(count: number, forms: [string, string, string]): string {
  const n = Math.abs(count) % 100;
  const n1 = n % 10;
  if (n > 10 && n < 20) return forms[2];
  if (n1 > 1 && n1 < 5) return forms[1];
  if (n1 === 1) return forms[0];
  return forms[2];
}

/** Длинная дата для документа: «9 декабря 2026 г.», как в оригинале КП. */
export function formatDateLong(iso: string): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" })
    .format(date)
    .replace(/\sг\.$/, "");
}
