<script setup lang="ts">
/** Раздел 7: конструктор шаблонных роботов — набор роботов, контакты, доля автоответчиков, диалог, телефония. */
import { asStringList, builderState, toggleInList } from "../state";

const TEMPLATE_ROBOT_LABELS: Record<string, string> = {
  informer: "Информатор",
  question: "Вопрос-ответ",
  warm: "Тёплый клиент",
  leadgen: "Лидогенерация",
  warmPro: "Тёплый клиент Pro",
};

const robotSelected = (id: string): boolean =>
  asStringList(builderState.calc.templateRobotsSelected).includes(id);

const toggleRobot = (id: string): void => {
  builderState.calc.templateRobotsSelected = toggleInList(builderState.calc.templateRobotsSelected, id);
};
</script>

<template>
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
    <div v-if="builderState.calc.showTemplateRobots" class="mt-4 space-y-3">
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
      <div class="grid gap-3 grid-cols-1">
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
</template>
