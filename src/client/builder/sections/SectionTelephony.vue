<script setup lang="ts">
/** Раздел 5: телефония и возможности — пакеты минут, показ в КП, старт, Интернод, АИ-АMD, входящие и АТС, доп. услуги. */
import { computed, reactive } from "vue";
import { formatMoney } from "../../format";
import {
  PERIOD_CARDS,
  asNumberRecord,
  asStringList,
  builderState,
  catalog,
  featureQuantity,
  toggleInList,
  togglePeriod,
  visiblePeriod,
} from "../state";

const TELEPHONY_OPTIONS: { id: string; label: string }[] = [
  { id: "md_basic", label: "Минуты (посекундно)" },
  { id: "md_basic_second", label: "Минуты (минимум)" },
  { id: "md_extended", label: "Расширенные минуты" },
  { id: "md_extended_fix", label: "Расширенные, фикс" },
  { id: "md_max_fix", label: "Максимум, фикс" },
  { id: "internod", label: "Интернод" },
];

const telephonySelected = (type: string): boolean => asStringList(builderState.calc.telephonyTypes).includes(type);
const featureSelected = (id: string): boolean => asStringList(builderState.calc.selectedFeatures).includes(id);

const internodShown = (): boolean => telephonySelected("internod");
const aiAmdShown = (): boolean => telephonySelected("md_extended") || telephonySelected("internod");

const toggleTelephony = (type: string): void => {
  builderState.calc.telephonyTypes = toggleInList(builderState.calc.telephonyTypes, type);
};

const toggleFeature = (id: string): void => {
  builderState.calc.selectedFeatures = toggleInList(builderState.calc.selectedFeatures, id);
};

const setFeatureQuantity = (id: string, value: string): void => {
  builderState.calc.featureQuantities = {
    ...asNumberRecord(builderState.calc.featureQuantities),
    [id]: Number(value) || 1,
  };
};

const setFeatureCustomPrice = (id: string, value: string): void => {
  builderState.calc.featureQuantities = {
    ...asNumberRecord(builderState.calc.featureQuantities),
    [id]: Number(value) || 0,
  };
};

interface FeatureLike {
  id: string;
  name: string;
  price: number | null;
  period: string;
  defaultMonths?: number;
}

const featureExtraKind = (feature: FeatureLike): "guest" | "admin" | "dedicated" | "custom" | null => {
  if (feature.price === null || feature.price === undefined) return "custom";
  if (feature.period === "monthly_per_guest") return "guest";
  if (feature.period === "monthly_per_admin") return "admin";
  if (feature.period === "dedicated") return "dedicated";
  return null;
};

const featurePriceLabel = (feature: FeatureLike): string => {
  if (feature.price === null || feature.price === undefined) return "по запросу";
  if (feature.period === "monthly_per_guest") return `${formatMoney(feature.price)}/мес за гостя`;
  if (feature.period === "monthly_per_admin") return `${formatMoney(feature.price)}/мес за админ`;
  if (feature.period === "dedicated") return `${formatMoney(feature.price)} за ${feature.defaultMonths ?? 6} мес`;
  return `${formatMoney(feature.price)}/мес`;
};

const featureCustomValue = (feature: FeatureLike): string => {
  const stored = asNumberRecord(builderState.calc.featureQuantities)[feature.id];
  if (stored !== undefined) return String(stored);
  if (feature.period === "dedicated") return String(feature.price ?? 0);
  return "";
};

const featureMonths = reactive<Record<string, number>>({});
const monthsOf = (feature: FeatureLike): number => featureMonths[feature.id] ?? feature.defaultMonths ?? 6;
const setFeatureMonths = (id: string, value: string): void => {
  featureMonths[id] = Number(value) || 1;
};

const atcOptions = computed(() => {
  const tariffs = (catalog.value?.tariffs ?? {}) as Record<string, unknown>;
  return Object.keys((tariffs.atc as Record<string, unknown> | undefined) ?? {});
});
</script>

<template>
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
          <input type="checkbox" class="kp-check" :checked="visiblePeriod(period)" @change="togglePeriod(period)" />
          {{ period === "daily" ? "Ежедневно" : `${period} мес.` }}
        </label>
      </div>
      <p class="mt-1 text-xs text-ink-mute normal-case">
        Отключите пакеты, которые не нужно показывать клиенту. Выгода считается от самого младшего из включённых
        пакетов.
      </p>
    </fieldset>
    <div class="mt-4 grid gap-3 grid-cols-1">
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
        <textarea
          :value="String(builderState.calc.startAmountDesc ?? '')"
          rows="2"
          class="textarea w-full"
          @input="builderState.calc.startAmountDesc = ($event.target as HTMLTextAreaElement).value"
        ></textarea>
      </label>
    </div>
    <div v-if="internodShown()" class="mt-4 grid gap-3 bg-base-200/60 p-4">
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
        <select v-model="builderState.calc.internodBilling" class="select select-bordered h-9 focus:outline-none">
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
    <div v-if="aiAmdShown()" class="mt-4 grid gap-3 bg-base-200/60 p-4">
      <label class="flex items-center gap-2 text-sm">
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
    <div class="mt-4 grid gap-3 grid-cols-2">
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
        <select v-model="builderState.calc.incomingAtcType" class="select select-bordered h-9 focus:outline-none">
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
      <div v-for="feature in catalog?.features ?? []" :key="feature.id" class="text-sm">
        <label class="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            class="kp-check"
            :checked="featureSelected(feature.id)"
            @change="toggleFeature(feature.id)"
          />
          <span class="flex-1">{{ feature.name }}</span>
          <span class="shrink-0 tabular-nums text-ink-mute">{{ featurePriceLabel(feature) }}</span>
        </label>
        <div v-if="featureSelected(feature.id) && featureExtraKind(feature)" class="mt-2 ml-7 space-y-2">
          <label
            v-if="featureExtraKind(feature) === 'guest' || featureExtraKind(feature) === 'admin'"
            class="flex flex-col gap-1"
          >
            <span class="text-xs text-ink-mute">
              {{
                featureExtraKind(feature) === "guest" ? "Количество гостевых доступов" : "Количество администраторов"
              }}
            </span>
            <input
              :value="String(featureQuantity(feature.id))"
              type="number"
              min="1"
              class="input h-9 w-40"
              @input="setFeatureQuantity(feature.id, ($event.target as HTMLInputElement).value)"
            />
          </label>
          <template v-if="featureExtraKind(feature) === 'dedicated'">
            <label class="flex flex-col gap-1">
              <span class="text-xs text-ink-mute">Стоимость, ₽</span>
              <input
                :value="featureCustomValue(feature)"
                type="number"
                min="0"
                step="1000"
                class="input h-9 w-40"
                @input="setFeatureCustomPrice(feature.id, ($event.target as HTMLInputElement).value)"
              />
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-xs text-ink-mute">Количество месяцев</span>
              <input
                :value="String(monthsOf(feature))"
                type="number"
                min="1"
                step="1"
                class="input h-9 w-40"
                @input="setFeatureMonths(feature.id, ($event.target as HTMLInputElement).value)"
              />
            </label>
          </template>
          <label v-if="featureExtraKind(feature) === 'custom'" class="flex flex-col gap-1">
            <span class="text-xs text-ink-mute">Стоимость, ₽</span>
            <input
              :value="featureCustomValue(feature)"
              type="number"
              min="0"
              step="1000"
              placeholder="Укажите стоимость"
              class="input h-9 w-40"
              @input="setFeatureCustomPrice(feature.id, ($event.target as HTMLInputElement).value)"
            />
          </label>
        </div>
      </div>
    </div>
  </section>
</template>
