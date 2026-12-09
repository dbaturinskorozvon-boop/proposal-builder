import { computed, reactive, ref } from "vue";
import { calcInputShape, catalogViewShape, recalcTotals, type CalcInput, type CatalogView } from "@shared/pricing";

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
