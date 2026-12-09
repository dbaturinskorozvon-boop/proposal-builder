<script setup lang="ts">
/** Раздел 3: спецпредложение — список из справочника, один выбор на КП. */
import { builderState, offers } from "../state";
</script>

<template>
  <section
    class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
  >
    <h2>3. Спецпредложение</h2>
    <select
      v-model="builderState.calc.selectedSpecialOffer"
      aria-label="Спецпредложение"
      class="mt-4 select select-bordered h-9 w-full focus:outline-none"
    >
      <option value="">Без спецпредложения</option>
      <option v-for="offer in offers" :key="offer.id" :value="offer.id">{{ offer.title }}</option>
    </select>
  </section>
</template>
