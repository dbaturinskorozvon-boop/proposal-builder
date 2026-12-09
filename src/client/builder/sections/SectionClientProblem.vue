<script setup lang="ts">
/** Раздел 2: задача клиента — список из справочника (настраивается в админке) или свой вариант. */
import { computed } from "vue";
import { asStringList, builderState, content } from "../state";

const problems = computed(() => asStringList(content.value?.clientProblems));
</script>

<template>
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
</template>
