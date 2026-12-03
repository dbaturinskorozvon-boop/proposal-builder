/**
 * Форматирование для страниц: одни и те же функции нужны и шаблону (как helpers), и сборщику
 * модели раздела — числа в заголовках, суммы, даты. Правила русские, как в конструкторе.
 */

export function pluralRu(n: number, forms: [string, string, string]): string {
  const value = Math.abs(Number(n) || 0);
  const tail = value % 100;
  const digit = tail % 10;
  const word =
    tail > 10 && tail < 20 ? forms[2] : digit === 1 ? forms[0] : digit >= 2 && digit <= 4 ? forms[1] : forms[2];
  return `${value} ${word}`;
}

/** деньги: без копеек, разделитель разрядов, рубли */
export function money(value: unknown): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Number(value) || 0)} ₽`;
}

/** «31.10.2026, 18:05» по местному времени сервера; не дату — прочерк */
export function dateTime(value: unknown): string {
  const date = new Date(String(value || ""));
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
