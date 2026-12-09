/**
 * Сервисная вкладка: свои цены за пользователя по периодам и бонусные дни.
 */
import type { CalcInput } from "./calc-input";
/* --- Сервисная вкладка: свои цены за пользователя по периодам и бонусные дни. --- */

export const SERVICE_PERIODS = ["daily", "3", "6", "12"];

export function serviceDefaultUserPrice(tariff: Record<string, unknown> | undefined, period: string): number {
  if (period === "daily") return Number(tariff?.daily ?? 0) * 30;
  return Number(tariff?.[period] ?? 0);
}

/** Цена за пользователя: override из формы, иначе дефолт тарифа — как serviceUserPriceFor в оригинале. */
export function serviceUserPriceFor(
  calc: CalcInput,
  tariffs: Record<string, Record<string, unknown>> | undefined,
  tariffKey: string,
  period: string,
): number {
  const tariff = tariffs?.[tariffKey];
  const overrides = (calc.serviceUserPrices ?? {}) as Record<string, unknown>;
  const override = overrides[period];
  const hasOverride = override !== null && override !== undefined && override !== "";
  const value = hasOverride ? Number(override) : serviceDefaultUserPrice(tariff, period);
  return Number.isNaN(value) ? 0 : value;
}
