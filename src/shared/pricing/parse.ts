/**
 * Приведение сырых значений формы — тонкие обёртки над лист-схемами src/shared/shape:
 * единый источник правила «строка → число/флаг/список», без рукописных parseInt/parseFloat.
 * Внутренний модуль пакета расчёта.
 */
import { flag, int, list, numberOr, text } from "../shape";

export const asInt = (value: unknown): number => int().create(value);
export const num = (value: unknown): number => numberOr(value);
export const asFlag = (value: unknown): boolean => flag().create(value);
export const asList = (value: unknown): string[] => list(text()).create(value);
export const round = (value: number): number => Math.round(value * 100) / 100;
