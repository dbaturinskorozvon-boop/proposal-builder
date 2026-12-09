import { computed, reactive, ref } from "vue";
import {
  calcInputShape,
  catalogViewShape,
  recalcTotals,
  SERVICE_PERIODS,
  serviceUserPriceFor,
  type CalcInput,
  type CatalogView,
} from "@shared/pricing";
import type { CatalogContent } from "../api/services/catalogdoc";
import { plural } from "../format";

/**
 * Состояние конструктора: поля расчёта живут в одной реактивной группе и приводятся схемой
 * calcInputShape, чтобы в POST /api/proposals уходил ровно тот CalcInput, который считает lib.
 * Итоги — recalcTotals из общей lib/pricing: тот же код, что на сервере, расхождение возможно
 * только если справочник на клиенте устарел — это и ловит серверный пересчёт при записи.
 */
// Дефолты конструктора: тариф «Профессиональный», 3 оператора, период 3 месяца —
// как в исходном концепте, чтобы превью сразу показывало цены.
export const emptyCalc = (): CalcInput =>
  calcInputShape.create({
    tariff: "pro",
    period: "3",
    operatorsCount: 3,
    selectedSpecialOffer: "",
    incomingAtcType: "",
    atcType: "none",
    internodBilling: "per_minute",
    templateRobotTelephony: "own",
    templateRobotsAnswerRate: 50,
    templateRobotsDialogSeconds: 30,
    visiblePeriods: { daily: true, "3": true, "6": true, "12": true },
    aiTrainerEnabled: false,
    aiTrainerTariff: "xs",
    aiTrainerPeriod: "1",
    aiTrainerExtraModules: {},
    scoringToggle: false,
    scoringBaseSize: 4000000,
    scoringAttempts: 4,
    scoringMavPrice: 0.3,
    scoringMarkingPrice: 0.3,
    scoringTelephonyRate: 1.7,
    scoringAttemptDuration: 15,
    scoringCutPercent: 20,
    scoringNumberPrice: 0.2,
    serviceTariff: "pro",
    serviceOperatorsCount: 3,
    servicePeriod: "3",
    serviceVisiblePeriods: { daily: true, "3": true, "6": true, "12": true },
    serviceUserPrices: {},
    serviceBonusDays: { daily: 0, "3": 5, "6": 10, "12": 20 },
    serviceAiAmdEnabled: false,
    serviceAiAmdMode: "base",
    serviceAiAmdNumbers: 10000,
    serviceAiAmdAttempts: 3,
    serviceAiAmdPrice: 6,
    serviceAiAmdInitiations: "",
    serviceAiAmdInitiationPrice: 6,
    serviceProductsBanner: true,
    serviceSelectedFeatures: [] as string[],
    serviceFeatureQuantities: {} as Record<string, number>,
    showDiscoveryTariffs: false,
    startAmount: 0,
    startAmountDesc: "Рекомендуемая сумма для внесения на баланс.\nЭтого хватит на первое время работы.",
  });

export const builderState = reactive({
  meta: {
    company: "",
    managerName: "",
    departmentKey: "",
    managerId: "",
    dealUrl: "",
    status: "issued" as "draft" | "issued",
    proposalType: "skorozvon",
    /** поля формы-концепта: задача клиента, даты, бонусы и запуск живут в meta и превью */
    clientProblem: "",
    customProblem: "",
    createdAt: new Date().toISOString().slice(0, 10),
    validUntil: "",
    bonuses: [] as string[],
    registrationStatus: "",
    partnersNeeded: "",
    /** Поля вкладок Дискавери и Сервисные: свои менеджер, клиент и даты — как в оригинале. */
    discoveryManager: "",
    discoveryClientName: "",
    discoveryProposalDate: "",
    discoveryValidUntil: "",
    serviceManager: "",
    serviceClientName: "",
    serviceClientId: "",
    serviceProposalDate: "",
    serviceValidUntil: "",
  },
  calc: emptyCalc() as CalcInput,
});

export const catalog = ref<CatalogView | null>(null);
export const catalogSha = ref("");

export const setCatalog = (view: CatalogView, sha: string): void => {
  catalog.value = view;
  catalogSha.value = sha;
};

/** Итоги клиента: пересчёт по актуальному на момент рендера справочнику. */
export const totals = computed(() => (catalog.value ? recalcTotals(catalog.value, builderState.calc) : null));

/** Списки иRecord'ы CalcInput приезжают как unknown — приводим к рабочим типам здесь. */
export const asStringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((row): row is string => typeof row === "string") : [];

export const asNumberRecord = (value: unknown): Record<string, number> => {
  const result: Record<string, number> = {};
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      const parsed = Number(item);
      if (Number.isFinite(parsed)) result[key] = parsed;
    }
  }
  return result;
};

/** Состав для записи: позиции расчёта (категории product/addon), карточка КП рисует его же. */
export const compositionOf = (): unknown[] => {
  const view = catalog.value;
  if (!view) return [];
  const rows: unknown[] = [];
  const calc = builderState.calc;
  const selected = asStringList(calc.selectedFeatures);
  const quantities = asNumberRecord(calc.featureQuantities);
  for (const feature of view.features ?? []) {
    if (!selected.includes(feature.id)) continue;
    rows.push({
      category: "addon",
      id: feature.id,
      name: feature.id,
      quantity: quantities[feature.id] ?? 1,
      price: feature.price,
    });
  }
  return rows;
};

/** Клиентские итоги одной строкой для сверки с серверным пересчётом после записи. */
export const clientTotals = () => {
  const value = totals.value;
  return value
    ? { productTotal: value.productTotal, extrasTotal: value.extrasTotal, total: value.total }
    : { productTotal: 0, extrasTotal: 0, total: 0 };
};

export const parseCatalogView = (json: unknown): CatalogView => catalogViewShape.create(json);

/** Справочник-контент (менеджеры, задачи, спецпредложения, бонусы): загружается конструктором при монтировании. */
export const content = ref<CatalogContent | null>(null);

/** Спецпредложения справочника: список для формы и выбранный для документа. */
export const offers = computed(() => content.value?.specialOffers ?? []);

/** Флаги и списки CalcInput приезжают как unknown; в шаблоне спрашиваем состояние хелперами. */
export const toggleInList = (list: unknown, id: string): string[] => {
  const current = [...asStringList(list)];
  const index = current.indexOf(id);
  if (index === -1) current.push(id);
  else current.splice(index, 1);
  return current;
};

export const featureQuantity = (id: string): number => asNumberRecord(builderState.calc.featureQuantities)[id] ?? 1;

export const discoveryOption = (productId: string): string => {
  const value = (builderState.calc.selectedDiscovery ?? {}) as Record<string, unknown>;
  return String(value[productId] ?? "");
};

/** Сервисные: видимость пакетов, свои цены и бонусные дни по периодам. */
export const serviceVisible = (period: string): boolean => {
  const map = (builderState.calc.serviceVisiblePeriods ?? {}) as Record<string, unknown>;
  return map[period] !== false;
};

export const serviceTariffs = (): Record<string, Record<string, unknown>> => {
  const tariffs = (catalog.value?.tariffs ?? {}) as Record<string, unknown>;
  return (tariffs.operatorLicense ?? {}) as Record<string, Record<string, unknown>>;
};

export const serviceBonusDays = (period: string): number =>
  Number(((builderState.calc.serviceBonusDays ?? {}) as Record<string, unknown>)[period]) || 0;

const SERVICE_GRID_CLASSES = ["sm:grid-cols-1", "sm:grid-cols-2", "sm:grid-cols-3", "sm:grid-cols-4"];
export const serviceGridClass = computed(
  () => SERVICE_GRID_CLASSES[Math.min(Math.max(SERVICE_PERIODS.filter(serviceVisible).length, 1), 4) - 1],
);
export const servicePerUser = (period: string): number =>
  serviceUserPriceFor(builderState.calc, serviceTariffs(), String(builderState.calc.serviceTariff ?? ""), period);
export const serviceOperators = (): number => Number(builderState.calc.serviceOperatorsCount) || 0;
export const serviceCardTotal = (period: string): number =>
  serviceOperators() * servicePerUser(period) * (period === "daily" ? 1 : Number(period));

export const serviceAmd = computed((): { desc: string; total: number } | null => {
  if (!builderState.calc.serviceAiAmdEnabled) return null;
  if (String(builderState.calc.serviceAiAmdMode ?? "") === "attempts") {
    const initiations = Number(builderState.calc.serviceAiAmdInitiations) || 0;
    const priceKop = Number(builderState.calc.serviceAiAmdInitiationPrice) || 0;
    return {
      desc: `${initiations.toLocaleString("ru-RU")} инициаций вызова × ${priceKop} коп/инициация`,
      total: (initiations * priceKop) / 100,
    };
  }
  const numbers = Number(builderState.calc.serviceAiAmdNumbers) || 0;
  const attempts = Number(builderState.calc.serviceAiAmdAttempts) || 0;
  const priceKop = Number(builderState.calc.serviceAiAmdPrice) || 0;
  return {
    desc: `${numbers.toLocaleString("ru-RU")} ${plural(numbers, ["номер", "номера", "номеров"])} × ${attempts} ${plural(attempts, ["попытка", "попытки", "попыток"])}, ${priceKop} коп/попытка`,
    total: (numbers * attempts * priceKop) / 100,
  };
});

/** Сервисные: свой выбор доп. услуг и количества/месяцы — отдельно от КОР-2, как serviceSelectedFeatures в оригинале. */
export const serviceFeatureSelected = (id: string): boolean =>
  asStringList(builderState.calc.serviceSelectedFeatures).includes(id);

export const toggleServiceFeature = (id: string): void => {
  builderState.calc.serviceSelectedFeatures = toggleInList(builderState.calc.serviceSelectedFeatures, id);
};

const serviceQuantities = (): Record<string, number> => asNumberRecord(builderState.calc.serviceFeatureQuantities);

export const serviceFeatureQuantity = (id: string): number => serviceQuantities()[id] ?? 1;

export const setServiceFeatureQuantity = (id: string, value: string): void => {
  builderState.calc.serviceFeatureQuantities = { ...serviceQuantities(), [id]: Number(value) || 1 };
};

export const setServiceFeatureCustomPrice = (id: string, value: string): void => {
  builderState.calc.serviceFeatureQuantities = { ...serviceQuantities(), [id]: Number(value) || 0 };
};

export const setServiceFeatureMonths = (id: string, value: string): void => {
  builderState.calc.serviceFeatureQuantities = { ...serviceQuantities(), [`${id}-months`]: Number(value) || 1 };
};

export const PERIOD_CARDS = ["daily", "3", "6", "12"];

/** Пакеты, которые показываем клиенту: галочки как в оригинале (pkgVisible*), период — самый младший из видимых. */
export const visiblePeriod = (period: string): boolean => {
  const map = (builderState.calc.visiblePeriods ?? {}) as Record<string, unknown>;
  return map[period] !== false;
};

export const togglePeriod = (period: string): void => {
  const map = { ...((builderState.calc.visiblePeriods ?? {}) as Record<string, unknown>) };
  map[period] = !visiblePeriod(period);
  builderState.calc.visiblePeriods = map;
  const smallest = PERIOD_CARDS.find(visiblePeriod);
  if (smallest && !visiblePeriod(String(builderState.calc.period ?? ""))) builderState.calc.period = smallest;
};
