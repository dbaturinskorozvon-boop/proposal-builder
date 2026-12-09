/**
 * Приведение сырых значений формы конструктора к числам, флагам и спискам —
 * как asInt/num/asFlag/asList в оригинале. Внутренний модуль пакета расчёта.
 */
export const asInt = (value: unknown): number => {
  const parsed = parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? parsed : 0;
};
export const num = (value: unknown): number => {
  const parsed = parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : 0;
};
export const asFlag = (value: unknown): boolean => value === true || value === 1 || value === "1" || value === "true";
export const asList = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
export const round = (value: number): number => Math.round(value * 100) / 100;
