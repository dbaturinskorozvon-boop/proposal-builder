/**
 * Роботы Дискавери: классический, AI, гибридный, HumanVoice — карточки расчёта как в оригинале.
 */
import type { CalcInput } from "./calc-input";
import { asInt } from "./parse";
/* --- Роботы Дискавери: классический, AI, гибридный, HumanVoice — формулы оригинала. --- */

const CLASSIC_ROBOT_CALC = {
  answerRate: 0.5,
  dialogMinutes: 0.5,
  ownTelephonyRate: 1.25,
  contactsPerNumber: 500,
  numberPrice: 10,
  licenseMonthly: 4500,
};

const CLASSIC_ROBOT_MINUTE_RATES: { max: number; rate: number }[] = [
  { max: 2000, rate: 6 },
  { max: 5000, rate: 5.5 },
  { max: 7000, rate: 5 },
  { max: 10000, rate: 4.5 },
  { max: 15000, rate: 4 },
  { max: 20000, rate: 3.67 },
  { max: 30000, rate: 3.33 },
  { max: 40000, rate: 3 },
  { max: 60000, rate: 2.67 },
  { max: 100000, rate: 2.33 },
  { max: Infinity, rate: 2.33 },
];

const CLASSIC_ROBOT_SERVICE_RATES = {
  ownAtcReg: [{ max: Infinity, rate: 0.27 }],
  ownAtcNoRegMax: [
    { max: 2000, rate: 3.5 },
    { max: 5000, rate: 2.5 },
    { max: 7000, rate: 2.5 },
    { max: 10000, rate: 2 },
    { max: 15000, rate: 2 },
    { max: 20000, rate: 2 },
    { max: 30000, rate: 2 },
    { max: 40000, rate: 2 },
    { max: 60000, rate: 1.6 },
    { max: 100000, rate: 1.5 },
    { max: Infinity, rate: 1 },
  ],
  ownAtcNoRegExtended: [
    { max: 2000, rate: 3.2 },
    { max: 5000, rate: 2.2 },
    { max: 7000, rate: 2.2 },
    { max: 10000, rate: 1.7 },
    { max: 15000, rate: 1.7 },
    { max: 20000, rate: 1.7 },
    { max: 30000, rate: 1.7 },
    { max: 40000, rate: 1.7 },
    { max: 60000, rate: 1.4 },
    { max: 100000, rate: 1.3 },
    { max: Infinity, rate: 0.8 },
  ],
};

const CLASSIC_ROBOT_PACKAGES: { minutes: number; name: string }[] = [
  { minutes: 2000, name: "Старт" },
  { minutes: 5000, name: "XS" },
  { minutes: 7000, name: "" },
  { minutes: 10000, name: "S" },
  { minutes: 15000, name: "" },
  { minutes: 20000, name: "M" },
  { minutes: 30000, name: "" },
  { minutes: 40000, name: "L" },
  { minutes: 60000, name: "" },
  { minutes: 100000, name: "Enterprise" },
  { minutes: 200000, name: "" },
];

interface RobotScenarioDef {
  id: string;
  title: string;
  contactsKey: string;
  assemblyKey: string;
  serviceName: string;
  serviceRates: { max: number; rate: number }[];
  trunkOneTime: number;
}

const robotScenarios = (prefix: string): RobotScenarioDef[] => [
  {
    id: "ownAtcReg",
    title: "СВОЯ АТС +регистрация",
    contactsKey: `${prefix}Contacts`,
    assemblyKey: `${prefix}Assembly`,
    serviceName: "СВОЯ АТС + модуль дозвона (25 коп + запись 2 коп)",
    serviceRates: CLASSIC_ROBOT_SERVICE_RATES.ownAtcReg,
    trunkOneTime: 2000,
  },
  {
    id: "ownAtcNoRegMax",
    title: "СВОЯ АТС БЕЗ регистрации (Максимальный с Омни)",
    contactsKey: `${prefix}ContactsMaxOmni`,
    assemblyKey: `${prefix}AssemblyMaxOmni`,
    serviceName: "СВОЯ АТС + модуль дозвона максимальный (Омни)",
    serviceRates: CLASSIC_ROBOT_SERVICE_RATES.ownAtcNoRegMax,
    trunkOneTime: 30000,
  },
  {
    id: "ownAtcNoRegExtended",
    title: "СВОЯ АТС БЕЗ регистрации (Расширенный без Омни)",
    contactsKey: `${prefix}ContactsExtended`,
    assemblyKey: `${prefix}AssemblyExtended`,
    serviceName: "СВОЯ АТС + модуль дозвона расширенный (без Омни)",
    serviceRates: CLASSIC_ROBOT_SERVICE_RATES.ownAtcNoRegExtended,
    trunkOneTime: 10000,
  },
];

export interface RobotFamilyDef {
  key: string;
  label: string;
  markup: number;
  scenarios: RobotScenarioDef[];
}

export const ROBOT_FAMILIES: RobotFamilyDef[] = [
  { key: "classic", label: "Классический робот", markup: 0, scenarios: robotScenarios("classicRobot") },
  { key: "ai", label: "ИИ-робот", markup: 2.5, scenarios: robotScenarios("aiRobot") },
  { key: "hybrid", label: "Гибридный робот", markup: 2.5, scenarios: robotScenarios("hybridRobot") },
  { key: "humanVoice", label: "AI-HumanVoice", markup: 2.5, scenarios: robotScenarios("humanVoice") },
];

export interface RobotCalcRow {
  name: string;
  desc: string;
  total: number;
}

export interface RobotCalcCard {
  title: string;
  rows: RobotCalcRow[];
  note: string;
  total: number;
}

const tierRate = (rates: { max: number; rate: number }[], minutes: number): number =>
  (rates.find((tier) => minutes <= tier.max) ?? rates[rates.length - 1]).rate;

/** Карточки расчёта роботов: минуты, сервис, телефония, номера, лицензия, транк, сборка — как в оригинале. */
export function robotCalcDetails(calc: CalcInput, family: RobotFamilyDef): RobotCalcCard[] {
  const cards: RobotCalcCard[] = [];
  const calcRec = calc as Record<string, unknown>;
  for (const scenario of family.scenarios) {
    const contacts = asInt(calcRec[scenario.contactsKey]);
    if (contacts <= 0) continue;
    const requiredMinutes = Math.ceil(contacts * CLASSIC_ROBOT_CALC.answerRate * CLASSIC_ROBOT_CALC.dialogMinutes);
    const robotPackage = CLASSIC_ROBOT_PACKAGES.find((item) => requiredMinutes <= item.minutes) ?? null;
    const billedMinutes = robotPackage ? robotPackage.minutes : requiredMinutes;
    const minuteRate = tierRate(CLASSIC_ROBOT_MINUTE_RATES, billedMinutes) + family.markup;
    const serviceRate = tierRate(scenario.serviceRates, billedMinutes);
    const packageTotal = Math.ceil(billedMinutes * minuteRate);
    const serviceTotal = Math.ceil(billedMinutes * serviceRate);
    const numbersCount = Math.ceil(contacts / CLASSIC_ROBOT_CALC.contactsPerNumber);
    const telephonyTotal = Math.ceil(requiredMinutes * CLASSIC_ROBOT_CALC.ownTelephonyRate);
    const numbersTotal = numbersCount * CLASSIC_ROBOT_CALC.numberPrice;
    const assemblyOneTime = asInt(calcRec[scenario.assemblyKey]);
    const total =
      packageTotal +
      serviceTotal +
      telephonyTotal +
      numbersTotal +
      CLASSIC_ROBOT_CALC.licenseMonthly +
      scenario.trunkOneTime +
      assemblyOneTime;
    const packageLabel = robotPackage && robotPackage.name ? `«${robotPackage.name}» ` : "";
    const packageNote =
      robotPackage && billedMinutes !== requiredMinutes
        ? `пакет ${packageLabel}${billedMinutes} мин к оплате`
        : `минут к оплате: ${billedMinutes}`;
    cards.push({
      title: scenario.title,
      rows: [
        { name: `Минуты (${billedMinutes} мин × ${minuteRate})`, desc: "", total: packageTotal },
        {
          name: `${scenario.serviceName} (${billedMinutes} мин × ${serviceRate})`,
          desc: "",
          total: serviceTotal,
        },
        {
          name: `Телефония клиента (своя, ${requiredMinutes} мин × 1,25)`,
          desc: "",
          total: telephonyTotal,
        },
        { name: `Номера (${numbersCount} шт × 10 руб)`, desc: "", total: numbersTotal },
        { name: "Лицензия сервиса (месяц)", desc: "", total: CLASSIC_ROBOT_CALC.licenseMonthly },
        {
          name: scenario.trunkOneTime === 30000 ? "Транки (3 шт, разово)" : "Транк (разово)",
          desc: "",
          total: scenario.trunkOneTime,
        },
        { name: "Сборка / интеграция (разово)", desc: "", total: assemblyOneTime },
      ],
      note: `дозвон 50%, диалог 30 сек; расчёт: ${requiredMinutes} мин → ${packageNote}`,
      total,
    });
  }
  return cards;
}
