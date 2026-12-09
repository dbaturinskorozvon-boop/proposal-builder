/**
 * AI-тренажер: тарифы, модули, цена за период — формулы оригинала.
 */
import type { CalcInput } from "./calc-input";
import { asFlag } from "./parse";
/* --- AI-тренажер: тарифы, модули, цена за период — формулы оригинала. --- */

export interface AiTrainerTariffDef {
  key: string;
  name: string;
  staff: string;
  feature: string;
  monthly: number;
  quarterly: number;
  economy: number;
  dialogs: number;
  modules: Record<string, "included" | "extra">;
}

export const AI_TRAINER_TARIFFS: Record<string, AiTrainerTariffDef> = {
  xs: {
    key: "xs",
    name: "XS",
    staff: "до 10 сотрудников",
    feature: "Безлимитные сценарии",
    monthly: 23000,
    quarterly: 58500,
    economy: 10350,
    dialogs: 100,
    modules: { managerReport: "included", customParams: "extra", dashboard360: "extra" },
  },
  s: {
    key: "s",
    name: "S",
    staff: "до 30 сотрудников",
    feature: "Безлимитные сценарии",
    monthly: 45500,
    quarterly: 116000,
    economy: 20475,
    dialogs: 300,
    modules: { managerReport: "included", customParams: "included", dashboard360: "extra" },
  },
  m: {
    key: "m",
    name: "M",
    staff: "до 70 сотрудников",
    feature: "Безлимитные сценарии",
    monthly: 80500,
    quarterly: 205500,
    economy: 36225,
    dialogs: 700,
    modules: { managerReport: "included", customParams: "included", dashboard360: "included" },
  },
};

export const AI_TRAINER_MODULES = [
  {
    id: "managerReport",
    title: "Отчетность руководителя",
    desc: "Отслеживание средних баллов сотрудников",
    extraPrice: 5000,
  },
  {
    id: "customParams",
    title: "Кастомные параметры оценки",
    desc: "Проверка менеджеров по кастомным оценкам",
    extraPrice: 5000,
  },
  {
    id: "dashboard360",
    title: "Дашборд 360",
    desc: "Аналитика отдела и процесс показателей в разрезе сценариев и навыков сотрудников",
    extraPrice: 5000,
  },
];

const AI_TRAINER_PERIOD_MONTHS: Record<string, number> = { "1": 1, "3": 3, "6": 6, "12": 12 };

export const aiTrainerPeriodMonths = (period: string): number => AI_TRAINER_PERIOD_MONTHS[period] ?? 1;

export function aiTrainerTariffPeriodPrice(tariffKey: string, periodMonths: number): number {
  const tariff = AI_TRAINER_TARIFFS[tariffKey] ?? AI_TRAINER_TARIFFS.xs;
  if (periodMonths === 1) return tariff.monthly;
  return tariff.quarterly * (periodMonths / 3);
}

export interface AiTrainerDetails {
  periodMonths: number;
  periodHeader: string;
  tariff: AiTrainerTariffDef;
  extraMonthly: number;
  extraRows: { name: string; monthly: number; period: number }[];
  totalMonthly: number;
  totalPeriod: number;
}

/** Расчёт AI-тренажера: тариф + подключаемые модули за период — как в документе оригинала. */
export function aiTrainerDetails(calc: CalcInput): AiTrainerDetails | null {
  if (!asFlag(calc.aiTrainerEnabled)) return null;
  const tariff = AI_TRAINER_TARIFFS[String(calc.aiTrainerTariff ?? "")] ?? AI_TRAINER_TARIFFS.xs;
  const periodMonths = aiTrainerPeriodMonths(String(calc.aiTrainerPeriod ?? ""));
  const extras = (calc.aiTrainerExtraModules ?? {}) as Record<string, unknown>;
  let extraMonthly = 0;
  const extraRows: AiTrainerDetails["extraRows"] = [];
  for (const module of AI_TRAINER_MODULES) {
    if (tariff.modules[module.id] === "included") continue;
    if (!extras[module.id]) continue;
    extraMonthly += module.extraPrice;
    extraRows.push({ name: module.title, monthly: module.extraPrice, period: periodMonths });
  }
  const tariffPeriodPrice = aiTrainerTariffPeriodPrice(tariff.key, periodMonths);
  return {
    periodMonths,
    periodHeader: `за ${periodMonths} ${periodMonths === 1 ? "месяц" : periodMonths < 5 ? "месяца" : "месяцев"}`,
    tariff,
    extraMonthly,
    extraRows,
    totalMonthly: tariff.monthly + extraMonthly,
    totalPeriod: tariffPeriodPrice + extraMonthly * periodMonths,
  };
}
