<script setup lang="ts">
/** Раздел 8 (вкладка Дискавери): дискавери-продукты, роботы Дискавери, AI-тренажер и скоринг баз контактов. */
import { builderState, catalog, discoveryOption } from "../state";
import { formatMoney } from "../../format";
import type { AiTrainerTariffDef } from "@shared/pricing";
import { AI_TRAINER_MODULES, AI_TRAINER_TARIFFS, ROBOT_FAMILIES } from "@shared/pricing";

/** Опции дискавери-продукта: группа с единственным выбором, но повторный клик
    по отмеченной снимает галочку (в отличие от radio). */
const setDiscoveryOption = (productId: string, optionId: string, event: Event): void => {
  const checked = (event.target as HTMLInputElement).checked;
  const next: Record<string, unknown> = {
    ...((builderState.calc.selectedDiscovery ?? {}) as Record<string, unknown>),
  };
  if (checked) next[productId] = optionId;
  else delete next[productId];
  builderState.calc.selectedDiscovery = next;
};

/** Поля роботов Дискавери: ключ хранится в calc, индексируется динамически. */
const calcVal = (key: string): unknown => (builderState.calc as Record<string, unknown>)[key];
const setCalcKey = (key: string, event: Event): void => {
  (builderState.calc as Record<string, unknown>)[key] = (event.target as HTMLInputElement).value;
};

/** AI-тренажер: модули тарифа и подключаемые за доплату. */
const trainerTariff = (): AiTrainerTariffDef =>
  AI_TRAINER_TARIFFS[String(builderState.calc.aiTrainerTariff ?? "")] ?? AI_TRAINER_TARIFFS.xs;
const trainerModuleIncluded = (id: string): boolean => trainerTariff().modules[id] === "included";
const trainerModuleChecked = (id: string): boolean =>
  trainerModuleIncluded(id) ||
  Boolean(((builderState.calc.aiTrainerExtraModules ?? {}) as Record<string, unknown>)[id]);
const toggleTrainerModule = (id: string, event: Event): void => {
  const map = { ...((builderState.calc.aiTrainerExtraModules ?? {}) as Record<string, unknown>) };
  map[id] = (event.target as HTMLInputElement).checked;
  builderState.calc.aiTrainerExtraModules = map;
};
</script>

<template>
  <section
    class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
  >
    <h2>8. Дискавери-продукты</h2>
    <label class="mt-3 flex cursor-pointer items-center justify-between">
      <span class="text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute"> Тарифы Скорозвон в КП </span>
      <input
        type="checkbox"
        class="kp-check"
        :checked="Boolean(builderState.calc.showDiscoveryTariffs)"
        @change="builderState.calc.showDiscoveryTariffs = !builderState.calc.showDiscoveryTariffs"
      />
    </label>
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
              type="checkbox"
              class="kp-check"
              :checked="discoveryOption(String(product.id)) === String(option.id)"
              @change="setDiscoveryOption(String(product.id), String(option.id), $event)"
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
    v-if="builderState.meta.proposalType === 'discovery'"
    class="mt-5 border-t border-base-300 pt-5 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
  >
    <h2>Роботы Дискавери</h2>
    <div class="mt-4 space-y-3">
      <div v-for="family in ROBOT_FAMILIES" :key="family.key" class="bg-base-200/60 p-4">
        <p class="text-sm font-semibold text-ink">{{ family.label }}</p>
        <div class="mt-3 space-y-3">
          <div v-for="scenario in family.scenarios" :key="scenario.id">
            <p class="text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
              {{ scenario.title }}
            </p>
            <div class="mt-2 grid gap-3 grid-cols-2">
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Контактов
                <input
                  :value="String(calcVal(scenario.contactsKey) ?? '')"
                  type="number"
                  min="0"
                  step="1000"
                  class="input h-9"
                  @input="setCalcKey(scenario.contactsKey, $event)"
                />
              </label>
              <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
                Сборка / интеграция, ₽
                <input
                  :value="String(calcVal(scenario.assemblyKey) ?? '')"
                  type="number"
                  min="0"
                  step="1000"
                  class="input h-9"
                  @input="setCalcKey(scenario.assemblyKey, $event)"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
  <section
    v-if="builderState.meta.proposalType === 'discovery'"
    class="mt-5 border-t border-base-300 pt-5 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
  >
    <label class="flex cursor-pointer items-center justify-between">
      <h2>AI-тренажер</h2>
      <input
        type="checkbox"
        class="kp-check"
        aria-label="Показать AI-тренажер"
        :checked="Boolean(builderState.calc.aiTrainerEnabled)"
        @change="builderState.calc.aiTrainerEnabled = !builderState.calc.aiTrainerEnabled"
      />
    </label>
    <div v-if="builderState.calc.aiTrainerEnabled" class="mt-4 space-y-3">
      <div class="grid gap-3 grid-cols-2">
        <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
          Тариф
          <select v-model="builderState.calc.aiTrainerTariff" class="select select-bordered h-9 focus:outline-none">
            <option value="xs">XS</option>
            <option value="s">S</option>
            <option value="m">M</option>
          </select>
        </label>
        <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
          Период
          <select v-model="builderState.calc.aiTrainerPeriod" class="select select-bordered h-9 focus:outline-none">
            <option value="1">1 месяц</option>
            <option value="3">3 месяца</option>
            <option value="6">6 месяцев</option>
            <option value="12">12 месяцев</option>
          </select>
        </label>
      </div>
      <div class="flex flex-wrap gap-x-6 gap-y-2">
        <label
          v-for="module in AI_TRAINER_MODULES"
          :key="module.id"
          class="flex items-center gap-2 text-sm"
          :class="trainerModuleIncluded(module.id) ? '' : 'cursor-pointer'"
        >
          <span
            v-if="trainerModuleIncluded(module.id)"
            class="inline-flex items-center border border-ink/20 bg-base-200 px-2 py-0.5 text-[0.68rem] font-semibold uppercase tracking-[0.06em] text-ink-mute"
          >
            входит
          </span>
          <input
            v-else
            type="checkbox"
            class="kp-check"
            :checked="trainerModuleChecked(module.id)"
            @change="toggleTrainerModule(module.id, $event)"
          />
          {{ module.title }}
          <span v-if="!trainerModuleIncluded(module.id)" class="text-xs text-ink-mute">
            + {{ formatMoney(module.extraPrice) }} ₽
          </span>
        </label>
      </div>
    </div>
  </section>
  <section
    v-if="builderState.meta.proposalType === 'discovery'"
    class="mt-5 border-t border-base-300 pt-5 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
  >
    <label class="flex cursor-pointer items-center justify-between">
      <h2>Скоринг баз контактов</h2>
      <input
        type="checkbox"
        class="kp-check"
        aria-label="Показать скоринг"
        :checked="Boolean(builderState.calc.scoringToggle)"
        @change="builderState.calc.scoringToggle = !builderState.calc.scoringToggle"
      />
    </label>
    <div v-if="builderState.calc.scoringToggle" class="mt-4 grid gap-3">
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        База, номеров
        <input
          :value="String(builderState.calc.scoringBaseSize ?? '')"
          type="number"
          min="0"
          step="1000"
          class="input h-9"
          @input="builderState.calc.scoringBaseSize = ($event.target as HTMLInputElement).value"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Попыток
        <input
          :value="String(builderState.calc.scoringAttempts ?? '')"
          type="number"
          min="1"
          step="1"
          class="input h-9"
          @input="builderState.calc.scoringAttempts = ($event.target as HTMLInputElement).value"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        МАВ, ₽
        <input
          :value="String(builderState.calc.scoringMavPrice ?? '')"
          type="number"
          min="0"
          step="0.01"
          class="input h-9"
          @input="builderState.calc.scoringMavPrice = ($event.target as HTMLInputElement).value"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Маркировка, ₽
        <input
          :value="String(builderState.calc.scoringMarkingPrice ?? '')"
          type="number"
          min="0"
          step="0.01"
          class="input h-9"
          @input="builderState.calc.scoringMarkingPrice = ($event.target as HTMLInputElement).value"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Телефония, ₽/мин
        <input
          :value="String(builderState.calc.scoringTelephonyRate ?? '')"
          type="number"
          min="0"
          step="0.01"
          class="input h-9"
          @input="builderState.calc.scoringTelephonyRate = ($event.target as HTMLInputElement).value"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Попытка, сек
        <input
          :value="String(builderState.calc.scoringAttemptDuration ?? '')"
          type="number"
          min="0"
          step="1"
          class="input h-9"
          @input="builderState.calc.scoringAttemptDuration = ($event.target as HTMLInputElement).value"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Отсечка, %
        <input
          :value="String(builderState.calc.scoringCutPercent ?? '')"
          type="number"
          min="0"
          max="100"
          step="1"
          class="input h-9"
          @input="builderState.calc.scoringCutPercent = ($event.target as HTMLInputElement).value"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Скоринг номера, ₽
        <input
          :value="String(builderState.calc.scoringNumberPrice ?? '')"
          type="number"
          min="0"
          step="0.01"
          class="input h-9"
          @input="builderState.calc.scoringNumberPrice = ($event.target as HTMLInputElement).value"
        />
      </label>
    </div>
  </section>
</template>
