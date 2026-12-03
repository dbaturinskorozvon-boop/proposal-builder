/**
 * Параметры адреса приходят из express разными типами (строка, массив, объект).
 * Для шаблонов нужен плоский набор строк: первое значение массива, остальное — через String.
 */
export function flatQuery(query: Record<string, unknown>): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(query || {})) {
    const one = Array.isArray(value) ? value[0] : value;
    if (one === undefined || one === null || typeof one === "object") continue;
    flat[key] = String(one);
  }
  return flat;
}
