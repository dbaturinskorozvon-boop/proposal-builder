<script setup lang="ts">
/** Вкладка «Сервисные»: тариф, операторы, периоды, пакеты со своими ценами и бонусными днями, АИ-АMD, баннер. */
import { SERVICE_PERIODS, serviceUserPriceFor } from "@shared/pricing";
import { formatMoney } from "../../format";
import {
  asNumberRecord,
  builderState,
  catalog,
  serviceBonusDays,
  serviceFeatureQuantity,
  serviceFeatureSelected,
  serviceTariffs,
  serviceVisible,
  setServiceFeatureCustomPrice,
  setServiceFeatureMonths,
  setServiceFeatureQuantity,
  toggleServiceFeature,
} from "../state";

const toggleServicePeriod = (period: string): void => {
  const map = { ...((builderState.calc.serviceVisiblePeriods ?? {}) as Record<string, unknown>) };
  map[period] = !serviceVisible(period);
  builderState.calc.serviceVisiblePeriods = map;
  const smallest = SERVICE_PERIODS.find(serviceVisible);
  if (smallest && !serviceVisible(String(builderState.calc.servicePeriod ?? "")))
    builderState.calc.servicePeriod = smallest;
};

const servicePriceValue = (period: string): string => {
  const overrides = (builderState.calc.serviceUserPrices ?? {}) as Record<string, unknown>;
  const override = overrides[period];
  if (override !== null && override !== undefined && override !== "") return String(override);
  return String(
    serviceUserPriceFor(builderState.calc, serviceTariffs(), String(builderState.calc.serviceTariff ?? ""), period),
  );
};

const setServicePrice = (period: string, value: string): void => {
  const map = { ...((builderState.calc.serviceUserPrices ?? {}) as Record<string, unknown>) };
  map[period] = value;
  builderState.calc.serviceUserPrices = map;
};

const setServiceBonusDays = (period: string, value: string): void => {
  const map = { ...((builderState.calc.serviceBonusDays ?? {}) as Record<string, unknown>) };
  map[period] = value;
  builderState.calc.serviceBonusDays = map;
};

interface ServiceFeatureLike {
  id: string;
  name: string;
  price: number | null;
  period: string;
  defaultMonths?: number;
}

const serviceFeatureExtraKind = (feature: ServiceFeatureLike): "guest" | "admin" | "dedicated" | "custom" | null => {
  if (feature.price === null || feature.price === undefined) return "custom";
  if (feature.period === "monthly_per_guest") return "guest";
  if (feature.period === "monthly_per_admin") return "admin";
  if (feature.period === "dedicated") return "dedicated";
  return null;
};

const serviceFeaturePriceLabel = (feature: ServiceFeatureLike): string => {
  if (feature.price === null || feature.price === undefined) return "по запросу";
  if (feature.period === "monthly_per_guest") return `${formatMoney(feature.price)}/мес за гостя`;
  if (feature.period === "monthly_per_admin") return `${formatMoney(feature.price)}/мес за админ`;
  if (feature.period === "dedicated") return `${formatMoney(feature.price)} за ${feature.defaultMonths ?? 6} мес`;
  return `${formatMoney(feature.price)}/мес`;
};

const serviceFeatureCustomValue = (feature: ServiceFeatureLike): string => {
  const stored = asNumberRecord(builderState.calc.serviceFeatureQuantities)[feature.id];
  if (stored !== undefined) return String(stored);
  if (feature.period === "dedicated") return String(feature.price ?? 0);
  return "";
};

const serviceFeatureMonths = (feature: ServiceFeatureLike): number =>
  asNumberRecord(builderState.calc.serviceFeatureQuantities)[`${feature.id}-months`] ?? feature.defaultMonths ?? 6;
</script>

<template>
  <section
    v-if="builderState.meta.proposalType === 'service'"
    class="mt-5 border-t border-base-300 pt-5 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
  >
    <h2>Сервисные</h2>
    <div class="mt-4 grid gap-3 grid-cols-1">
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Тариф лицензии
        <select v-model="builderState.calc.serviceTariff" class="select select-bordered h-9 focus:outline-none">
          <option value="basic">Базовый</option>
          <option value="pro">Профессиональный</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Пользователей
        <input
          :value="String(builderState.calc.serviceOperatorsCount ?? '')"
          type="number"
          min="1"
          class="input h-9"
          @input="builderState.calc.serviceOperatorsCount = ($event.target as HTMLInputElement).value"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Период
        <select v-model="builderState.calc.servicePeriod" class="select select-bordered h-9 focus:outline-none">
          <option v-for="period in SERVICE_PERIODS" :key="period" :value="period">
            {{ period === "daily" ? "Ежедневно" : `${period} мес.` }}
          </option>
        </select>
      </label>
    </div>
    <div class="mt-4 space-y-2">
      <p class="text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">Пакеты в КП</p>
      <div v-for="period in SERVICE_PERIODS" :key="period" class="border border-base-300 bg-base-200/60 p-3">
        <label class="flex cursor-pointer items-center justify-between gap-2">
          <span class="text-sm font-semibold text-ink">
            {{ period === "daily" ? "Ежедневно" : `${period} мес.` }}
          </span>
          <span class="flex items-center gap-2 text-xs text-ink-mute">
            показывать
            <input
              type="checkbox"
              class="kp-check"
              :checked="serviceVisible(period)"
              @change="toggleServicePeriod(period)"
            />
          </span>
        </label>
        <div class="mt-2 grid grid-cols-2 gap-2">
          <label class="flex flex-col gap-1 text-[0.68rem] font-semibold uppercase tracking-[0.06em] text-ink-mute">
            Цена за польз., ₽
            <input
              :value="servicePriceValue(period)"
              type="number"
              min="0"
              step="0.01"
              class="input h-8"
              @input="setServicePrice(period, ($event.target as HTMLInputElement).value)"
            />
          </label>
          <label class="flex flex-col gap-1 text-[0.68rem] font-semibold uppercase tracking-[0.06em] text-ink-mute">
            Бонус, дней
            <input
              :value="String(serviceBonusDays(period))"
              type="number"
              min="0"
              step="1"
              class="input h-8"
              @input="setServiceBonusDays(period, ($event.target as HTMLInputElement).value)"
            />
          </label>
        </div>
      </div>
    </div>
    <label class="mt-4 flex cursor-pointer items-center justify-between">
      <span class="text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">AI-АМД (автообзвон)</span>
      <input
        type="checkbox"
        class="kp-check"
        :checked="Boolean(builderState.calc.serviceAiAmdEnabled)"
        @change="builderState.calc.serviceAiAmdEnabled = !builderState.calc.serviceAiAmdEnabled"
      />
    </label>
    <div v-if="builderState.calc.serviceAiAmdEnabled" class="mt-3 space-y-3">
      <div class="grid gap-3 grid-cols-2">
        <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
          Режим
          <select v-model="builderState.calc.serviceAiAmdMode" class="select select-bordered h-9 focus:outline-none">
            <option value="base">База номеров</option>
            <option value="attempts">Попытки</option>
          </select>
        </label>
        <template v-if="builderState.calc.serviceAiAmdMode === 'attempts'">
          <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
            Инициаций
            <input
              :value="String(builderState.calc.serviceAiAmdInitiations ?? '')"
              type="number"
              min="0"
              step="1000"
              class="input h-9"
              @input="builderState.calc.serviceAiAmdInitiations = ($event.target as HTMLInputElement).value"
            />
          </label>
          <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
            Цена инициации, коп
            <input
              :value="String(builderState.calc.serviceAiAmdInitiationPrice ?? '')"
              type="number"
              min="0"
              step="1"
              class="input h-9"
              @input="builderState.calc.serviceAiAmdInitiationPrice = ($event.target as HTMLInputElement).value"
            />
          </label>
        </template>
        <template v-else>
          <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
            Номеров
            <input
              :value="String(builderState.calc.serviceAiAmdNumbers ?? '')"
              type="number"
              min="0"
              step="1000"
              class="input h-9"
              @input="builderState.calc.serviceAiAmdNumbers = ($event.target as HTMLInputElement).value"
            />
          </label>
          <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
            Попыток
            <input
              :value="String(builderState.calc.serviceAiAmdAttempts ?? '')"
              type="number"
              min="0"
              step="1"
              class="input h-9"
              @input="builderState.calc.serviceAiAmdAttempts = ($event.target as HTMLInputElement).value"
            />
          </label>
          <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
            Цена попытки, коп
            <input
              :value="String(builderState.calc.serviceAiAmdPrice ?? '')"
              type="number"
              min="0"
              step="1"
              class="input h-9"
              @input="builderState.calc.serviceAiAmdPrice = ($event.target as HTMLInputElement).value"
            />
          </label>
        </template>
      </div>
    </div>
    <div class="mt-4 space-y-2">
      <p class="text-sm font-semibold text-ink">Возможности</p>
      <div v-for="feature in catalog?.features ?? []" :key="feature.id" class="text-sm">
        <label class="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            class="kp-check"
            :checked="serviceFeatureSelected(feature.id)"
            @change="toggleServiceFeature(feature.id)"
          />
          <span class="flex-1">{{ feature.name }}</span>
          <span class="shrink-0 tabular-nums text-ink-mute">{{ serviceFeaturePriceLabel(feature) }}</span>
        </label>
        <div v-if="serviceFeatureSelected(feature.id) && serviceFeatureExtraKind(feature)" class="mt-2 ml-7 space-y-2">
          <label
            v-if="serviceFeatureExtraKind(feature) === 'guest' || serviceFeatureExtraKind(feature) === 'admin'"
            class="flex flex-col gap-1"
          >
            <span class="text-xs text-ink-mute">
              {{
                serviceFeatureExtraKind(feature) === "guest"
                  ? "Количество гостевых доступов"
                  : "Количество администраторов"
              }}
            </span>
            <input
              :value="String(serviceFeatureQuantity(feature.id))"
              type="number"
              min="1"
              class="input h-9 w-40"
              @input="setServiceFeatureQuantity(feature.id, ($event.target as HTMLInputElement).value)"
            />
          </label>
          <template v-if="serviceFeatureExtraKind(feature) === 'dedicated'">
            <label class="flex flex-col gap-1">
              <span class="text-xs text-ink-mute">Стоимость, ₽</span>
              <input
                :value="serviceFeatureCustomValue(feature)"
                type="number"
                min="0"
                step="1000"
                class="input h-9 w-40"
                @input="setServiceFeatureCustomPrice(feature.id, ($event.target as HTMLInputElement).value)"
              />
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-xs text-ink-mute">Количество месяцев</span>
              <input
                :value="String(serviceFeatureMonths(feature))"
                type="number"
                min="1"
                step="1"
                class="input h-9 w-40"
                @input="setServiceFeatureMonths(feature.id, ($event.target as HTMLInputElement).value)"
              />
            </label>
          </template>
          <label v-if="serviceFeatureExtraKind(feature) === 'custom'" class="flex flex-col gap-1">
            <span class="text-xs text-ink-mute">Стоимость, ₽</span>
            <input
              :value="serviceFeatureCustomValue(feature)"
              type="number"
              min="0"
              step="1000"
              placeholder="Укажите стоимость"
              class="input h-9 w-40"
              @input="setServiceFeatureCustomPrice(feature.id, ($event.target as HTMLInputElement).value)"
            />
          </label>
        </div>
      </div>
    </div>
    <label class="mt-4 flex cursor-pointer items-center justify-between">
      <span class="text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">Баннер продуктов в КП</span>
      <input
        type="checkbox"
        class="kp-check"
        :checked="Boolean(builderState.calc.serviceProductsBanner)"
        @change="builderState.calc.serviceProductsBanner = !builderState.calc.serviceProductsBanner"
      />
    </label>
  </section>
</template>
