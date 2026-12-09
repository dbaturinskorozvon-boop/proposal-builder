<script setup lang="ts">
/** Раздел 4: тарификация лицензии и период; список периодов ограничен пакетами, видимыми в КП. */
import { computed } from "vue";
import { PERIOD_CARDS, builderState, visiblePeriod } from "../state";

const visiblePeriodList = computed(() => PERIOD_CARDS.filter(visiblePeriod));
</script>

<template>
  <section
    class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
  >
    <h2>4. Тарификация</h2>
    <div class="mt-4 grid gap-3 grid-cols-1">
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
          placeholder="3000"
          class="input h-9"
          @input="builderState.calc.minutesCount = ($event.target as HTMLInputElement).value"
        />
      </label>
    </div>
  </section>
</template>
