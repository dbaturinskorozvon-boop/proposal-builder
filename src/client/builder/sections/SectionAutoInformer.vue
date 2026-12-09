<script setup lang="ts">
/** Раздел 6: автоинформатор — контакты, доля автоответчиков, длительность диалога и опции. */
import { builderState } from "../state";
</script>

<template>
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
    <div v-if="builderState.calc.showAutoInformer" class="mt-4 grid gap-3">
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Контактов
        <input
          :value="String(builderState.calc.autoInformerContacts ?? '')"
          type="number"
          min="0"
          step="1000"
          placeholder="10000"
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
          placeholder="50"
          class="input h-9"
          @input="builderState.calc.autoInformerAnswerRate = ($event.target as HTMLInputElement).value"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Длительность диалога, сек
        <input
          :value="String(builderState.calc.autoInformerDialogSeconds ?? '')"
          type="number"
          placeholder="60"
          min="0"
          step="5"
          class="input h-9"
          @input="builderState.calc.autoInformerDialogSeconds = ($event.target as HTMLInputElement).value"
        />
      </label>
      <div class="flex flex-wrap gap-x-6 gap-y-2">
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
</template>
