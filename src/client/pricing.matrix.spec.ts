import { describe, expect, it } from "vitest";
import { calcInputShape, recalcTotals } from "../shared/pricing";
import type { CalcInput } from "../shared/pricing";

/**
 * Матрица эквивалентности цен: наш recalcTotals против формул оригинала (app.js?v=26),
 * транскрибированных ниже независимо от src/shared/pricing.ts. Матрица: дефолт + каждый контрол,
 * переключённый от дефолта, + полные комбинации вкладок. Итоги совпадают до рубля.
 */

const ADMIN = {
  tariffs: {
    operatorLicense: {
      basic: { daily: 450, "3": 2900, "6": 2600, "12": 2400 },
      pro: { daily: 500, "3": 3200, "6": 2800, "12": 2500 },
    },
    minutes: {
      tiers: [
        { min: 0, max: 5000, pricePerMin: 3 },
        { min: 5001, max: 20000, pricePerMin: 2.5 },
        { min: 20001, max: Number.POSITIVE_INFINITY, pricePerMin: 2 },
      ],
    },
    incomingNumber: { setup: 500, monthly: 300 },
    incomingAtcFixed: { "1": 1500, "3": 4500, "6": 9000, "12": 18000 },
    atc: { sip_reg: { price: 10000 }, sip_no_reg: { price: 5000 } },
  },
  features: [
    { id: "f_flat", name: "Флэт", price: 1000, period: "monthly" },
    { id: "f_custom", name: "Кастом", price: null, period: "monthly" },
    { id: "f_guest", name: "Гость", price: 500, period: "monthly_per_guest" },
    { id: "f_ded", name: "Выделенный", price: 30000, period: "dedicated", defaultMonths: 12 },
  ],
  discoveryProducts: [
    {
      id: "d1",
      name: "Продукт 1",
      description: "",
      period: "monthly",
      pricingOptions: [{ id: "o1", name: "Опция 1", price: 50000 }],
    },
    {
      id: "d2",
      name: "Продукт 2",
      description: "",
      period: "per_contact",
      pricingOptions: [{ id: "o2", name: "Опция 2", price: 20000 }],
    },
  ],
};

type State = Record<string, unknown>;

const origInt = (value: unknown): number => parseInt(String(value ?? ""), 10) || 0;
const float = (value: unknown): number => parseFloat(String(value ?? "")) || 0;
const origFlag = (value: unknown): boolean => value === true;
const origList = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

const minutesPrice = (minutes: number): number => {
  const tiers = ADMIN.tariffs.minutes.tiers;
  const tier = tiers.find((item) => minutes >= item.min && minutes <= item.max);
  return tier ? tier.pricePerMin : tiers[tiers.length - 1].pricePerMin;
};

const telephonyPrice = (state: State, type: string, minutes: number): number => {
  if (type === "md_extended" && minutes === 10000000) return 126000 * 0.5;
  if (type === "internod") {
    const rate = float(state.internodRate) || 2.15;
    if (state.internodBilling === "per_second") return minutes * rate;
    return minutes * rate * 1.4;
  }
  if (type === "md_basic") return minutes * 0.25 * 1.4;
  if (type === "md_basic_second") return minutes * 0.25;
  if (type === "md_extended_fix") return 20000;
  if (type === "md_max_fix") return 40000;
  const tariffs: Record<string, { minPrice: number; tiers: Array<[number, number, number]> }> = {
    md_extended: {
      minPrice: 6000,
      tiers: [
        [0, 1999, 3.2],
        [2000, 9999, 2.2],
        [10000, 39999, 1.7],
        [40000, 59999, 1.6],
        [60000, 79999, 1.4],
        [80000, 119999, 1.3],
        [120000, 399999, 0.8],
        [400000, Number.POSITIVE_INFINITY, 0.5],
      ],
    },
    md_max: {
      minPrice: 7000,
      tiers: [
        [0, 1999, 3.5],
        [2000, 9999, 2.5],
        [10000, 39999, 2.0],
        [40000, 59999, 1.8],
        [60000, 79999, 1.6],
        [80000, 119999, 1.5],
        [120000, 399999, 1.0],
        [400000, Number.POSITIVE_INFINITY, 0.8],
      ],
    },
  };
  const tariff = tariffs[type];
  if (!tariff) return 0;
  const tier = tariff.tiers.find(([min, max]) => minutes >= min && minutes <= max);
  if (!tier) return 0;
  return Math.max(tariff.minPrice, minutes * tier[2]);
};

const licensePrice = (state: State, tariff: string, period: string): number => {
  const operators = origInt(state.operatorsCount);
  const base = Number((ADMIN.tariffs.operatorLicense as Record<string, Record<string, number>>)[tariff]?.[period] ?? 0);
  if (period === "12" && tariff === "pro" && operators >= 99) return 1600;
  if (period === "3" && tariff === "pro" && operators < 99) {
    if (operators >= 40) return 1600;
    if (operators >= 20) return 2000;
  }
  return base;
};

const requiredMinutes = (contacts: number, answerRatePercent: unknown, dialogSeconds: unknown): number =>
  Math.ceil(contacts * ((float(answerRatePercent) || 0) / 100) * ((float(dialogSeconds) || 0) / 60));

const origKor2Totals = (state: State): { aiTotal: number; trTotal: number } => {
  const aiContacts = origInt(state.autoInformerContacts);
  let aiTotal = 0;
  if (origFlag(state.showAutoInformer) && aiContacts > 0) {
    const minutes = requiredMinutes(aiContacts, state.autoInformerAnswerRate, state.autoInformerDialogSeconds);
    aiTotal = Math.ceil(minutes * 2.4);
    if (origFlag(state.autoInformerAsr)) aiTotal += Math.ceil(minutes * 1.6);
    if (origFlag(state.autoInformerTransfer)) aiTotal += Math.ceil(minutes * 0.25);
    if (origFlag(state.autoInformerRecording))
      aiTotal += Math.ceil(aiContacts * ((float(state.autoInformerAnswerRate) || 0) / 100) * 0.02);
  }
  const trContacts = origInt(state.templateRobotContacts);
  const prices: Record<string, number> = {
    informer: 10000,
    question: 15000,
    warm: 30000,
    leadgen: 30000,
    warmPro: 35000,
  };
  const selected = origList(state.templateRobotsSelected);
  let trTotal = 0;
  if (origFlag(state.showTemplateRobots) && (selected.length > 0 || trContacts > 0)) {
    const minutes = requiredMinutes(trContacts, state.templateRobotsAnswerRate, state.templateRobotsDialogSeconds);
    const rate = String(state.templateRobotTelephony ?? "") === "internod" ? 2.6 : 2.5;
    trTotal = selected.reduce((sum, id) => sum + (prices[id] ?? 0), 0) + Math.ceil(minutes * rate);
  }
  return { aiTotal, trTotal };
};

/** Формула calculate() оригинала, транскрибированная из app.js. */
const originalTotals = (state: State) => {
  const operators = origInt(state.operatorsCount);
  const minutes = origInt(state.minutesCount);
  const incomingNumbers = origInt(state.incomingNumbers);
  const atcCount = origInt(state.atcCount);
  const isDaily = state.period === "daily";
  const periodMonths = isDaily ? 1 : parseInt(String(state.period));
  const licensePricePerPeriod = licensePrice(state, String(state.tariff ?? ""), String(state.period ?? ""));
  const dailyMultiplier = isDaily ? 30 : 1;
  const baseLicenseMonthly = operators * licensePricePerPeriod * dailyMultiplier;
  const easyStartActive =
    isDaily &&
    state.tariff === "pro" &&
    state.selectedSpecialOffer === "so-easy-start" &&
    baseLicenseMonthly > operators * 3600;
  const licenseMonthly = easyStartActive ? operators * 3600 : baseLicenseMonthly;
  const licensePeriod = licenseMonthly * periodMonths;
  const minutesMonthly = minutes * minutesPrice(minutes);
  const telephonyMonthly = origList(state.telephonyTypes).reduce(
    (sum, type) => sum + telephonyPrice(state, type, minutes),
    0,
  );
  const hasInternod = origList(state.telephonyTypes).includes("internod");
  const internodMavMonthly = hasInternod ? origInt(state.internodMavAttempts) * 0.7 : 0;
  const internodCarouselMonthly = hasInternod && origFlag(state.internodCarousel) ? 3000 : 0;
  const internodNumbersMonthly =
    hasInternod && origFlag(state.internodNumbers) ? (origInt(state.internodNumbersCount) || 1) * 300 : 0;
  const internodCityNumberOneTime =
    hasInternod && origFlag(state.internodNumbers) && origFlag(state.internodCityNumber)
      ? (origInt(state.internodNumbersCount) || 1) * 990
      : 0;
  const aiAmdActive =
    origList(state.telephonyTypes).some((type) =>
      ["md_extended", "md_extended_fix", "md_basic", "md_basic_second", "internod"].includes(type),
    ) && origFlag(state.aiAmdEnabled);
  const aiAmdMonthly = aiAmdActive
    ? (origInt(state.aiAmdNumbers) * origInt(state.aiAmdAttempts) * float(state.aiAmdPrice)) / 100
    : 0;
  const moduleMonthly =
    telephonyMonthly + internodMavMonthly + internodCarouselMonthly + internodNumbersMonthly + aiAmdMonthly;
  const incomingSetup = incomingNumbers * ADMIN.tariffs.incomingNumber.setup;
  const incomingMonthly = incomingNumbers * ADMIN.tariffs.incomingNumber.monthly;
  const incomingAtcFixedPrice =
    state.incomingAtcType === "incoming_atc"
      ? (ADMIN.tariffs.incomingAtcFixed as Record<string, number>)[String(periodMonths)] || 1500
      : 0;
  const incomingAtcMonthly = state.incomingAtcType === "incoming_atc" ? 1500 : 0;
  let atcTotal = 0;
  if (state.atcType !== "none") {
    atcTotal =
      Number((ADMIN.tariffs.atc as Record<string, { price: number }>)[String(state.atcType)]?.price ?? 0) * atcCount;
  }
  let featuresMonthly = 0;
  let featuresOneTime = 0;
  origList(state.selectedFeatures).forEach((id) => {
    const feature = ADMIN.features.find((item) => item.id === id);
    if (!feature) return;
    const quantities = (state.featureQuantities ?? {}) as Record<string, unknown>;
    if (feature.price === null) featuresMonthly += origInt(quantities[id]);
    else if (feature.period === "monthly_per_guest" || feature.period === "monthly_per_admin")
      featuresMonthly += feature.price * (origInt(quantities[id]) || 1);
    else if (feature.period === "dedicated") featuresOneTime += origInt(quantities[id]) || feature.price;
    else featuresMonthly += feature.price;
  });
  let discoveryMonthly = 0;
  let discoveryOneTime = 0;
  Object.entries((state.selectedDiscovery ?? {}) as Record<string, unknown>).forEach(([productId, optionId]) => {
    if (!optionId) return;
    const product = ADMIN.discoveryProducts.find((item) => item.id === productId);
    const option = product?.pricingOptions.find((item) => item.id === String(optionId));
    if (!product || !option) return;
    if (product.period === "per_contact") discoveryOneTime += option.price;
    else discoveryMonthly += option.price;
  });
  const kor2 = origKor2Totals(state);
  const monthlyTotal =
    licenseMonthly + moduleMonthly + incomingMonthly + incomingAtcMonthly + featuresMonthly + discoveryMonthly;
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
  return {
    licensePeriod,
    monthlyTotal,
    periodTotal,
    minutesMonthly,
    incomingAtcMonthly,
    autoInformerTotal: kor2.aiTotal,
    robotsTotal: kor2.trTotal,
    featuresTotal: featuresMonthly * periodMonths + featuresOneTime,
    discoveryTotal: discoveryMonthly * periodMonths + discoveryOneTime,
  };
};

const baseState = (): State => ({
  tariff: "pro",
  period: "3",
  operatorsCount: "3",
  minutesCount: "0",
  incomingNumbers: "0",
  atcCount: "0",
  selectedSpecialOffer: "",
  incomingAtcType: "",
  atcType: "none",
  internodBilling: "per_minute",
  telephonyTypes: [],
  selectedFeatures: [],
  featureQuantities: {},
  selectedDiscovery: {},
  showAutoInformer: false,
  autoInformerContacts: "0",
  autoInformerAnswerRate: "70",
  autoInformerDialogSeconds: "30",
  autoInformerAsr: false,
  autoInformerTransfer: false,
  autoInformerRecording: false,
  showTemplateRobots: false,
  templateRobotContacts: "0",
  templateRobotsAnswerRate: "50",
  templateRobotsDialogSeconds: "30",
  templateRobotsSelected: [],
  templateRobotTelephony: "own",
  internodRate: "",
  internodCarousel: false,
  internodNumbers: false,
  internodNumbersCount: "0",
  internodCityNumber: false,
  internodMavAttempts: "0",
  aiAmdEnabled: false,
  aiAmdNumbers: "10000",
  aiAmdAttempts: "3",
  aiAmdPrice: "10",
});

const asCalc = (state: State): CalcInput => calcInputShape.create(state as Record<string, unknown>);

const compare = (state: State): void => {
  const catalog = ADMIN as unknown as Parameters<typeof recalcTotals>[0];
  const ours = recalcTotals(catalog, asCalc(state));
  const ref = originalTotals(state);
  const pairs: Array<[string, number, number]> = [
    ["licenseTotal", ours.licenseTotal, ref.licensePeriod],
    ["monthlyTotal", ours.monthlyTotal, ref.monthlyTotal],
    ["total", ours.total, ref.periodTotal],
    ["minutesMonthly", ours.minutesMonthly, ref.minutesMonthly],
    ["incomingAtcMonthly", ours.incomingAtcMonthly, ref.incomingAtcMonthly],
    ["autoInformerTotal", ours.autoInformerTotal, ref.autoInformerTotal],
    ["robotsTotal", ours.robotsTotal, ref.robotsTotal],
    ["featuresTotal", ours.featuresTotal, ref.featuresTotal],
    ["discoveryTotal", ours.discoveryTotal, ref.discoveryTotal],
  ];
  for (const [name, left, right] of pairs) {
    expect(Math.round(left), `${name} при состоянии ${JSON.stringify(state)}`).toBe(Math.round(right));
  }
};

describe("матрица эквивалентности цен с оригиналом", () => {
  it("дефолт совпадает", () => {
    compare(baseState());
  });

  it("каждый контрол переключён от дефолта", () => {
    const mutations: Array<[string, Partial<State>]> = [
      ["период daily", { period: "daily" }],
      ["период 6", { period: "6" }],
      ["период 12", { period: "12" }],
      ["тариф basic", { tariff: "basic" }],
      ["операторов 25", { operatorsCount: "25" }],
      ["операторов 45", { operatorsCount: "45" }],
      ["операторов 100 + период 12", { operatorsCount: "100", period: "12" }],
      ["минуты 5000", { minutesCount: "5000" }],
      ["минуты 25000", { minutesCount: "25000" }],
      ["телефония md_basic", { telephonyTypes: ["md_basic"] }],
      ["телефония md_extended", { telephonyTypes: ["md_extended"] }],
      ["телефония md_max", { telephonyTypes: ["md_max"] }],
      ["телефония md_extended_fix", { telephonyTypes: ["md_extended_fix"] }],
      ["телефония md_max_fix", { telephonyTypes: ["md_max_fix"] }],
      ["телефония md_basic_second", { telephonyTypes: ["md_basic_second"] }],
      ["телефония internod", { telephonyTypes: ["internod"] }],
      ["internod посекундно", { telephonyTypes: ["internod"], internodBilling: "per_second", internodRate: "3" }],
      ["internod mav", { telephonyTypes: ["internod"], internodMavAttempts: "100" }],
      ["internod номера", { telephonyTypes: ["internod"], internodNumbers: true, internodNumbersCount: "4" }],
      [
        "internod город",
        { telephonyTypes: ["internod"], internodNumbers: true, internodNumbersCount: "4", internodCityNumber: true },
      ],
      ["internod карусель", { telephonyTypes: ["internod"], internodCarousel: true }],
      ["aiAmd", { telephonyTypes: ["md_basic"], aiAmdEnabled: true }],
      ["входящие номера", { incomingNumbers: "10" }],
      ["входящая АТС", { incomingAtcType: "incoming_atc", period: "6" }],
      ["своя АТС", { atcType: "sip_reg", atcCount: "2" }],
      [
        "фичи",
        { selectedFeatures: ["f_flat", "f_custom", "f_guest"], featureQuantities: { f_custom: "700", f_guest: "2" } },
      ],
      ["фича dedicated", { selectedFeatures: ["f_ded"] }],
      ["дискавери monthly", { selectedDiscovery: { d1: "o1" } }],
      ["дискавери per_contact", { selectedDiscovery: { d2: "o2" } }],
      ["спецпредложение easy-start", { period: "daily", tariff: "pro", selectedSpecialOffer: "so-easy-start" }],
      ["автоинформатор", { showAutoInformer: true, autoInformerContacts: "5000" }],
      [
        "автоинформатор полный",
        {
          showAutoInformer: true,
          autoInformerContacts: "5000",
          autoInformerAsr: true,
          autoInformerTransfer: true,
          autoInformerRecording: true,
        },
      ],
      [
        "шаблонные роботы",
        { showTemplateRobots: true, templateRobotContacts: "2000", templateRobotsSelected: ["informer", "warm"] },
      ],
      [
        "шаблонные роботы internod",
        {
          showTemplateRobots: true,
          templateRobotContacts: "2000",
          templateRobotsSelected: ["warmPro"],
          templateRobotTelephony: "internod",
        },
      ],
    ];
    for (const [, patch] of mutations) {
      compare({ ...baseState(), ...patch });
    }
  });

  it("полные комбинации вкладок", () => {
    compare({
      ...baseState(),
      tariff: "pro",
      period: "12",
      operatorsCount: "100",
      minutesCount: "50000",
      telephonyTypes: ["md_extended", "internod"],
      internodCarousel: true,
      aiAmdEnabled: true,
      incomingNumbers: "20",
      incomingAtcType: "incoming_atc",
      atcType: "sip_no_reg",
      atcCount: "3",
      selectedFeatures: ["f_flat", "f_ded"],
      featureQuantities: { f_flat: "0" },
      selectedDiscovery: { d1: "o1", d2: "o2" },
      showAutoInformer: true,
      autoInformerContacts: "12000",
      autoInformerAsr: true,
      showTemplateRobots: true,
      templateRobotContacts: "8000",
      templateRobotsSelected: ["question", "leadgen"],
      templateRobotTelephony: "internod",
    });
    compare({
      ...baseState(),
      period: "daily",
      tariff: "basic",
      operatorsCount: "7",
      minutesCount: "10000000",
      telephonyTypes: ["md_extended"],
      selectedSpecialOffer: "so-easy-start",
    });
    compare({
      ...baseState(),
      period: "6",
      operatorsCount: "20",
      minutesCount: "2000",
      telephonyTypes: ["md_max_fix"],
    });
  });
});
