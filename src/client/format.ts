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
