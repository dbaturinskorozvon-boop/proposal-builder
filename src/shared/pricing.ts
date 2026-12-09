/**
 * Серверный пересчёт сумм КП по прайсу (ТЗ 3.4): зеркало calculate() из public/app.js.
 *
 * Изоморфный модуль: бэкенд импортирует его, Vue-конструктор будет импортировать тот же файл;
 * legacy public/app.js держит зеркало calculate() до фазы 4 (переписывание конструктора).
 * Держать две стороны в ладу помогает приёмочный тест: он гоняет одинаковый расчёт через обе
 * стороны и сверяет итоги.
 * Константы прайса (акции КОР-2, тарифы телефонии, роботы) продублированы из app.js сознательно:
 * справочник data.json хранит только тарифы лицензий, минуты и допы, а акции и роботы — код.
 *
 * Типы — из схем Superstruct (Infer), а не из ручных интерфейсов: снимок формы хранит «что бы
 * форма ни прислала» (приведение делает asInt/asFlag/asList), справочник — ровно те пути, которых
 * касается расчёт; неизвестные ключи схема отбрасывает, отсутствующие — undefined.
 */
import {
  any as anyT,
  coerce,
  nullable,
  number as numberT,
  record as recordT,
  string as stringT,
  unknown as unknownT,
  type Infer,
  type Struct,
} from "superstruct";
import { list, maybe, number, numberOr, shape, text } from "./shape";

/** Снимок формы конструктора: поле `calc` КП. Значения приводит расчёт, схема фиксирует состав. */
export const calcInputShape = shape({
  tariff: unknownT(),
  period: unknownT(),
  operatorsCount: unknownT(),
  minutesCount: unknownT(),
  incomingNumbers: unknownT(),
  incomingAtcType: unknownT(),
  atcType: unknownT(),
  atcCount: unknownT(),
  telephonyTypes: unknownT(),
  internodRate: unknownT(),
  internodBilling: unknownT(),
  internodMavAttempts: unknownT(),
  internodCarousel: unknownT(),
  internodNumbers: unknownT(),
  internodNumbersCount: unknownT(),
  internodCityNumber: unknownT(),
  selectedSpecialOffer: unknownT(),
  aiAmdEnabled: unknownT(),
  aiAmdNumbers: unknownT(),
  aiAmdAttempts: unknownT(),
  aiAmdPrice: unknownT(),
  selectedFeatures: unknownT(),
  featureQuantities: unknownT(),
  selectedDiscovery: unknownT(),
  showAutoInformer: unknownT(),
  autoInformerContacts: unknownT(),
  autoInformerAnswerRate: unknownT(),
  autoInformerDialogSeconds: unknownT(),
  autoInformerAsr: unknownT(),
  autoInformerTransfer: unknownT(),
  autoInformerRecording: unknownT(),
  showTemplateRobots: unknownT(),
  templateRobotContacts: unknownT(),
  templateRobotsAnswerRate: unknownT(),
  templateRobotsDialogSeconds: unknownT(),
  classicRobotContacts: unknownT(),
  classicRobotAssembly: unknownT(),
  classicRobotContactsMaxOmni: unknownT(),
  classicRobotAssemblyMaxOmni: unknownT(),
  classicRobotContactsExtended: unknownT(),
  classicRobotAssemblyExtended: unknownT(),
  aiRobotContacts: unknownT(),
  aiRobotAssembly: unknownT(),
  aiRobotContactsMaxOmni: unknownT(),
  aiRobotAssemblyMaxOmni: unknownT(),
  aiRobotContactsExtended: unknownT(),
  aiRobotAssemblyExtended: unknownT(),
  hybridRobotContacts: unknownT(),
  hybridRobotAssembly: unknownT(),
  hybridRobotContactsMaxOmni: unknownT(),
  hybridRobotAssemblyMaxOmni: unknownT(),
  hybridRobotContactsExtended: unknownT(),
  hybridRobotAssemblyExtended: unknownT(),
  humanVoiceContacts: unknownT(),
  humanVoiceAssembly: unknownT(),
  humanVoiceContactsMaxOmni: unknownT(),
  humanVoiceAssemblyMaxOmni: unknownT(),
  humanVoiceContactsExtended: unknownT(),
  humanVoiceAssemblyExtended: unknownT(),
  visiblePeriods: unknownT(),
  startAmount: unknownT(),
  startAmountDesc: unknownT(),
  aiTrainerEnabled: unknownT(),
  aiTrainerTariff: unknownT(),
  aiTrainerPeriod: unknownT(),
  aiTrainerExtraModules: unknownT(),
  scoringToggle: unknownT(),
  scoringBaseSize: unknownT(),
  scoringAttempts: unknownT(),
  scoringMavPrice: unknownT(),
  scoringMarkingPrice: unknownT(),
  scoringTelephonyRate: unknownT(),
  scoringAttemptDuration: unknownT(),
  scoringCutPercent: unknownT(),
  scoringNumberPrice: unknownT(),
  serviceTariff: unknownT(),
  serviceOperatorsCount: unknownT(),
  servicePeriod: unknownT(),
  serviceVisiblePeriods: unknownT(),
  serviceUserPrices: unknownT(),
  serviceBonusDays: unknownT(),
  serviceAiAmdEnabled: unknownT(),
  serviceAiAmdMode: unknownT(),
  serviceAiAmdNumbers: unknownT(),
  serviceAiAmdAttempts: unknownT(),
  serviceAiAmdPrice: unknownT(),
  serviceAiAmdInitiations: unknownT(),
  serviceAiAmdInitiationPrice: unknownT(),
  serviceProductsBanner: unknownT(),
  showDiscoveryTariffs: unknownT(),
  templateRobotsSelected: unknownT(),
  templateRobotTelephony: unknownT(),
});
export type CalcInput = Infer<typeof calcInputShape>;

export const recalcTotalsShape = shape({
  productTotal: number(0),
  extrasTotal: number(0),
  total: number(0),
  periodTotal: number(0),
  monthlyTotal: number(0),
  /** вспомогательные числа расчёта: минуты и входящая АТС — в итог не входят, но видны в карточке */
  minutesMonthly: number(0),
  incomingAtcMonthly: number(0),
  /** разбивка итогов для превью КП: строки документа, сумма которых равна periodTotal */
  licenseTotal: number(0),
  telephonyTotal: number(0),
  featuresTotal: number(0),
  discoveryTotal: number(0),
  autoInformerTotal: number(0),
  robotsTotal: number(0),
});
export type RecalcTotals = Infer<typeof recalcTotalsShape>;

/** полоса тарифа минут: цена за минуту в полосе [min, max] */
const tierShape = shape({ min: number(0), max: number(0), pricePerMin: number(0) });

/** цена фичи: может отсутствовать или быть null — расчёт различает «нет цены» и «ноль» */
const priceOrNull = (): Struct<number | null> =>
  coerce(nullable(numberT()), anyT(), (value: unknown) =>
    value === undefined || value === null ? null : numberOr(value),
  );

/**
 * Снимок справочника data.json, который читает расчёт: типизированы пути, которых касается
 * расчёт (лицензии, минуты, входящие номера и АТС, телефония), плюс текстовые name/description —
 * они нужны лишь подписям в конструкторе и на расчёт не влияют. Битый справочник не роняет пересчёт.
 */
export const catalogViewShape = shape({
  tariffs: maybe(
    shape({
      minutes: maybe(shape({ tiers: list(tierShape) })),
      operatorLicense: maybe(recordT(stringT(), recordT(stringT(), number(0)))),
      incomingNumber: maybe(shape({ setup: number(0), monthly: number(0) })),
      incomingAtcFixed: maybe(recordT(stringT(), number(0))),
      atc: maybe(recordT(stringT(), shape({ price: number(0) }))),
    }),
  ),
  features: maybe(list(shape({ id: text(""), name: text(""), price: priceOrNull(), period: text("") }))),
  discoveryProducts: maybe(
    list(
      shape({
        id: text(""),
        name: text(""),
        description: text(""),
        period: text(""),
        pricingOptions: maybe(list(shape({ id: text(""), name: text(""), price: number(0) }))),
      }),
    ),
  ),
});
export type CatalogView = Infer<typeof catalogViewShape>;

const EASY_START_OFFER_ID = "so-easy-start";
const EASY_START_DAILY_MONTHLY_PRICE = 3600;
const INTERNOD_MAV_ATTEMPT_PRICE = 0.7;
const KOR2_PRO_YEAR_PRICE_FROM_99_OPS = 1600;
const KOR2_PRO_P3_PRICE_20_TO_39 = 2000;
const KOR2_PRO_P3_PRICE_40_PLUS = 1600;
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

/* --- Скоринг базы контактов: формулы оригинала. --- */

export interface ScoringRow {
  name: string;
  value: string;
}

export interface ScoringDetails {
  rows: ScoringRow[];
  note: string;
  netSavings: number;
}

export function scoringDetails(calc: CalcInput): ScoringDetails | null {
  const base = asInt(calc.scoringBaseSize);
  if (base <= 0) return null;
  const attempts = num(calc.scoringAttempts);
  const regulatoryPerAttempt = num(calc.scoringMavPrice) + num(calc.scoringMarkingPrice);
  const attemptMinutes = num(calc.scoringAttemptDuration) / 60;
  const telephonyPerAttempt = num(calc.scoringTelephonyRate) * attemptMinutes;
  const attemptCost = regulatoryPerAttempt + telephonyPerAttempt;
  const numberCost = attempts * attemptCost;
  const cutPercent = num(calc.scoringCutPercent);
  const cutNumbers = Math.round((base * cutPercent) / 100);
  const savings = cutNumbers * numberCost;
  const numberPrice = num(calc.scoringNumberPrice);
  const scoringCost = base * numberPrice;
  const netSavings = savings - scoringCost;
  const roi = scoringCost > 0 ? netSavings / scoringCost : 0;
  const round2 = (value: number): string => (Math.round(value * 100) / 100).toFixed(2);
  return {
    rows: [
      {
        name: `Стоимость 1 попытки (МАВ + маркировка ${round2(regulatoryPerAttempt)} ₽ + телефония ${round2(telephonyPerAttempt)} ₽)`,
        value: `${round2(attemptCost)} ₽`,
      },
      { name: `Обработка 1 номера без скоринга (${attempts} попытки)`, value: `${round2(numberCost)} ₽` },
      { name: `Отсечено номеров (${cutPercent}% от ${base})`, value: String(cutNumbers) },
      { name: "Экономия на недозвонах", value: String(Math.round(savings)) },
      { name: `Затраты на скоринг базы (${base} × ${numberPrice} ₽)`, value: String(Math.round(scoringCost)) },
    ],
    note: `ROI скоринга: ${round2(roi)} — рублей чистой экономии на 1 ₽ затрат`,
    netSavings,
  };
}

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

const asInt = (value: unknown): number => {
  const parsed = parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? parsed : 0;
};
const num = (value: unknown): number => {
  const parsed = parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : 0;
};
const asFlag = (value: unknown): boolean => value === true || value === 1 || value === "1" || value === "true";
const asList = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
const round = (value: number): number => Math.round(value * 100) / 100;

function getMinutesPrice(catalog: CatalogView, minutes: number): number {
  const tiers = catalog.tariffs?.minutes?.tiers || [];
  if (!tiers.length) return 0;
  const tier = tiers.find((item: Record<string, unknown>) => minutes >= asInt(item.min) && minutes <= asInt(item.max));
  return tier ? num(tier.pricePerMin) : num(tiers[tiers.length - 1].pricePerMin);
}

function getTelephonyPrice(calc: CalcInput, type: string, minutes: number): number {
  if (type === "md_extended" && minutes === 10000000) return 126000 * 0.5;
  if (type === "internod") {
    const rate = num(calc.internodRate) || 2.15;
    if (calc.internodBilling === "per_second") return minutes * rate;
    return minutes * rate * 1.4;
  }
  if (type === "md_basic") return minutes * 0.25 * 1.4;
  if (type === "md_basic_second") return minutes * 0.25;
  if (type === "md_extended_fix") return 20000;
  if (type === "md_max_fix") return 40000;

  const tariffs: Record<string, { minPrice: number; tiers: Array<{ min: number; max: number; price: number }> }> = {
    md_extended: {
      minPrice: 6000,
      tiers: [
        { min: 0, max: 1999, price: 3.2 },
        { min: 2000, max: 9999, price: 2.2 },
        { min: 10000, max: 39999, price: 1.7 },
        { min: 40000, max: 59999, price: 1.6 },
        { min: 60000, max: 79999, price: 1.4 },
        { min: 80000, max: 119999, price: 1.3 },
        { min: 120000, max: 399999, price: 0.8 },
        { min: 400000, max: Number.POSITIVE_INFINITY, price: 0.5 },
      ],
    },
    md_max: {
      minPrice: 7000,
      tiers: [
        { min: 0, max: 1999, price: 3.5 },
        { min: 2000, max: 9999, price: 2.5 },
        { min: 10000, max: 39999, price: 2.0 },
        { min: 40000, max: 59999, price: 1.8 },
        { min: 60000, max: 79999, price: 1.6 },
        { min: 80000, max: 119999, price: 1.5 },
        { min: 120000, max: 399999, price: 1.0 },
        { min: 400000, max: Number.POSITIVE_INFINITY, price: 0.8 },
      ],
    },
  };
  const tariff = tariffs[type];
  if (!tariff) return 0;
  const tier = tariff.tiers.find((item) => minutes >= item.min && minutes <= item.max);
  if (!tier) return 0;
  return Math.max(tier.price * minutes, tariff.minPrice);
}

function getLicensePricePerPeriod(catalog: CatalogView, tariff: string, period: string, operators: number): number {
  const base = num(catalog.tariffs?.operatorLicense?.[tariff]?.[period]) || 0;
  // КОР-2: профессиональный тариф от 99 операторов — годовой пакет по 1 600 ₽/мес за оператора
  if (period === "12" && tariff === "pro" && operators >= 99) return KOR2_PRO_YEAR_PRICE_FROM_99_OPS;
  // акция на 3 месяца не распространяется на 99+ операторов — там стандартная цена
  if (period === "3" && tariff === "pro" && operators < 99) {
    if (operators >= 40) return KOR2_PRO_P3_PRICE_40_PLUS;
    if (operators >= 20) return KOR2_PRO_P3_PRICE_20_TO_39;
  }
  return base;
}

function isAiAmdAvailable(telephonyTypes: string[]): boolean {
  return telephonyTypes.some((type) =>
    ["md_extended", "md_extended_fix", "md_basic", "md_basic_second", "internod"].includes(type),
  );
}

function kor2Totals(calc: CalcInput): { aiTotal: number; trTotal: number } {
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

/**
 * Пересчёт итогов КП по снимку расчёта и справочнику. Повторяет calculate() и разбивку
 * buildProposalLogEvent() на продукт/допы: продукт — лицензия и recurring телефонии/входящих за
 * период плюс настройка входящих, остальное — допы.
 */
export function recalcTotals(catalog: CatalogView, calc: CalcInput): RecalcTotals {
  const operators = asInt(calc.operatorsCount);
  const minutes = asInt(calc.minutesCount);
  const incomingNumbers = asInt(calc.incomingNumbers);
  const atcCount = asInt(calc.atcCount);
  const tariff = String(calc.tariff ?? "");
  const period = String(calc.period ?? "");
  const telephonyTypes = asList(calc.telephonyTypes);

  const isDaily = period === "daily";
  const periodMonths = isDaily ? 1 : asInt(period) || 1;

  const licensePricePerPeriod = getLicensePricePerPeriod(catalog, tariff, period, operators);
  const dailyMultiplier = isDaily ? 30 : 1;
  const baseLicenseMonthly = operators * licensePricePerPeriod * dailyMultiplier;
  const easyStartActive =
    isDaily &&
    tariff === "pro" &&
    calc.selectedSpecialOffer === EASY_START_OFFER_ID &&
    baseLicenseMonthly > operators * EASY_START_DAILY_MONTHLY_PRICE;
  const licenseMonthly = easyStartActive ? operators * EASY_START_DAILY_MONTHLY_PRICE : baseLicenseMonthly;
  const licensePeriod = licenseMonthly * periodMonths;

  const minutesMonthly = minutes * getMinutesPrice(catalog, minutes);
  const telephonyMonthly = telephonyTypes.reduce((sum, type) => sum + getTelephonyPrice(calc, type, minutes), 0);
  const hasInternod = telephonyTypes.includes("internod");
  const internodMavAttempts = hasInternod ? asInt(calc.internodMavAttempts) : 0;
  const internodMavMonthly = internodMavAttempts * INTERNOD_MAV_ATTEMPT_PRICE;
  const internodCarouselMonthly = hasInternod && asFlag(calc.internodCarousel) ? 3000 : 0;
  const internodNumbersCount = hasInternod && asFlag(calc.internodNumbers) ? asInt(calc.internodNumbersCount) || 1 : 0;
  const internodNumbersMonthly = internodNumbersCount * 300;
  const internodCityNumberOneTime =
    hasInternod && asFlag(calc.internodNumbers) && asFlag(calc.internodCityNumber) ? internodNumbersCount * 990 : 0;
  const aiAmdActive = isAiAmdAvailable(telephonyTypes) && asFlag(calc.aiAmdEnabled);
  const aiAmdNumbers = aiAmdActive ? asInt(calc.aiAmdNumbers) : 0;
  const aiAmdAttempts = aiAmdActive ? asInt(calc.aiAmdAttempts) : 0;
  const aiAmdMonthly = (aiAmdNumbers * aiAmdAttempts * num(calc.aiAmdPrice)) / 100;
  const moduleMonthly =
    telephonyMonthly + internodMavMonthly + internodCarouselMonthly + internodNumbersMonthly + aiAmdMonthly;
  const incomingSetup = incomingNumbers * num(catalog.tariffs?.incomingNumber?.setup);
  const incomingMonthly = incomingNumbers * num(catalog.tariffs?.incomingNumber?.monthly);

  const incomingAtcFixedPrice =
    calc.incomingAtcType === "incoming_atc"
      ? num(catalog.tariffs?.incomingAtcFixed?.[String(periodMonths)]) || 1500
      : 0;
  const incomingAtcMonthly = calc.incomingAtcType === "incoming_atc" ? 1500 : 0;

  let atcTotal = 0;
  if (calc.atcType !== "none" && calc.atcType !== undefined && calc.atcType !== null) {
    const atcPrice = num(catalog.tariffs?.atc?.[String(calc.atcType)]?.price);
    atcTotal = atcPrice * atcCount;
  }

  let featuresMonthly = 0;
  let featuresOneTime = 0;
  const quantities = (calc.featureQuantities || {}) as Record<string, unknown>;
  asList(calc.selectedFeatures).forEach((featureId) => {
    const feature = (catalog.features || []).find((item) => item.id === featureId);
    if (!feature) return;
    if (feature.price === null || feature.price === undefined) {
      featuresMonthly += asInt(quantities[featureId]);
    } else if (feature.period === "monthly_per_guest" || feature.period === "monthly_per_admin") {
      featuresMonthly += num(feature.price) * (asInt(quantities[featureId]) || 1);
    } else if (feature.period === "dedicated") {
      featuresOneTime += asInt(quantities[featureId]) || num(feature.price);
    } else {
      featuresMonthly += num(feature.price);
    }
  });

  let discoveryMonthly = 0;
  let discoveryOneTime = 0;
  const discovery = (calc.selectedDiscovery || {}) as Record<string, unknown>;
  Object.entries(discovery).forEach(([productId, optionId]) => {
    if (!optionId) return;
    const product = (catalog.discoveryProducts || []).find((item) => item.id === productId);
    if (!product) return;
    const option = (product.pricingOptions || []).find((item: Record<string, unknown>) => item.id === String(optionId));
    if (!option) return;
    if (product.period === "per_contact") discoveryOneTime += num(option.price);
    else discoveryMonthly += num(option.price);
  });

  const monthlyTotal =
    licenseMonthly + moduleMonthly + incomingMonthly + incomingAtcMonthly + featuresMonthly + discoveryMonthly;
  const kor2 = kor2Totals(calc);
  const periodTotal =
    licensePeriod +
    (moduleMonthly + incomingMonthly + featuresMonthly + discoveryMonthly) * periodMonths +
    incomingSetup +
    incomingAtcFixedPrice +
    atcTotal +
    discoveryOneTime +
    featuresOneTime +
    internodCityNumberOneTime +
    kor2.aiTotal +
    kor2.trTotal;

  // разбивка как в buildProposalLogEvent(): продукт — лицензия, recurring телефонии и входящих за
  // период плюс настройка входящих; остальное — допы
  const productTotal = licensePeriod + (moduleMonthly + incomingMonthly) * periodMonths + incomingSetup;
  return {
    productTotal: round(productTotal),
    extrasTotal: round(periodTotal - productTotal),
    total: round(periodTotal),
    periodTotal,
    monthlyTotal: round(monthlyTotal),
    minutesMonthly: round(minutesMonthly),
    incomingAtcMonthly: round(incomingAtcMonthly),
    // строки превью КП: те же числа, что входят в periodTotal, но по блокам документа
    licenseTotal: round(licensePeriod),
    telephonyTotal: round(
      moduleMonthly * periodMonths + incomingSetup + incomingAtcFixedPrice + atcTotal + internodCityNumberOneTime,
    ),
    featuresTotal: round(featuresMonthly * periodMonths + featuresOneTime),
    discoveryTotal: round(discoveryMonthly * periodMonths + discoveryOneTime),
    autoInformerTotal: round(kor2.aiTotal),
    robotsTotal: round(kor2.trTotal),
  };
}
