<script setup lang="ts">
/** Расчётные блоки превью КП: разбивка KOR-2, роботы, AI-тренажер, скоринг, сервисные и Дискавери. */
import { computed } from "vue";
import {
  builderState,
  catalog,
  discoveryOption,
  serviceAmd,
  serviceBonusDays,
  serviceCardTotal,
  serviceGridClass,
  serviceOperators,
  servicePerUser,
  serviceVisible,
} from "./state";
import { formatMoney, plural } from "../format";
import { BANNER_PRODUCTS, DISCOVERY_TARIFFS } from "./document-content";
import type { RobotCalcCard, RobotFamilyDef } from "@shared/pricing";
import {
  AI_TRAINER_MODULES,
  AI_TRAINER_TARIFFS,
  ROBOT_FAMILIES,
  SERVICE_PERIODS,
  aiTrainerDetails,
  aiTrainerTariffPeriodPrice,
  kor2CalcDetails,
  robotCalcDetails,
  scoringDetails,
  serviceTotals,
} from "@shared/pricing";

/** Разбивка расчётов автоинформатора и шаблонных роботов для документа КП. */
const calcDetails = computed(() => kor2CalcDetails(builderState.calc));

const robotCards = (family: RobotFamilyDef): RobotCalcCard[] => robotCalcDetails(builderState.calc, family);

/** Строки выбранных дискавери-продуктов для документа КП. */
const discoveryRows = computed(() => {
  const rows: { name: string; description: string; price: string }[] = [];
  for (const product of catalog.value?.discoveryProducts ?? []) {
    const optionId = discoveryOption(String(product.id));
    if (!optionId) continue;
    const option = (product.pricingOptions ?? []).find((row) => String(row.id) === optionId);
    if (!option) continue;
    rows.push({
      name: product.name,
      description: product.description ?? "",
      price: `${option.name} — ${formatMoney(option.price)}`,
    });
  }
  return rows;
});

const trainerDetails = computed(() => aiTrainerDetails(builderState.calc));
const scoring = computed(() => (builderState.calc.scoringToggle ? scoringDetails(builderState.calc) : null));

const serviceTotalsValue = computed(() => (catalog.value ? serviceTotals(catalog.value, builderState.calc) : null));

const AI_TRAINER_TARIFF_LIST = Object.values(AI_TRAINER_TARIFFS);
</script>

<template>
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
          <span class="text-ink-mute">{{ calcDetails.tr.traffic.name }} · {{ calcDetails.tr.traffic.desc }}</span>
          <span class="tabular-nums text-ink">{{ formatMoney(calcDetails.tr.traffic.total) }}</span>
        </li>
      </ul>
    </template>
  </div>
  <template v-for="family in ROBOT_FAMILIES" :key="family.key">
    <template v-for="card in robotCards(family)" :key="card.title">
      <h2 class="mt-4 text-base font-bold text-ink">Расчет — {{ family.label }}: {{ card.title }}</h2>
      <ul class="mt-2 space-y-1 text-sm">
        <li v-for="row in card.rows" :key="row.name" class="flex justify-between gap-4">
          <span class="text-ink-mute">{{ row.name }}</span>
          <span class="tabular-nums text-ink">{{ formatMoney(row.total) }}</span>
        </li>
      </ul>
      <p class="mt-1 text-xs text-ink-mute">{{ card.note }}</p>
      <div class="mt-2 flex justify-between gap-4 border-t border-base-300 pt-2 text-sm font-bold text-ink">
        <span>Итого за первый месяц</span>
        <span class="tabular-nums">{{ formatMoney(card.total) }}</span>
      </div>
    </template>
  </template>
  <template v-if="builderState.meta.proposalType === 'discovery' && trainerDetails">
    <h2 class="mt-4 text-base font-bold text-ink">Тарификация AI-тренажера</h2>
    <div class="mt-3 grid gap-3 sm:grid-cols-3">
      <div
        v-for="item in AI_TRAINER_TARIFF_LIST"
        :key="item.key"
        class="border bg-base-200/60 p-4"
        :class="item.key === trainerDetails.tariff.key ? 'border-brand' : 'border-base-300'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-sm font-black text-ink">{{ item.name }}</span>
          <span v-if="item.key === trainerDetails.tariff.key" class="bg-ink px-2 py-0.5 text-xs text-base-100"
            >Ваш тариф</span
          >
        </div>
        <p class="mt-1 text-xs text-ink-mute">{{ item.staff }} · {{ item.dialogs }} диалогов</p>
        <p class="mt-2 text-lg font-black tabular-nums text-ink">{{ formatMoney(item.monthly) }} ₽/мес</p>
        <p class="text-xs text-ink-mute">{{ formatMoney(item.quarterly) }} ₽/квартал</p>
        <p class="text-xs text-ink-mute">
          Экономия: {{ formatMoney(item.economy) }} ₽ ({{ formatMoney(Math.round(item.economy / 3)) }} в месяц)
        </p>
        <ul class="mt-2 space-y-1 text-xs text-ink-mute">
          <li v-for="module in AI_TRAINER_MODULES" :key="module.id">
            {{ module.title }}:
            {{
              item.modules[module.id] === "included" ? "входит в тариф" : `+ ${formatMoney(module.extraPrice)} руб/мес`
            }}
          </li>
        </ul>
      </div>
    </div>
    <ul class="mt-3 space-y-1 text-sm">
      <li v-for="row in trainerDetails.extraRows" :key="row.name" class="flex justify-between gap-4">
        <span class="text-ink-mute">{{ row.name }} · +{{ formatMoney(row.monthly) }} ₽/мес</span>
        <span class="tabular-nums text-ink">
          {{ formatMoney(row.monthly * row.period) }} за {{ row.period }}
          {{ plural(row.period, ["месяц", "месяца", "месяцев"]) }}
        </span>
      </li>
      <li class="flex justify-between gap-4">
        <span class="text-ink-mute"> Тариф {{ trainerDetails.tariff.name }} · {{ trainerDetails.periodHeader }} </span>
        <span class="tabular-nums text-ink">
          {{ formatMoney(aiTrainerTariffPeriodPrice(trainerDetails.tariff.key, trainerDetails.periodMonths)) }}
        </span>
      </li>
    </ul>
    <div class="mt-2 flex justify-between gap-4 border-t border-base-300 pt-2 text-sm font-bold text-ink">
      <span>Итого за период</span>
      <span class="tabular-nums">{{ formatMoney(trainerDetails.totalPeriod) }}</span>
    </div>
  </template>
  <template v-if="scoring && builderState.meta.proposalType === 'discovery'">
    <h2 class="mt-4 text-base font-bold text-ink">Скоринг баз контактов</h2>
    <ul class="mt-2 space-y-1 text-sm">
      <li v-for="row in scoring.rows" :key="row.name" class="flex justify-between gap-4">
        <span class="text-ink-mute">{{ row.name }}</span>
        <span class="tabular-nums text-ink">{{ row.value }}</span>
      </li>
    </ul>
    <p class="mt-1 text-xs text-ink-mute">{{ scoring.note }}</p>
    <div class="mt-2 flex justify-between gap-4 border-t border-base-300 pt-2 text-sm font-bold text-ink">
      <span>Чистая экономия</span>
      <span class="tabular-nums">{{ formatMoney(scoring.netSavings) }}</span>
    </div>
  </template>
  <template v-if="builderState.meta.proposalType === 'service'">
    <h2 class="mt-4 text-base font-bold text-ink">Тарификация (сервисная)</h2>
    <div class="mt-3 grid gap-3" :class="serviceGridClass">
      <div
        v-for="period in SERVICE_PERIODS.filter(serviceVisible)"
        :key="period"
        class="border bg-base-200/60 p-4"
        :class="period === builderState.calc.servicePeriod ? 'border-brand' : 'border-base-300'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-sm font-bold text-ink">
            {{ period === "daily" ? "Ежедневно" : `${period} мес.` }}
          </span>
          <span v-if="period === builderState.calc.servicePeriod" class="bg-ink px-2 py-0.5 text-xs text-base-100"
            >Ваш тариф</span
          >
        </div>
        <p class="mt-2 text-lg font-black tabular-nums text-ink">
          {{ formatMoney(serviceOperators() * servicePerUser(period)) }} ₽/мес
        </p>
        <p class="text-xs text-ink-mute">{{ formatMoney(servicePerUser(period)) }} ₽ за 1 пользователя</p>
        <p class="mt-1 text-xs text-ink-mute">Итого к оплате: {{ formatMoney(serviceCardTotal(period)) }} ₽</p>
        <p v-if="serviceBonusDays(period) > 0" class="mt-1 text-xs text-ink-mute">
          + {{ serviceBonusDays(period) }} {{ plural(serviceBonusDays(period), ["день", "дня", "дней"]) }} в подарок
        </p>
      </div>
    </div>
    <div v-if="serviceTotalsValue" class="mt-3 border border-base-300 bg-base-200/60 p-4">
      <div class="flex justify-between gap-4 text-sm">
        <span class="text-ink-mute">Лицензия</span>
        <span class="tabular-nums text-ink">{{ formatMoney(serviceTotalsValue.licenseTotal) }} ₽</span>
      </div>
      <div v-if="serviceTotalsValue.additionalTotal" class="mt-1 flex justify-between gap-4 text-sm">
        <span class="text-ink-mute">Дополнительные услуги</span>
        <span class="tabular-nums text-ink">{{ formatMoney(serviceTotalsValue.additionalTotal) }} ₽</span>
      </div>
      <div class="mt-2 flex justify-between gap-4 text-sm font-bold">
        <span class="text-ink">Итого за период</span>
        <span class="tabular-nums text-brand-dark">{{ formatMoney(serviceTotalsValue.total) }} ₽</span>
      </div>
    </div>
    <div v-if="serviceAmd && serviceAmd.total > 0" class="mt-3 border border-base-300 bg-base-200/60 p-4">
      <h3 class="text-sm font-bold text-ink">AI AMD: детектор автоответчиков</h3>
      <p class="mt-1 text-xs text-ink-mute">{{ serviceAmd.desc }}</p>
      <p class="mt-2 text-lg font-black tabular-nums text-ink">{{ formatMoney(serviceAmd.total) }} ₽</p>
    </div>
    <div v-if="builderState.calc.serviceProductsBanner" class="mt-4 border border-base-300 bg-base-200/60 p-5">
      <h3 class="text-base font-bold text-ink">{{ BANNER_PRODUCTS.title }}</h3>
      <div class="mt-3 grid gap-3 sm:grid-cols-3">
        <div v-for="card in BANNER_PRODUCTS.cards" :key="card.name" class="border border-base-300 bg-base-100 p-4">
          <p class="text-sm font-bold text-ink">{{ card.name }}</p>
          <p class="mt-1 text-xs text-ink/75">{{ card.desc }}</p>
          <div v-for="metric in card.metrics" :key="metric.value" class="mt-2">
            <p class="text-lg font-black text-ink">{{ metric.value }}</p>
            <p class="text-xs text-ink-mute">{{ metric.label }}</p>
          </div>
        </div>
      </div>
      <p class="mt-3 text-xs text-ink-mute">{{ BANNER_PRODUCTS.cta }}</p>
    </div>
  </template>
  <template v-if="builderState.meta.proposalType === 'discovery'">
    <h2 class="mt-4 text-base font-bold text-ink">AI-инструменты Скорозвона</h2>
    <div v-for="row in discoveryRows" :key="row.name" class="mt-2 border border-base-300 bg-base-200/60 p-4">
      <p class="text-sm font-bold text-ink">{{ row.name }}</p>
      <p class="mt-1 text-xs text-ink/75">{{ row.description }}</p>
      <p class="mt-2 text-sm font-black tabular-nums text-ink">{{ row.price }}</p>
    </div>
    <template v-if="builderState.calc.showDiscoveryTariffs">
      <h2 class="mt-4 text-base font-bold text-ink">{{ DISCOVERY_TARIFFS.title }}</h2>
      <p class="mt-1 text-xs text-ink/75">{{ DISCOVERY_TARIFFS.lead }}</p>
      <p class="mt-1 text-xs text-ink-mute">{{ DISCOVERY_TARIFFS.sub }}</p>
      <div class="mt-3 border border-base-300">
        <div
          class="grid grid-cols-4 gap-2 border-b border-base-300 bg-base-200/60 px-4 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute"
        >
          <span>Пакет</span><span>Минут / мес</span><span>Ставка</span><span>Цена / мес</span>
        </div>
        <div
          v-for="row in DISCOVERY_TARIFFS.rows"
          :key="row.name"
          class="grid grid-cols-4 gap-2 border-b border-base-300 px-4 py-2 text-sm last:border-b-0"
        >
          <span class="text-ink">{{ row.name }}</span>
          <span class="text-ink/75">{{ row.minutes }}</span>
          <span class="text-ink/75">{{ row.rate }}</span>
          <span class="tabular-nums text-ink">{{ row.price }}</span>
        </div>
      </div>
      <div class="mt-3 grid gap-3 sm:grid-cols-2">
        <div class="border border-base-300 bg-base-200/60 p-4">
          <h3 class="text-sm font-bold text-ink">В стоимость пакета входит</h3>
          <ul class="mt-2 space-y-1 text-xs text-ink/75">
            <li v-for="item in DISCOVERY_TARIFFS.includes" :key="item">{{ item }}</li>
          </ul>
        </div>
        <div class="border border-base-300 bg-base-200/60 p-4">
          <h3 class="text-sm font-bold text-ink">Условия</h3>
          <ul class="mt-2 space-y-1 text-xs text-ink/75">
            <li v-for="item in DISCOVERY_TARIFFS.conditions" :key="item">{{ item }}</li>
          </ul>
        </div>
      </div>
    </template>
  </template>
</template>
