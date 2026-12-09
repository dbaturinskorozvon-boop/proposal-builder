/**
 * Пересчёт итогов КП по прайсу (ТЗ 3.4): зеркало calculate() из оригинала. Изоморфный модуль —
 * бэкенд и Vue-конструктор считают одно и то же. Константы акций и тарифов — как в app.js.
 */
import type { CalcInput, RecalcTotals } from "./calc-input";
import type { CatalogView } from "./catalog-view";
import { kor2Totals } from "./kor2";
import { serviceUserPriceFor } from "./service";
import { asFlag, asInt, asList, num, round } from "./parse";
const EASY_START_OFFER_ID = "so-easy-start";
const EASY_START_DAILY_MONTHLY_PRICE = 3600;
const INTERNOD_MAV_ATTEMPT_PRICE = 0.7;
const KOR2_PRO_YEAR_PRICE_FROM_99_OPS = 1600;
const KOR2_PRO_P3_PRICE_20_TO_39 = 2000;
const KOR2_PRO_P3_PRICE_40_PLUS = 1600;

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

export interface ServiceTotals {
  licenseTotal: number;
  additionalTotal: number;
  aiAmdTotal: number;
  total: number;
}

/** Итоги вкладки «Сервисные»: licenseTotal + additionalTotal (доп. услуги) + aiAmdTotal — как serviceTotal в оригинале. */
export function serviceTotals(catalog: CatalogView, calc: CalcInput): ServiceTotals {
  const operators = asInt(calc.serviceOperatorsCount);
  const period = String(calc.servicePeriod ?? "");
  const selectedMonths = period === "daily" ? 1 : asInt(period) || 1;
  const tariffs = (catalog.tariffs?.operatorLicense ?? {}) as Record<string, Record<string, unknown>>;
  const perLicenseMonthly = serviceUserPriceFor(calc, tariffs, String(calc.serviceTariff ?? ""), period);
  const licenseTotal = operators * perLicenseMonthly * selectedMonths;

  let additionalTotal = 0;
  const quantities = (calc.serviceFeatureQuantities || {}) as Record<string, unknown>;
  asList(calc.serviceSelectedFeatures).forEach((featureId) => {
    const feature = (catalog.features || []).find((item) => item.id === featureId);
    if (!feature) return;
    let monthlyPrice = 0;
    let isOneTime = false;
    if (feature.price === null || feature.price === undefined) {
      monthlyPrice = asInt(quantities[featureId]) || 0;
    } else if (feature.period === "monthly_per_guest" || feature.period === "monthly_per_admin") {
      monthlyPrice = num(feature.price) * (asInt(quantities[featureId]) || 1);
    } else if (feature.period === "dedicated") {
      monthlyPrice = asInt(quantities[featureId]) || num(feature.price);
      isOneTime = true;
    } else {
      monthlyPrice = num(feature.price);
    }
    additionalTotal += isOneTime ? monthlyPrice : monthlyPrice * selectedMonths;
  });

  let aiAmdTotal = 0;
  if (asFlag(calc.serviceAiAmdEnabled)) {
    if (String(calc.serviceAiAmdMode ?? "") === "attempts") {
      aiAmdTotal = (asInt(calc.serviceAiAmdInitiations) * num(calc.serviceAiAmdInitiationPrice)) / 100;
    } else {
      const numbers = asInt(calc.serviceAiAmdNumbers);
      const attempts = asInt(calc.serviceAiAmdAttempts);
      aiAmdTotal = (numbers * attempts * num(calc.serviceAiAmdPrice)) / 100;
    }
  }

  return {
    licenseTotal: round(licenseTotal),
    additionalTotal: round(additionalTotal),
    aiAmdTotal: round(aiAmdTotal),
    total: round(licenseTotal + additionalTotal + aiAmdTotal),
  };
}
