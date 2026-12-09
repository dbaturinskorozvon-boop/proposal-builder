<script setup lang="ts">
/** Разделы 10–11: статус регистрации и нужность парсинга партнёров — для блоков запуска в документе КП. */
import { builderState } from "../state";
</script>

<template>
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
    <p class="mt-2 text-xs text-ink-mute">Если у клиента нет регистрации, в КП добавится инструкция по запуску</p>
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
</template>
