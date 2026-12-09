/**
 * КОР-2: автоинформатор и шаблонные роботы — разбивка для документа КП и итоги для пересчёта.
 * Формулы и цены шаблонов — как в оригинале (app.js?v=26).
 */
import type { CalcInput } from "./calc-input";
import { asFlag, asInt, asList, num } from "./parse";
const AUTOINFORMER_CALC = { minuteRate: 2.4, asrRate: 1.6, transferRate: 0.25 };
const TEMPLATE_ROBOTS: Record<string, number> = {
  informer: 10000,
  question: 15000,
  warm: 30000,
  leadgen: 30000,
  warmPro: 35000,
};
const TEMPLATE_ROBOT_TRAFFIC_RATES: Record<string, number> = { own: 2.5, internod: 2.6 };
const TEMPLATE_ROBOT_NAMES: Record<string, string> = {
  informer: "Автоинформатор",
  question: "Информирование + вопрос",
  warm: "Теплые продажи",
  leadgen: "Лидогенерация",
  warmPro: "Теплые продажи PRO",
};

/** Строка разбивки расчёта в документе КП: имя, пояснение формулы и сумма. */
export interface Kor2CalcRow {
  name: string;
  desc: string;
  total: number;
}

export interface Kor2CalcDetails {
  ai: { minutes: number; rows: Kor2CalcRow[] } | null;
  tr: { minutes: number; templates: Kor2CalcRow[]; traffic: Kor2CalcRow | null } | null;
}

/** Разбивка расчётов автоинформатора и шаблонных роботов — как в документе оригинала. */
export function kor2CalcDetails(calc: CalcInput): Kor2CalcDetails {
  const answerRate = num(calc.autoInformerAnswerRate) / 100;
  const dialogMinutes = num(calc.autoInformerDialogSeconds) / 60;
  const aiContacts = asInt(calc.autoInformerContacts);
  let ai: Kor2CalcDetails["ai"] = null;
  if (asFlag(calc.showAutoInformer) && aiContacts > 0) {
    const minutes = Math.ceil(aiContacts * answerRate * dialogMinutes);
    const rows: Kor2CalcRow[] = [
      {
        name: "Обзвон роботом",
        desc: `${minutes} мин × ${AUTOINFORMER_CALC.minuteRate} ₽/мин`,
        total: Math.ceil(minutes * AUTOINFORMER_CALC.minuteRate),
      },
    ];
    if (asFlag(calc.autoInformerAsr)) {
      rows.push({
        name: "Распознавание речи",
        desc: `${minutes} мин × ${AUTOINFORMER_CALC.asrRate} ₽/мин`,
        total: Math.ceil(minutes * AUTOINFORMER_CALC.asrRate),
      });
    }
    if (asFlag(calc.autoInformerTransfer)) {
      rows.push({
        name: "Перевод на менеджера",
        desc: `${minutes} мин × ${AUTOINFORMER_CALC.transferRate} ₽/мин`,
        total: Math.ceil(minutes * AUTOINFORMER_CALC.transferRate),
      });
    }
    if (asFlag(calc.autoInformerRecording)) {
      rows.push({
        name: "Запись звонка",
        desc: `${aiContacts} контактов × ${num(calc.autoInformerAnswerRate)}% дозваниваемости × 0,02 ₽`,
        total: Math.ceil(aiContacts * answerRate * 0.02),
      });
    }
    ai = { minutes, rows };
  }

  const trContacts = asInt(calc.templateRobotContacts);
  const selected = asList(calc.templateRobotsSelected).filter((id) => TEMPLATE_ROBOTS[id] !== undefined);
  let tr: Kor2CalcDetails["tr"] = null;
  if (asFlag(calc.showTemplateRobots) && (selected.length > 0 || trContacts > 0)) {
    const minutes = Math.ceil(
      (trContacts * num(calc.templateRobotsAnswerRate)) / 100 / (60 / num(calc.templateRobotsDialogSeconds)),
    );
    const templates = selected.map((id) => ({
      name: TEMPLATE_ROBOT_NAMES[id] ?? id,
      desc: "разовая оплата шаблона",
      total: TEMPLATE_ROBOTS[id],
    }));
    const trafficRate =
      TEMPLATE_ROBOT_TRAFFIC_RATES[String(calc.templateRobotTelephony ?? "")] ?? TEMPLATE_ROBOT_TRAFFIC_RATES.own;
    const telephonyLabel = String(calc.templateRobotTelephony ?? "") === "internod" ? "Интернод" : "своя АТС";
    tr = {
      minutes,
      templates,
      traffic:
        minutes > 0
          ? {
              name: "Трафик",
              desc: `${telephonyLabel}, ${minutes} мин × ${trafficRate} ₽/мин`,
              total: Math.ceil(minutes * trafficRate),
            }
          : null,
    };
  }
  return { ai, tr };
}

export function kor2Totals(calc: CalcInput): { aiTotal: number; trTotal: number } {
  const answerRate = num(calc.autoInformerAnswerRate) / 100;
  const dialogMinutes = num(calc.autoInformerDialogSeconds) / 60;
  const aiContacts = asInt(calc.autoInformerContacts);
  let aiTotal = 0;
  if (asFlag(calc.showAutoInformer) && aiContacts > 0) {
    const requiredMinutes = Math.ceil(aiContacts * answerRate * dialogMinutes);
    aiTotal = Math.ceil(requiredMinutes * AUTOINFORMER_CALC.minuteRate);
    if (asFlag(calc.autoInformerAsr)) aiTotal += Math.ceil(requiredMinutes * AUTOINFORMER_CALC.asrRate);
    if (asFlag(calc.autoInformerTransfer)) aiTotal += Math.ceil(requiredMinutes * AUTOINFORMER_CALC.transferRate);
    // запись звонка: контакты × дозвон% × 0,02 ₽
    if (asFlag(calc.autoInformerRecording)) aiTotal += Math.ceil(aiContacts * answerRate * 0.02);
  }

  const trContacts = asInt(calc.templateRobotContacts);
  const selected = asList(calc.templateRobotsSelected).filter((id) => TEMPLATE_ROBOTS[id] !== undefined);
  const trAnswerRate = num(calc.templateRobotsAnswerRate) / 100;
  const trDialogMinutes = num(calc.templateRobotsDialogSeconds) / 60;
  let trTotal = 0;
  if (asFlag(calc.showTemplateRobots) && (selected.length > 0 || trContacts > 0)) {
    const requiredMinutes = Math.ceil(trContacts * trAnswerRate * trDialogMinutes);
    const trafficRate =
      TEMPLATE_ROBOT_TRAFFIC_RATES[String(calc.templateRobotTelephony ?? "")] ?? TEMPLATE_ROBOT_TRAFFIC_RATES.own;
    trTotal = selected.reduce((sum, id) => sum + TEMPLATE_ROBOTS[id], 0) + Math.ceil(requiredMinutes * trafficRate);
  }
  return { aiTotal, trTotal };
}
