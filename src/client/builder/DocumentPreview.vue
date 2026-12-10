<script setup lang="ts">
/** Документ КП (превью): только чтение — итоги, разбивка расчётов и текстовые блоки; контрольные элементы живут в сайдбаре. */
import { computed } from "vue";
import { serviceTotals } from "@shared/pricing";
import { session } from "../api/session";
import {
  PERIOD_CARDS,
  asStringList,
  builderState,
  catalog,
  content,
  featureQuantity,
  offers,
  serviceFeatureQuantity,
  totals,
  visiblePeriod,
} from "./state";
import { KpButton, KpLogo } from "../ui";
import { formatDate, formatDateLong, formatMoney, formatNumber } from "../format";
import { ABOUT_SERVICE, ADVANTAGES, PARSING_PARTNERS, START_STEPS, USAGE, VALIDITY_DAYS } from "./document-content";
import PreviewCalculations from "./PreviewCalculations.vue";

defineProps<{ mismatch: string; saveError: string; conflict: string }>();
const emit = defineEmits<{ (event: "print"): void; (event: "forceSave"): void }>();

/** Выбранные бонусы и их названия для документа КП. */
const selectedBonuses = computed(() => asStringList(builderState.meta.bonuses));
const bonusTitle = (id: string): string => content.value?.bonuses.find((bonus) => bonus.id === id)?.title ?? id;

const selectedOffer = computed(() => offers.value.find((offer) => offer.id === builderState.calc.selectedSpecialOffer));

/** Выбранные доп. услуги для блока документа: человеческое имя фичи и количество. */
const selectedFeatures = computed(() =>
  asStringList(builderState.calc.selectedFeatures).map((id) => ({
    id,
    name: catalog.value?.features?.find((feature) => feature.id === id)?.name ?? id,
    quantity: featureQuantity(id),
  })),
);
/** Сервисный режим: список услуг и итоги берём из сервисных полей (serviceTotal оригинала). */
const isService = computed(() => builderState.meta.proposalType === "service");
const serviceDoc = computed(() => (catalog.value ? serviceTotals(catalog.value, builderState.calc) : null));
const serviceDocFeatures = computed(() =>
  asStringList(builderState.calc.serviceSelectedFeatures).map((id) => ({
    id,
    name: catalog.value?.features?.find((feature) => feature.id === id)?.name ?? id,
    quantity: serviceFeatureQuantity(id),
  })),
);
const docFeatures = computed(() => (isService.value ? serviceDocFeatures.value : selectedFeatures.value));
const docLicense = computed(() =>
  isService.value && serviceDoc.value ? serviceDoc.value.licenseTotal : (totals.value?.licenseTotal ?? 0),
);
const docFeaturesTotal = computed(() =>
  isService.value && serviceDoc.value ? serviceDoc.value.additionalTotal : (totals.value?.featuresTotal ?? 0),
);
const docAmd = computed(() => (isService.value && serviceDoc.value ? serviceDoc.value.aiAmdTotal : 0));
const docTotal = computed(() =>
  isService.value && serviceDoc.value ? serviceDoc.value.total : (totals.value?.total ?? 0),
);
const docMonthly = computed(() => (isService.value ? 0 : (totals.value?.monthlyTotal ?? 0)));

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

/** Срок действия документа: дата создания + 14 дней, как в оригинале КП. */
const validityDate = computed(() => {
  const base = builderState.meta.createdAt ? new Date(builderState.meta.createdAt) : null;
  if (!base || Number.isNaN(base.getTime())) return "—";
  base.setDate(base.getDate() + VALIDITY_DAYS);
  return formatDateLong(base.toISOString().slice(0, 10));
});
</script>

<template>
  <main class="flex-1">
    <header
      class="print-hide sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-base-300 bg-base-100 px-8 py-3"
    >
      <p class="text-sm font-semibold text-ink/70">Превью КП</p>
      <KpButton size="small" variant="secondary" @click="emit('print')">
        <i class="fa-solid fa-print mr-2" aria-hidden="true"></i>Печать / PDF
      </KpButton>
    </header>
    <div class="kp-doc-wrap bg-gradient-to-br from-brand-50 via-base-200 to-base-200 px-6 py-6">
      <div
        class="kp-doc mx-auto max-w-5xl border border-base-300/60 bg-base-100 shadow-[0_4px_24px_rgb(15_52_79/0.10)]"
      >
        <div class="kp-hero relative overflow-hidden bg-gradient-to-br from-ink-deep to-ink px-9 py-8 text-base-100">
          <div class="kp-hero-deco pointer-events-none absolute -right-12 -top-20 size-56 bg-brand/20 blur-3xl"></div>
          <div
            class="kp-hero-deco pointer-events-none absolute -bottom-24 left-1/3 size-48 bg-base-100/10 blur-3xl"
          ></div>
          <span
            aria-hidden="true"
            class="kp-hero-deco pointer-events-none absolute -bottom-6 right-6 select-none text-7xl font-black tracking-tighter text-base-100/5"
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

        <div class="kp-doc-body space-y-6 p-8">
          <div v-if="totals">
            <h2 class="flex items-center gap-2 text-base font-bold text-ink">
              <span class="text-sm font-black tabular-nums text-ink">01</span>Тарификация в сервисе
            </h2>
            <div class="kp-tariff-box mt-3 bg-base-200/70 p-4">
              <p class="text-sm font-semibold text-ink">
                Тариф «{{ tariffLabel }}» для {{ Number(builderState.calc.operatorsCount) || 0 }} пользователей
              </p>
              <div class="kp-price-grid mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div
                  v-for="card in periodCards"
                  :key="card.period"
                  class="kp-price-card relative flex flex-col items-start border bg-base-100 p-4 text-left shadow-sm transition-shadow hover:shadow-md"
                  :class="
                    String(builderState.calc.period ?? '') === card.period
                      ? 'border-brand ring-2 ring-brand/30'
                      : 'border-base-300'
                  "
                >
                  <span
                    v-if="String(builderState.calc.period ?? '') === card.period"
                    class="kp-price-chip kp-chip absolute -top-3 left-1/2 -translate-x-1/2 bg-ink text-base-100"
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
                  <span v-if="card.saving > 0" class="kp-price-foot kp-chip mt-auto bg-ink text-base-100">
                    Выгода {{ formatMoney(card.saving) }}
                  </span>
                  <span v-else class="kp-price-foot kp-chip mt-auto bg-base-200 text-ink-mute">Базовая цена</span>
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
            <ul v-if="docFeatures.length" class="mt-3 space-y-1 text-sm">
              <li v-for="feature in docFeatures" :key="feature.id" class="flex justify-between gap-4">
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
                <dd class="tabular-nums">{{ formatMoney(docLicense) }}</dd>
              </div>
              <div v-if="totals.telephonyTotal" class="flex justify-between gap-4">
                <dt class="text-ink-mute">Телефония и входящие</dt>
                <dd class="tabular-nums">{{ formatMoney(totals.telephonyTotal) }}</dd>
              </div>
              <div v-if="docFeaturesTotal" class="flex justify-between gap-4">
                <dt class="text-ink-mute">Дополнительные услуги</dt>
                <dd class="tabular-nums">{{ formatMoney(docFeaturesTotal) }}</dd>
              </div>
              <div v-if="docAmd" class="flex justify-between gap-4">
                <dt class="text-ink-mute">AI AMD</dt>
                <dd class="tabular-nums">{{ formatMoney(docAmd) }}</dd>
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
                <dd class="text-2xl font-extrabold tabular-nums text-brand-dark">{{ formatMoney(docTotal) }}</dd>
              </div>
              <div v-if="!isService" class="flex justify-between gap-4 text-xs text-ink-mute">
                <dt>В месяц</dt>
                <dd class="tabular-nums">{{ formatMoney(docMonthly) }}</dd>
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

          <PreviewCalculations />
          <template v-if="builderState.meta.bonuses.length > 0">
            <h2 class="mt-4 text-base font-bold text-ink">Бонусы и спецусловия</h2>
            <ul class="mt-2 space-y-1 text-sm">
              <li v-for="bonus in selectedBonuses" :key="bonus" class="flex justify-between gap-4">
                <span class="text-ink-mute">{{ bonusTitle(bonus) }}</span>
                <span class="text-ink">включено</span>
              </li>
            </ul>
          </template>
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
          <div class="kp-about">
            <h2 class="text-base font-bold text-ink">{{ ABOUT_SERVICE.title }}</h2>
            <p v-for="paragraph in ABOUT_SERVICE.paragraphs" :key="paragraph" class="mt-2 text-sm text-ink/75">
              {{ paragraph }}
            </p>
            <div class="kp-benefits mt-4 grid gap-4 md:grid-cols-2">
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
          <div class="kp-validity">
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
            <KpButton
              v-if="session.user?.role === 'superadmin'"
              variant="danger"
              size="small"
              @click="emit('forceSave')"
            >
              <i class="fa-solid fa-gavel mr-2" aria-hidden="true"></i>Выставить вопреки
            </KpButton>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>
<style>
/* Печать КП в PDF: на печать уходит только документ превью — сайдбар, тулбар и модалки скрыты,
   тёмный герой и чипы сохраняют цвет (print-color-adjust), блоки не рвутся между страницами. */
@media print {
  @page {
    margin: 8mm;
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
  /* печать/PDF: шапка компактнее, карточки цен одной ровной сеткой */
  .kp-hero {
    padding: 16px 24px;
  }
  .kp-hero-deco {
    display: none !important;
  }
  .kp-hero h1 {
    font-size: 1.7rem;
  }
  /* бейдж «Ваш тариф» как на экране: по центру, на верхней границе карточки */
  .kp-price-chip {
    top: -9px !important;
    left: 50% !important;
    right: auto !important;
    translate: -50% 0 !important;
    transform: none !important;
    font-size: 0.55rem !important;
    padding: 1px 6px !important;
  }
  .kp-price-foot {
    width: 100%;
    display: flex !important;
    justify-content: center !important;
    align-items: center;
    white-space: normal !important;
    font-size: 0.55rem !important;
    padding: 2px 4px !important;
    text-align: center;
  }
  .kp-tariff-box {
    margin-top: 8px !important;
    padding: 8px !important;
  }
  .kp-doc-wrap {
    background: #fff !important;
    padding: 0 !important;
  }
  /* документ на всю ширину страницы, без рамки и тени */
  .kp-doc {
    max-width: 100% !important;
    border: 0 !important;
    box-shadow: none !important;
  }
  .kp-doc-body {
    padding: 20px 24px !important;
  }
  .kp-doc-body > * + * {
    margin-top: 14px !important;
  }
  .kp-price-grid {
    margin-top: 18px !important;
  }
  .kp-price-card p {
    margin-top: 2px !important;
    margin-bottom: 2px !important;
  }
  /* блок «о сервисе» с карточками не рвётся и уплотнён, чтобы влез на первую страницу */
  .kp-about {
    break-inside: avoid;
  }
  .kp-benefits > div {
    padding: 8px !important;
  }
  .kp-benefits ul {
    margin-top: 6px !important;
  }
  .kp-benefits ul li {
    margin-top: 2px !important;
    font-size: 0.72rem !important;
  }
  .kp-about > p {
    margin-top: 4px !important;
  }
  .kp-validity {
    break-inside: avoid;
  }
  .kp-price-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
    gap: 6px !important;
  }
  .kp-price-card {
    box-shadow: none !important;
    padding: 8px !important;
    break-inside: avoid;
  }
  .kp-price-card p {
    font-size: 0.62rem;
  }
  .kp-price-card .text-xl {
    font-size: 0.95rem;
  }
}
</style>
