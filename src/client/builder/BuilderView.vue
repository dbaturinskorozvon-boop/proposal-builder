<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { createProposal, getCard } from "../api/services/proposals";
import { KpApiError } from "../api/core";
import { session } from "../api/session";
import { catalogContentShape, getCatalogDoc, type CatalogContent } from "../api/services/catalogdoc";
import {
  asNumberRecord,
  asStringList,
  builderState,
  catalog,
  catalogSha,
  clientTotals,
  compositionOf,
  parseCatalogView,
  setCatalog,
  totals,
} from "./state";
import type { ProposalCard } from "../api/services/proposals";
import { KpButton, KpDateField, KpLogo, KpModal, KpToastHost, notify } from "../ui";
import { formatMoney, formatNumber, formatDate, formatDateLong } from "../format";
import { kor2CalcDetails } from "@shared/pricing";
import { ABOUT_SERVICE, ADVANTAGES, PARSING_PARTNERS, START_STEPS, USAGE, VALIDITY_DAYS } from "./document-content";

/**
 * Конструктор КП в концепции исходной страницы: слева нумерованные разделы формы, справа —
 * живое превью документа КП с разбивкой итогов. Итоги считает общая lib/pricing (recalcTotals),
 * запись уходит на сервер с снимком расчёта; сервер пересчитывает сам и хранит клиентские суммы.
 */
const TELEPHONY_OPTIONS: { id: string; label: string }[] = [
  { id: "md_basic", label: "Минуты (посекундно)" },
  { id: "md_basic_second", label: "Минуты (минимум)" },
  { id: "md_extended", label: "Расширенные минуты" },
  { id: "md_extended_fix", label: "Расширенные, фикс" },
  { id: "md_max_fix", label: "Максимум, фикс" },
  { id: "internod", label: "Интернод" },
];

const TEMPLATE_ROBOT_LABELS: Record<string, string> = {
  informer: "Информатор",
  question: "Вопрос-ответ",
  warm: "Тёплый клиент",
  leadgen: "Лидогенерация",
  warmPro: "Тёплый клиент Pro",
};

/** Эмодзи бонусов из справочника заменяем глифом FontAwesome. */
import { bonusGlyph } from "../ui/bonus-icons";

const loadError = ref("");
const busy = ref(false);
const saveError = ref("");
const conflict = ref("");
const mismatch = ref("");
const card = ref<ProposalCard | null>(null);
const cardOpen = ref(false);

const content = ref<CatalogContent | null>(null);

onMounted(async () => {
  try {
    const doc = await getCatalogDoc();
    const decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(doc.content), (c) => c.charCodeAt(0))));
    setCatalog(parseCatalogView(decoded), doc.sha);
    content.value = catalogContentShape.create(decoded);
  } catch (cause) {
    loadError.value = cause instanceof Error ? cause.message : "Не удалось загрузить справочник";
  }
});

/** Флаги и списки CalcInput приезжают как unknown; в шаблоне спрашиваем состояние хелперами. */
const telephonySelected = (type: string): boolean => asStringList(builderState.calc.telephonyTypes).includes(type);
const featureSelected = (id: string): boolean => asStringList(builderState.calc.selectedFeatures).includes(id);
const robotSelected = (id: string): boolean => asStringList(builderState.calc.templateRobotsSelected).includes(id);
const internodShown = (): boolean => telephonySelected("internod");
const aiAmdShown = (): boolean => telephonySelected("md_extended") || telephonySelected("internod");
const toggleInList = (list: unknown, id: string): string[] => {
  const current = [...asStringList(list)];
  const index = current.indexOf(id);
  if (index === -1) current.push(id);
  else current.splice(index, 1);
  return current;
};
const toggleTelephony = (type: string): void => {
  builderState.calc.telephonyTypes = toggleInList(builderState.calc.telephonyTypes, type);
};
const toggleFeature = (id: string): void => {
  builderState.calc.selectedFeatures = toggleInList(builderState.calc.selectedFeatures, id);
};
const toggleRobot = (id: string): void => {
  builderState.calc.templateRobotsSelected = toggleInList(builderState.calc.templateRobotsSelected, id);
};
const toggleBonus = (id: string): void => {
  builderState.meta.bonuses = toggleInList(builderState.meta.bonuses, id);
};
const featureQuantity = (id: string): number => asNumberRecord(builderState.calc.featureQuantities)[id] ?? 1;
const setFeatureQuantity = (id: string, value: string): void => {
  builderState.calc.featureQuantities = {
    ...asNumberRecord(builderState.calc.featureQuantities),
    [id]: Number(value) || 1,
  };
};
const discoveryOption = (productId: string): string => {
  const value = asNumberRecord(builderState.calc.selectedDiscovery);
  return String(value[productId] ?? "");
};
const setDiscoveryOption = (productId: string, optionId: string): void => {
  builderState.calc.selectedDiscovery = {
    ...asNumberRecord(builderState.calc.selectedDiscovery),
    [productId]: optionId,
  };
};

const pickManager = (name: string): void => {
  const manager = content.value?.managers.find((row) => row.name === name);
  builderState.meta.managerName = name;
  builderState.meta.managerId = manager ? String(manager.id) : "";
  builderState.meta.departmentKey = manager?.directions[0] ?? "";
};

const problems = computed(() => asStringList(content.value?.clientProblems));

/** Разбивка расчётов автоинформатора и шаблонных роботов для документа КП. */
const calcDetails = computed(() => kor2CalcDetails(builderState.calc));

/** Срок действия документа: дата создания + 14 дней, как в оригинале КП. */
const validityDate = computed(() => {
  const base = builderState.meta.createdAt ? new Date(builderState.meta.createdAt) : null;
  if (!base || Number.isNaN(base.getTime())) return "—";
  base.setDate(base.getDate() + VALIDITY_DAYS);
  return formatDateLong(base.toISOString().slice(0, 10));
});
const offers = computed(() => content.value?.specialOffers ?? []);
const selectedOffer = computed(() => offers.value.find((offer) => offer.id === builderState.calc.selectedSpecialOffer));
const bonuses = computed(() =>
  (content.value?.bonuses ?? []).filter(
    (bonus) =>
      !builderState.meta.departmentKey ||
      bonus.directions.length === 0 ||
      bonus.directions.includes(builderState.meta.departmentKey),
  ),
);
/** Выбранные доп. услуги для блока документа: человеческое имя фичи и количество. */
const selectedFeatures = computed(() =>
  asStringList(builderState.calc.selectedFeatures).map((id) => ({
    id,
    name: catalog.value?.features?.find((feature) => feature.id === id)?.name ?? id,
    quantity: featureQuantity(id),
  })),
);
const atcOptions = computed(() => {
  const tariffs = (catalog.value?.tariffs ?? {}) as Record<string, unknown>;
  return Object.keys((tariffs.atc as Record<string, unknown> | undefined) ?? {});
});
const periodLabel = computed(() => {
  const period = String(builderState.calc.period ?? "");
  if (period === "daily") return "90 дней";
  return period ? `${period} мес.` : "период не выбран";
});
const tariffLabel = computed(() => {
  const tariff = String(builderState.calc.tariff ?? "");
  if (tariff === "pro") return "Профессиональный";
  if (tariff === "basic") return "Базовый";
  return "—";
});

/** Карточки тарифов превью: цена за период из справочника, как в исходном документе КП. */
const PERIOD_CARDS = ["daily", "3", "6", "12"];
/** Пакеты, которые показываем клиенту: галочки как в оригинале (pkgVisible*), период — самый младший из видимых. */
const visiblePeriod = (period: string): boolean => {
  const map = (builderState.calc.visiblePeriods ?? {}) as Record<string, unknown>;
  return map[period] !== false;
};
const visiblePeriodList = computed(() => PERIOD_CARDS.filter(visiblePeriod));
const togglePeriod = (period: string): void => {
  const map = { ...((builderState.calc.visiblePeriods ?? {}) as Record<string, unknown>) };
  map[period] = !visiblePeriod(period);
  if (!Object.values(map).some(Boolean)) map[period] = true;
  builderState.calc.visiblePeriods = map;
  const smallest = PERIOD_CARDS.find(visiblePeriod);
  if (smallest) builderState.calc.period = smallest;
};
const periodCards = computed(() => {
  const tariffs = (catalog.value?.tariffs ?? {}) as Record<string, unknown>;
  const licenses = (tariffs.operatorLicense ?? {}) as Record<string, Record<string, number>>;
  const tariff = String(builderState.calc.tariff ?? "");
  const operators = Number(builderState.calc.operatorsCount) || 0;
  const perUser = (period: string): number => Number(licenses[tariff]?.[period] ?? 0);
  const dailyMonthly = perUser("daily") * 30 * operators;
  return PERIOD_CARDS.filter(visiblePeriod).map((period) => {
    // daily хранит суточную цену за пользователя, в месячную превью умножает на 30
    const factor = period === "daily" ? 30 : 1;
    const perUserMonthly = perUser(period) * factor;
    const monthly = perUserMonthly * operators;
    const months = period === "daily" ? 1 : Number(period);
    const total = monthly * months;
    const base = dailyMonthly * months;
    return {
      period,
      monthly,
      months,
      total,
      saving: period === "daily" ? 0 : base - total,
      perUser: perUserMonthly,
    };
  });
});
const periodCardLabel = (period: string): string =>
  period === "daily" ? "Ежедневно" : period === "3" ? "3 месяца" : period === "6" ? "6 месяцев" : "12 месяцев";

/** Табы продукта: КОР-2 / Дискавери / Сервисные, как сегменты в исходной шапке. */
const PRODUCT_TABS: { id: string; label: string }[] = [
  { id: "skorozvon", label: "КОР-2" },
  { id: "discovery", label: "Дискавери" },
  { id: "service", label: "Сервисные" },
];

const save = async (allowDuplicate = false): Promise<void> => {
  if (!catalog.value) return;
  busy.value = true;
  saveError.value = "";
  conflict.value = "";
  mismatch.value = "";
  const client = clientTotals();
  const bonusRows = builderState.meta.bonuses.map((id) => ({
    category: "bonus",
    id,
    name: content.value?.bonuses.find((bonus) => bonus.id === id)?.title ?? id,
  }));
  const launchRows = [
    builderState.meta.registrationStatus
      ? { category: "launch", id: "registration", name: `Регистрация: ${builderState.meta.registrationStatus}` }
      : null,
    builderState.meta.partnersNeeded
      ? { category: "launch", id: "partners", name: `Партнёры парсинга: ${builderState.meta.partnersNeeded}` }
      : null,
  ].filter((row): row is { category: string; id: string; name: string } => row !== null);
  try {
    const row = await createProposal({
      id: "",
      status: builderState.meta.status,
      createdAt: builderState.meta.createdAt,
      managerId: builderState.meta.managerId || null,
      managerName: builderState.meta.managerName,
      departmentKey: builderState.meta.departmentKey || null,
      managerDepartments: [],
      company: builderState.meta.company,
      proposalType: builderState.meta.proposalType,
      dealUrl: builderState.meta.dealUrl,
      allowDuplicate,
      productTotal: client.productTotal,
      extrasTotal: client.extrasTotal,
      total: client.total,
      addonsCount: compositionOf().length,
      discountAmount: 0,
      priceVersion: catalogSha.value,
      composition: compositionOf(),
      items: [...bonusRows, ...launchRows],
      calc: builderState.calc,
      source: "builder",
    });
    if (row.totalsMismatch) {
      mismatch.value = `Сервер пересчитал иначе: клиентские ${formatMoney(client.total)}, серверные ${formatMoney(row.total)}. В реестр записаны серверные суммы.`;
    }
    card.value = await getCard(row.id);
    cardOpen.value = true;
    notify("КП записано в реестр", true);
  } catch (cause) {
    if (cause instanceof KpApiError && cause.status === 409) conflict.value = cause.message;
    else saveError.value = cause instanceof Error ? cause.message : "Не удалось записать КП";
  } finally {
    busy.value = false;
  }
};

const cardRows = computed(() => {
  const composition: unknown = card.value?.row.composition;
  const items: unknown = card.value?.items;
  const rows: unknown[] = [...(Array.isArray(composition) ? composition : []), ...(Array.isArray(items) ? items : [])];
  return rows.map((item) => {
    const row = (item ?? {}) as { id?: string; name?: string; quantity?: number };
    return { id: row.name ?? row.id ?? "позиция", quantity: row.quantity ?? 1 };
  });
});

/** Печать КП в PDF: диалог печати браузера, стили @media print оставляют только документ. */
const printKp = (): void => {
  window.print();
};
</script>

<template>
  <div class="flex min-h-screen bg-base-200/60">
    <!-- Сайдбар: все контрольные элементы конструктора, как в исходном концепте -->
    <aside
      class="print-hide sticky top-0 flex h-screen w-[380px] shrink-0 flex-col border-r border-base-300 bg-base-100"
    >
      <div class="flex-1 overflow-y-auto px-5 py-5">
        <p class="text-xs uppercase tracking-[0.18em] text-ink-mute">Скорозвон</p>
        <h1 class="mt-2 text-xl font-black tracking-tight text-ink">Конструктор КП</h1>
        <p class="mt-1 text-sm text-ink-mute">
          Собери персональное коммерческое предложение для клиента всего за несколько кликов и перевыполняй план продаж
        </p>
        <div class="mt-5 border-t border-base-300"></div>
        <p v-if="loadError" role="alert" class="mt-4 border border-error/40 bg-error/10 p-3 text-sm text-error">
          {{ loadError }}
        </p>
        <div class="mt-5 flex gap-1 bg-base-200 p-1">
          <button
            v-for="tab in PRODUCT_TABS"
            :key="tab.id"
            type="button"
            class="flex-1 cursor-pointer px-4 py-1.5 text-sm font-semibold transition"
            :class="
              builderState.meta.proposalType === tab.id
                ? 'bg-base-100 text-ink shadow-sm'
                : 'text-ink/75 hover:text-ink'
            "
            @click="builderState.meta.proposalType = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>
        <div class="mt-5 pb-10">
          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <h2>1. Менеджер и клиент</h2>
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Менеджер
                <select
                  :value="builderState.meta.managerName"
                  class="select select-bordered h-9 focus:outline-none"
                  @change="pickManager(($event.target as HTMLSelectElement).value)"
                >
                  <option value="">Не указан</option>
                  <option v-for="row in content?.managers ?? []" :key="row.id" :value="row.name">{{ row.name }}</option>
                </select>
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Клиент
                <input v-model="builderState.meta.company" type="text" placeholder="ИП Василек" class="input h-9" />
              </label>
              <label
                class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute sm:col-span-2"
              >
                Сделка в amoCRM (ссылка)
                <input
                  v-model="builderState.meta.dealUrl"
                  type="text"
                  placeholder="https://skorozvon.amocrm.ru/leads/detail/123456"
                  class="input h-9"
                />
                <span class="text-xs text-ink-mute normal-case tracking-normal"
                  >Ссылка из карточки сделки — по ней реестр узнаёт сделку и не столхнет две.</span
                >
              </label>
              <KpDateField v-model="builderState.meta.createdAt" label="Дата создания" />
              <KpDateField v-model="builderState.meta.validUntil" label="Действует до" />
            </div>
          </section>

          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <h2>2. Задача клиента</h2>
            <select
              v-model="builderState.meta.clientProblem"
              aria-label="Задача клиента"
              class="mt-4 select select-bordered h-9 w-full focus:outline-none"
            >
              <option value="">Не выбрано</option>
              <option v-for="problem in problems" :key="problem" :value="problem">{{ problem }}</option>
              <option value="custom">Свой вариант</option>
            </select>
            <textarea
              v-if="builderState.meta.clientProblem === 'custom'"
              v-model="builderState.meta.customProblem"
              rows="3"
              placeholder="Опишите задачу клиента"
              class="mt-3 textarea w-full"
            ></textarea>
            <p class="mt-2 text-xs text-ink-mute">Задачи настраиваются в админке</p>
          </section>

          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <h2>3. Спецпредложение</h2>
            <select
              v-model="builderState.calc.selectedSpecialOffer"
              aria-label="Спецпредложение"
              class="mt-4 select select-bordered h-9 w-full focus:outline-none"
            >
              <option value="">Без спецпредложения</option>
              <option v-for="offer in offers" :key="offer.id" :value="offer.id">{{ offer.title }}</option>
            </select>
          </section>

          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <h2>4. Тарификация</h2>
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Тариф лицензии
                <select v-model="builderState.calc.tariff" class="select select-bordered h-9 focus:outline-none">
                  <option value="">Не выбран</option>
                  <option value="basic">Базовый</option>
                  <option value="pro">Профессиональный</option>
                </select>
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Период
                <select v-model="builderState.calc.period" class="select select-bordered h-9 focus:outline-none">
                  <option value="">Не выбран</option>
                  <option v-for="period in visiblePeriodList" :key="period" :value="period">
                    {{ period === "daily" ? "Ежедневно (90 дней)" : `${period} мес.` }}
                  </option>
                </select>
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Операторов
                <input
                  :value="String(builderState.calc.operatorsCount ?? '')"
                  type="number"
                  min="1"
                  class="input h-9"
                  @input="builderState.calc.operatorsCount = ($event.target as HTMLInputElement).value"
                />
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Минут в месяц
                <input
                  :value="String(builderState.calc.minutesCount ?? '')"
                  type="number"
                  min="0"
                  step="100"
                  class="input h-9"
                  @input="builderState.calc.minutesCount = ($event.target as HTMLInputElement).value"
                />
              </label>
            </div>
          </section>

          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <h2>5. Телефония и возможности</h2>
            <details class="mt-4" open>
              <summary class="cursor-pointer text-sm font-semibold text-ink">
                Телефония — {{ asStringList(builderState.calc.telephonyTypes).length || "ничего не" }} выбрано
              </summary>
              <div class="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                <label
                  v-for="option in TELEPHONY_OPTIONS"
                  :key="option.id"
                  class="flex cursor-pointer items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    class="kp-check"
                    :checked="telephonySelected(option.id)"
                    @change="toggleTelephony(option.id)"
                  />
                  {{ option.label }}
                </label>
              </div>
            </details>
            <fieldset class="mt-4">
              <legend class="text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">Показывать в КП</legend>
              <div class="mt-2 flex flex-wrap gap-3">
                <label
                  v-for="period in PERIOD_CARDS"
                  :key="period"
                  class="flex cursor-pointer items-center gap-2 text-sm text-ink/75"
                >
                  <input
                    type="checkbox"
                    class="kp-check"
                    :checked="visiblePeriod(period)"
                    @change="togglePeriod(period)"
                  />
                  {{ period === "daily" ? "Ежедневно" : `${period} мес.` }}
                </label>
              </div>
              <p class="mt-1 text-xs text-ink-mute normal-case">
                Отключите пакеты, которые не нужно показывать клиенту. Выгода считается от самого младшего из включённых
                пакетов.
              </p>
            </fieldset>
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Для старта работы, ₽
                <input
                  :value="String(builderState.calc.startAmount ?? '')"
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="15000"
                  class="input h-9"
                  @input="builderState.calc.startAmount = ($event.target as HTMLInputElement).value"
                />
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Пояснение к старту
                <input
                  :value="String(builderState.calc.startAmountDesc ?? '')"
                  type="text"
                  class="input h-9"
                  @input="builderState.calc.startAmountDesc = ($event.target as HTMLInputElement).value"
                />
              </label>
            </div>
            <div v-if="internodShown()" class="mt-4 grid gap-3 bg-base-200/60 p-4 sm:grid-cols-2">
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Тариф интернод, ₽/мин
                <input
                  :value="String(builderState.calc.internodRate ?? '')"
                  type="number"
                  step="0.01"
                  class="input h-9"
                  @input="builderState.calc.internodRate = ($event.target as HTMLInputElement).value"
                />
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Тарификация
                <select
                  v-model="builderState.calc.internodBilling"
                  class="select select-bordered h-9 focus:outline-none"
                >
                  <option value="per_minute">Посекундно с наценкой</option>
                  <option value="per_second">Посекундно</option>
                </select>
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                MAV-попыток
                <input
                  :value="String(builderState.calc.internodMavAttempts ?? '')"
                  type="number"
                  min="0"
                  step="100"
                  class="input h-9"
                  @input="builderState.calc.internodMavAttempts = ($event.target as HTMLInputElement).value"
                />
              </label>
              <label class="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  class="kp-check"
                  :checked="Boolean(builderState.calc.internodCarousel)"
                  @change="builderState.calc.internodCarousel = !builderState.calc.internodCarousel"
                />
                Карусель номеров (+3 000 ₽/мес.)
              </label>
              <label class="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  class="kp-check"
                  :checked="Boolean(builderState.calc.internodNumbers)"
                  @change="builderState.calc.internodNumbers = !builderState.calc.internodNumbers"
                />
                Номерной фонд интернод
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Номеров
                <input
                  :value="String(builderState.calc.internodNumbersCount ?? '')"
                  type="number"
                  min="1"
                  class="input h-9"
                  @input="builderState.calc.internodNumbersCount = ($event.target as HTMLInputElement).value"
                />
              </label>
            </div>
            <div v-if="aiAmdShown()" class="mt-4 grid gap-3 bg-base-200/60 p-4 sm:grid-cols-2">
              <label class="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  class="kp-check"
                  :checked="Boolean(builderState.calc.aiAmdEnabled)"
                  @change="builderState.calc.aiAmdEnabled = !builderState.calc.aiAmdEnabled"
                />
                AI-А_MD (анализ звонков)
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Номеров
                <input
                  :value="String(builderState.calc.aiAmdNumbers ?? '')"
                  type="number"
                  min="0"
                  step="1000"
                  class="input h-9"
                  @input="builderState.calc.aiAmdNumbers = ($event.target as HTMLInputElement).value"
                />
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Попыток
                <input
                  :value="String(builderState.calc.aiAmdAttempts ?? '')"
                  type="number"
                  min="0"
                  class="input h-9"
                  @input="builderState.calc.aiAmdAttempts = ($event.target as HTMLInputElement).value"
                />
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Цена попытки, ₽
                <input
                  :value="String(builderState.calc.aiAmdPrice ?? '')"
                  type="number"
                  min="0"
                  class="input h-9"
                  @input="builderState.calc.aiAmdPrice = ($event.target as HTMLInputElement).value"
                />
              </label>
            </div>
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Входящих номеров
                <input
                  :value="String(builderState.calc.incomingNumbers ?? '')"
                  type="number"
                  min="0"
                  class="input h-9"
                  @input="builderState.calc.incomingNumbers = ($event.target as HTMLInputElement).value"
                />
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Тип входящей АТС
                <select
                  v-model="builderState.calc.incomingAtcType"
                  class="select select-bordered h-9 focus:outline-none"
                >
                  <option value="">Обычная</option>
                  <option value="incoming_atc">Входящая АТС (+1 500 ₽/мес.)</option>
                </select>
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                АТС
                <select v-model="builderState.calc.atcType" class="select select-bordered h-9 focus:outline-none">
                  <option value="none">Не нужна</option>
                  <option v-for="type in atcOptions" :key="type" :value="type">{{ type }}</option>
                </select>
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Количество АТС
                <input
                  :value="String(builderState.calc.atcCount ?? '')"
                  type="number"
                  min="1"
                  class="input h-9"
                  @input="builderState.calc.atcCount = ($event.target as HTMLInputElement).value"
                />
              </label>
            </div>
            <div class="mt-4 space-y-2">
              <p class="text-sm font-semibold text-ink">Дополнительные услуги</p>
              <div v-for="feature in catalog?.features ?? []" :key="feature.id" class="flex items-center gap-3 text-sm">
                <label class="flex flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    class="kp-check"
                    :checked="featureSelected(feature.id)"
                    @change="toggleFeature(feature.id)"
                  />
                  <span class="flex-1">{{ feature.name }}</span>
                </label>
                <input
                  v-if="featureSelected(feature.id)"
                  :value="String(featureQuantity(feature.id))"
                  type="number"
                  min="1"
                  class="input w-24"
                  :aria-label="`Количество: ${feature.id}`"
                  @input="setFeatureQuantity(feature.id, ($event.target as HTMLInputElement).value)"
                />
              </div>
            </div>
          </section>

          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <label class="flex cursor-pointer items-center justify-between">
              <h2>6. Автоинформатор</h2>
              <input
                type="checkbox"
                class="kp-check"
                aria-label="Показать автоинформатор"
                :checked="Boolean(builderState.calc.showAutoInformer)"
                @change="builderState.calc.showAutoInformer = !builderState.calc.showAutoInformer"
              />
            </label>
            <div
              class="mt-4 grid gap-3 sm:grid-cols-2 transition-opacity"
              :class="builderState.calc.showAutoInformer ? 'opacity-100' : 'opacity-45'"
            >
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Контактов
                <input
                  :value="String(builderState.calc.autoInformerContacts ?? '')"
                  type="number"
                  min="0"
                  step="1000"
                  class="input h-9"
                  @input="builderState.calc.autoInformerContacts = ($event.target as HTMLInputElement).value"
                />
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Дозвон, %
                <input
                  :value="String(builderState.calc.autoInformerAnswerRate ?? '')"
                  type="number"
                  min="0"
                  max="100"
                  class="input h-9"
                  @input="builderState.calc.autoInformerAnswerRate = ($event.target as HTMLInputElement).value"
                />
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Длительность диалога, сек
                <input
                  :value="String(builderState.calc.autoInformerDialogSeconds ?? '')"
                  type="number"
                  min="0"
                  step="5"
                  class="input h-9"
                  @input="builderState.calc.autoInformerDialogSeconds = ($event.target as HTMLInputElement).value"
                />
              </label>
              <div class="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2">
                <label class="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    class="kp-check"
                    :checked="Boolean(builderState.calc.autoInformerAsr)"
                    @change="builderState.calc.autoInformerAsr = !builderState.calc.autoInformerAsr"
                  />
                  ASR (распознавание речи)
                </label>
                <label class="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    class="kp-check"
                    :checked="Boolean(builderState.calc.autoInformerTransfer)"
                    @change="builderState.calc.autoInformerTransfer = !builderState.calc.autoInformerTransfer"
                  />
                  Перевод на оператора
                </label>
                <label class="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    class="kp-check"
                    :checked="Boolean(builderState.calc.autoInformerRecording)"
                    @change="builderState.calc.autoInformerRecording = !builderState.calc.autoInformerRecording"
                  />
                  Запись звонка
                </label>
              </div>
            </div>
          </section>

          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <label class="flex cursor-pointer items-center justify-between">
              <h2>7. Конструктор роботов</h2>
              <input
                type="checkbox"
                class="kp-check"
                aria-label="Показать конструктор роботов"
                :checked="Boolean(builderState.calc.showTemplateRobots)"
                @change="builderState.calc.showTemplateRobots = !builderState.calc.showTemplateRobots"
              />
            </label>
            <div
              class="mt-4 space-y-3 transition-opacity"
              :class="builderState.calc.showTemplateRobots ? 'opacity-100' : 'opacity-45'"
            >
              <div class="flex flex-wrap gap-x-6 gap-y-2">
                <label
                  v-for="(label, id) in TEMPLATE_ROBOT_LABELS"
                  :key="id"
                  class="flex cursor-pointer items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    class="kp-check"
                    :checked="robotSelected(String(id))"
                    @change="toggleRobot(String(id))"
                  />
                  {{ label }}
                </label>
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                  Контактов
                  <input
                    :value="String(builderState.calc.templateRobotContacts ?? '')"
                    type="number"
                    min="0"
                    step="1000"
                    class="input h-9"
                    @input="builderState.calc.templateRobotContacts = ($event.target as HTMLInputElement).value"
                  />
                </label>
                <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                  Дозвон, %
                  <input
                    :value="String(builderState.calc.templateRobotsAnswerRate ?? '')"
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    class="input h-9"
                    @input="builderState.calc.templateRobotsAnswerRate = ($event.target as HTMLInputElement).value"
                  />
                </label>
                <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                  Диалог, сек
                  <input
                    :value="String(builderState.calc.templateRobotsDialogSeconds ?? '')"
                    type="number"
                    min="0"
                    step="1"
                    class="input h-9"
                    @input="builderState.calc.templateRobotsDialogSeconds = ($event.target as HTMLInputElement).value"
                  />
                </label>
                <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                  Телефония роботов
                  <select
                    v-model="builderState.calc.templateRobotTelephony"
                    class="select select-bordered h-9 focus:outline-none"
                  >
                    <option value="own">Своя телефония</option>
                    <option value="internod">Интернод</option>
                  </select>
                </label>
              </div>
            </div>
          </section>

          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <h2>8. Дискавери-продукты</h2>
            <div class="mt-4 space-y-3">
              <div v-for="product in catalog?.discoveryProducts ?? []" :key="product.id" class="bg-base-200/60 p-4">
                <p class="text-sm font-semibold text-ink">{{ product.name }}</p>
                <p v-if="product.description" class="mt-1 text-xs text-ink-mute">{{ product.description }}</p>
                <div class="mt-2 flex flex-wrap gap-x-6 gap-y-2">
                  <label
                    v-for="option in product.pricingOptions ?? []"
                    :key="option.id"
                    class="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="radio"
                      class="kp-check"
                      :name="'discovery-' + product.id"
                      :checked="discoveryOption(String(product.id)) === String(option.id)"
                      @change="setDiscoveryOption(String(product.id), String(option.id))"
                    />
                    <span>{{ option.name }}</span>
                    <span class="tabular-nums text-ink-mute">{{ formatMoney(option.price) }}</span>
                  </label>
                </div>
              </div>
              <p v-if="(catalog?.discoveryProducts ?? []).length === 0" class="text-sm text-ink/75">
                В справочнике нет дискавери-продуктов
              </p>
            </div>
          </section>

          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <h2>9. Бонусы</h2>
            <div class="mt-4 space-y-2">
              <label v-for="bonus in bonuses" :key="bonus.id" class="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  class="kp-check"
                  :checked="builderState.meta.bonuses.includes(bonus.id)"
                  @change="toggleBonus(bonus.id)"
                />
                <i class="fa-solid text-brand" :class="bonusGlyph(bonus.icon)" aria-hidden="true"></i>
                {{ bonus.title }}
              </label>
              <p v-if="bonuses.length === 0" class="text-sm text-ink/75">Для направления бонусов нет</p>
            </div>
          </section>

          <section
            class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
          >
            <h2>10. Для запуска</h2>
            <select
              v-model="builderState.meta.registrationStatus"
              aria-label="Статус регистрации"
              class="mt-4 select select-bordered h-9 w-full focus:outline-none"
            >
              <option value="">Выберите</option>
              <option value="has_registration">Есть регистрация</option>
              <option value="no_registration">Нет регистрации</option>
            </select>
            <p class="mt-2 text-xs text-ink-mute">
              Если у клиента нет регистрации, в КП добавится инструкция по запуску
            </p>
            <h2 class="mt-6">11. Партнеры</h2>
            <select
              v-model="builderState.meta.partnersNeeded"
              aria-label="Партнёры парсинга"
              class="mt-4 select select-bordered h-9 w-full focus:outline-none"
            >
              <option value="">Не нужны</option>
              <option value="yes">Нужны</option>
            </select>
          </section>
        </div>
      </div>
      <!-- Подвал сайдбара, как в исходном концепте: главная команда записи и экспорт, вход в админку -->
      <div class="border-t border-base-300 space-y-2 px-5 py-4">
        <KpButton class="w-full" :disabled="busy || !catalog" @click="save(false)">
          <i class="fa-solid fa-floppy-disk mr-2" aria-hidden="true"></i>Записать КП
        </KpButton>
        <KpButton class="w-full" variant="secondary" @click="printKp">
          <i class="fa-solid fa-file-pdf mr-2" aria-hidden="true"></i>Скачать PDF
        </KpButton>
        <a href="/admin-vue/dashboard" class="link link-neutral block text-center text-sm">В админку</a>
      </div>
    </aside>

    <!-- Превью: только чтение, контрольные элементы живут в сайдбаре слева -->
    <main class="flex-1">
      <header
        class="print-hide sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-base-300 bg-base-100 px-8 py-3"
      >
        <p class="text-sm font-semibold text-ink/70">Превью КП</p>
        <KpButton size="small" variant="secondary" @click="printKp">
          <i class="fa-solid fa-print mr-2" aria-hidden="true"></i>Печать / PDF
        </KpButton>
      </header>
      <div class="bg-gradient-to-br from-brand-50 via-base-200 to-base-200 px-6 py-6">
        <div class="mx-auto max-w-5xl border border-base-300/60 bg-base-100 shadow-[0_4px_24px_rgb(15_52_79/0.10)]">
          <div class="relative overflow-hidden bg-gradient-to-br from-ink-deep to-ink px-9 py-8 text-base-100">
            <div class="pointer-events-none absolute -right-12 -top-20 size-56 bg-brand/20 blur-3xl"></div>
            <div class="pointer-events-none absolute -bottom-24 left-1/3 size-48 bg-base-100/10 blur-3xl"></div>
            <span
              aria-hidden="true"
              class="pointer-events-none absolute -bottom-6 right-6 select-none text-7xl font-black tracking-tighter text-base-100/5"
            >
              СКОРОЗВОН
            </span>
            <div class="relative flex items-start justify-between gap-6">
              <div>
                <p class="text-xs uppercase tracking-[0.18em] text-base-100/70">Коммерческое предложение</p>
                <h1 class="mt-2 text-4xl font-black tracking-tight md:text-5xl">по сервису Скорозвон</h1>
                <p class="mt-2 text-sm text-base-100/80">
                  Дата отправки: {{ formatDate(builderState.meta.createdAt) || "—" }}
                </p>
              </div>
              <div class="border-l border-base-100/15 pl-6">
                <KpLogo on-dark />
              </div>
            </div>
          </div>

          <div class="space-y-6 p-8">
            <div v-if="totals">
              <h2 class="flex items-center gap-2 text-base font-bold text-ink">
                <span class="text-sm font-black tabular-nums text-ink">01</span>Тарификация в сервисе
              </h2>
              <div class="mt-3 bg-base-200/70 p-4">
                <p class="text-sm font-semibold text-ink">
                  Тариф «{{ tariffLabel }}» для {{ Number(builderState.calc.operatorsCount) || 0 }} пользователей
                </p>
                <div class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div
                    v-for="card in periodCards"
                    :key="card.period"
                    class="relative flex flex-col items-start border bg-base-100 p-4 text-left shadow-sm transition-shadow hover:shadow-md"
                    :class="
                      String(builderState.calc.period ?? '') === card.period
                        ? 'border-brand ring-2 ring-brand/30'
                        : 'border-base-300'
                    "
                  >
                    <span
                      v-if="String(builderState.calc.period ?? '') === card.period"
                      class="kp-chip absolute -top-3 left-1/2 -translate-x-1/2 bg-ink text-base-100"
                    >
                      Ваш тариф
                    </span>
                    <p class="text-sm font-semibold text-ink">{{ periodCardLabel(card.period) }}</p>
                    <p class="mt-2 text-xl font-bold tabular-nums text-ink">
                      {{ formatMoney(card.monthly) }} <span class="text-xs font-normal text-ink-mute">/мес</span>
                    </p>
                    <p class="mt-1 text-xs text-ink-mute">{{ formatMoney(card.perUser) }} за 1 пользователя</p>
                    <p class="mt-4 border-t border-base-300 pt-2 text-xs text-ink-mute">Итого к оплате:</p>
                    <p class="mb-3 mt-1 text-lg font-bold tabular-nums text-ink">{{ formatMoney(card.total) }}</p>
                    <span v-if="card.saving > 0" class="kp-chip mt-auto bg-ink text-base-100">
                      Выгода {{ formatMoney(card.saving) }}
                    </span>
                    <span v-else class="kp-chip mt-auto bg-base-200 text-ink-mute">Базовая цена</span>
                  </div>
                </div>
              </div>
            </div>

            <div class="bg-base-200/70 p-4">
              <div class="flex items-center justify-between gap-4">
                <h2 class="flex items-center gap-2 text-base font-bold text-ink">
                  <span class="text-sm font-black tabular-nums text-ink">02</span>Дополнительные услуги
                </h2>
                <p class="text-xs text-ink-mute normal-case tracking-normal">в месяц · за {{ periodLabel }}</p>
              </div>
              <ul v-if="selectedFeatures.length" class="mt-3 space-y-1 text-sm">
                <li v-for="feature in selectedFeatures" :key="feature.id" class="flex justify-between gap-4">
                  <span class="text-ink-mute">{{ feature.name }}</span>
                  <span class="tabular-nums text-ink-mute">×{{ formatNumber(feature.quantity) }}</span>
                </li>
              </ul>
              <p v-else class="mt-3 text-sm text-ink-mute">Дополнительные услуги не выбраны</p>
            </div>

            <div v-if="builderState.meta.clientProblem">
              <h2 class="text-sm font-bold text-ink">Задача клиента</h2>
              <p class="mt-1 text-sm text-ink-mute">
                {{
                  builderState.meta.clientProblem === "custom"
                    ? builderState.meta.customProblem || "…"
                    : builderState.meta.clientProblem
                }}
              </p>
            </div>
            <div v-if="selectedOffer" class="bg-brand-soft p-4">
              <h2 class="text-sm font-bold text-ink">{{ selectedOffer.title }}</h2>
              <p v-if="selectedOffer.description" class="mt-1 text-sm text-ink-mute">{{ selectedOffer.description }}</p>
              <ul v-if="selectedOffer.bonuses.length" class="mt-2 space-y-1 text-sm">
                <li v-for="(item, index) in selectedOffer.bonuses" :key="index">• {{ item.title }}</li>
              </ul>
            </div>
            <div v-if="totals">
              <dl class="space-y-2 text-sm">
                <div class="flex justify-between gap-4">
                  <dt class="text-ink-mute">Тариф «{{ tariffLabel }}»</dt>
                  <dd class="tabular-nums">{{ formatMoney(totals.licenseTotal) }}</dd>
                </div>
                <div v-if="totals.telephonyTotal" class="flex justify-between gap-4">
                  <dt class="text-ink-mute">Телефония и входящие</dt>
                  <dd class="tabular-nums">{{ formatMoney(totals.telephonyTotal) }}</dd>
                </div>
                <div v-if="totals.featuresTotal" class="flex justify-between gap-4">
                  <dt class="text-ink-mute">Дополнительные услуги</dt>
                  <dd class="tabular-nums">{{ formatMoney(totals.featuresTotal) }}</dd>
                </div>
                <div v-if="totals.discoveryTotal" class="flex justify-between gap-4">
                  <dt class="text-ink-mute">Дискавери</dt>
                  <dd class="tabular-nums">{{ formatMoney(totals.discoveryTotal) }}</dd>
                </div>
                <div v-if="totals.autoInformerTotal" class="flex justify-between gap-4">
                  <dt class="text-ink-mute">Автоинформатор</dt>
                  <dd class="tabular-nums">{{ formatMoney(totals.autoInformerTotal) }}</dd>
                </div>
                <div v-if="totals.robotsTotal" class="flex justify-between gap-4">
                  <dt class="text-ink-mute">Конструктор роботов</dt>
                  <dd class="tabular-nums">{{ formatMoney(totals.robotsTotal) }}</dd>
                </div>
                <div class="mt-4 flex justify-between gap-4 border-t-2 border-ink pt-4 text-base font-bold">
                  <dt>Итого за {{ periodLabel }}</dt>
                  <dd class="text-2xl font-extrabold tabular-nums text-brand-dark">{{ formatMoney(totals.total) }}</dd>
                </div>
                <div class="flex justify-between gap-4 text-xs text-ink-mute">
                  <dt>В месяц</dt>
                  <dd class="tabular-nums">{{ formatMoney(totals.monthlyTotal) }}</dd>
                </div>
              </dl>
            </div>
            <div v-if="Number(builderState.calc.startAmount) > 0" class="border border-base-300 bg-base-200/60 p-5">
              <div class="flex items-start justify-between gap-6">
                <div>
                  <h3 class="text-sm font-bold text-ink">Для старта работы</h3>
                  <p class="mt-1 text-xs whitespace-pre-line text-ink-mute">{{ builderState.calc.startAmountDesc }}</p>
                </div>
                <span class="text-lg font-black tabular-nums text-ink">
                  {{ formatMoney(Number(builderState.calc.startAmount)) }}
                </span>
              </div>
            </div>
            <div v-if="calcDetails.ai || calcDetails.tr">
              <template v-if="calcDetails.ai">
                <h2 class="text-base font-bold text-ink">Расчет — автоинформатор</h2>
                <ul class="mt-2 space-y-1 text-sm">
                  <li v-for="row in calcDetails.ai.rows" :key="row.name" class="flex justify-between gap-4">
                    <span class="text-ink-mute">{{ row.name }} · {{ row.desc }}</span>
                    <span class="tabular-nums text-ink">{{ formatMoney(row.total) }}</span>
                  </li>
                </ul>
              </template>
              <template v-if="calcDetails.tr">
                <h2 class="mt-4 text-base font-bold text-ink">Расчет — шаблонные роботы</h2>
                <ul class="mt-2 space-y-1 text-sm">
                  <li v-for="row in calcDetails.tr.templates" :key="row.name" class="flex justify-between gap-4">
                    <span class="text-ink-mute">{{ row.name }} · {{ row.desc }}</span>
                    <span class="tabular-nums text-ink">{{ formatMoney(row.total) }}</span>
                  </li>
                  <li v-if="calcDetails.tr.traffic" class="flex justify-between gap-4">
                    <span class="text-ink-mute"
                      >{{ calcDetails.tr.traffic.name }} · {{ calcDetails.tr.traffic.desc }}</span
                    >
                    <span class="tabular-nums text-ink">{{ formatMoney(calcDetails.tr.traffic.total) }}</span>
                  </li>
                </ul>
              </template>
            </div>
            <div v-if="builderState.meta.clientProblem">
              <h2 class="text-base font-bold text-ink">Задача</h2>
              <p class="mt-2 text-sm text-ink/75">
                {{
                  builderState.meta.clientProblem === "custom"
                    ? builderState.meta.customProblem
                    : builderState.meta.clientProblem
                }}
              </p>
            </div>
            <div>
              <h2 class="text-base font-bold text-ink">{{ ABOUT_SERVICE.title }}</h2>
              <p v-for="paragraph in ABOUT_SERVICE.paragraphs" :key="paragraph" class="mt-2 text-sm text-ink/75">
                {{ paragraph }}
              </p>
              <div class="mt-4 grid gap-4 md:grid-cols-2">
                <div class="bg-base-200 p-5">
                  <h3 class="text-sm font-bold text-ink">{{ ADVANTAGES.title }}</h3>
                  <ul class="mt-3 space-y-2 text-sm text-ink/75">
                    <li v-for="item in ADVANTAGES.items" :key="item" class="flex gap-2">
                      <span class="text-brand" aria-hidden="true">•</span>{{ item }}
                    </li>
                  </ul>
                </div>
                <div class="bg-base-200 p-5">
                  <h3 class="text-sm font-bold text-ink">{{ USAGE.title }}</h3>
                  <ul class="mt-3 space-y-2 text-sm text-ink/75">
                    <li v-for="item in USAGE.items" :key="item" class="flex gap-2">
                      <span class="text-brand" aria-hidden="true">•</span>{{ item }}
                    </li>
                  </ul>
                </div>
              </div>
            </div>
            <div>
              <h2 class="text-base font-bold text-ink">{{ START_STEPS.title }}</h2>
              <ol class="mt-3 space-y-2 text-sm text-ink/75">
                <li v-for="(step, index) in START_STEPS.steps" :key="step" class="flex gap-2">
                  <span class="font-black text-ink tabular-nums">{{ index + 1 }}.</span>{{ step }}
                </li>
              </ol>
              <p class="mt-2 text-xs text-ink-mute">{{ START_STEPS.note }}</p>
            </div>
            <div>
              <h2 class="text-base font-bold text-ink">{{ PARSING_PARTNERS.title }}</h2>
              <ul class="mt-3 grid gap-2 text-sm text-ink/75 md:grid-cols-2">
                <li v-for="item in PARSING_PARTNERS.items" :key="item" class="flex gap-2">
                  <span class="text-brand" aria-hidden="true">•</span>{{ item }}
                </li>
              </ul>
            </div>
            <div>
              <h2 class="text-base font-bold text-ink">Срок действия предложения</h2>
              <p class="mt-2 text-sm text-ink/75">
                Предложение действительно {{ VALIDITY_DAYS }} дней — до {{ validityDate }} г.
              </p>
            </div>
            <footer class="border-t border-base-300 pt-4 text-xs text-ink-mute">
              Скорозвон · коммерческое предложение от {{ formatDate(builderState.meta.createdAt) || "—" }}
            </footer>
            <p v-if="mismatch" role="alert" class="print-hide border border-error/40 bg-error/10 p-3 text-xs text-ink">
              <i class="fa-solid fa-triangle-exclamation mr-1 text-error" aria-hidden="true"></i>{{ mismatch }}
            </p>
            <p v-if="saveError" role="alert" class="print-hide text-sm text-error">{{ saveError }}</p>
            <div
              v-if="conflict"
              role="alert"
              class="print-hide space-y-2 border border-error/40 bg-error/10 p-3 text-xs text-ink"
            >
              <p>{{ conflict }}</p>
              <KpButton v-if="session.user?.role === 'superadmin'" variant="danger" size="small" @click="save(true)">
                <i class="fa-solid fa-gavel mr-2" aria-hidden="true"></i>Выставить вопреки
              </KpButton>
            </div>
          </div>
        </div>
      </div>
    </main>

    <KpModal :open="cardOpen" title="КП записано" @close="cardOpen = false">
      <div v-if="card" class="space-y-3 text-sm">
        <p class="text-lg font-semibold text-ink">{{ card.row.company }}</p>
        <dl class="space-y-1">
          <div class="flex justify-between">
            <dt class="text-ink-mute">Итого</dt>
            <dd class="tabular-nums">{{ formatMoney(card.row.total) }}</dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-ink-mute">Версия прайса</dt>
            <dd class="font-mono text-xs">{{ card.row.priceVersion }}</dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-ink-mute">Сделка</dt>
            <dd>
              <a
                v-if="card.row.dealUrl"
                :href="card.row.dealUrl"
                target="_blank"
                rel="noreferrer"
                class="link link-neutral"
                >открыть</a
              ><span v-else>—</span>
            </dd>
          </div>
        </dl>
        <ul v-if="cardRows.length" class="space-y-1 border-t border-base-300 pt-2">
          <li v-for="(item, index) in cardRows" :key="index" class="flex justify-between">
            <span>{{ item.id }}</span>
            <span class="tabular-nums text-ink/70">×{{ formatNumber(item.quantity) }}</span>
          </li>
        </ul>
      </div>
    </KpModal>
    <KpToastHost />
  </div>
</template>

<style>
/* Печать КП в PDF: на печать уходит только документ превью — сайдбар, тулбар и модалки скрыты,
   тёмный герой и чипы сохраняют цвет (print-color-adjust), блоки не рвутся между страницами. */
@media print {
  @page {
    margin: 12mm;
  }
  body {
    background: #fff;
  }
  .print-hide,
  dialog {
    display: none !important;
  }
  main {
    padding: 0 !important;
  }
  .kp-card {
    max-width: 100%;
    border: 0;
    box-shadow: none;
    padding: 0;
  }
  .kp-card > * {
    break-inside: avoid;
  }
  * {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
</style>
