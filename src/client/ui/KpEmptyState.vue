<script setup lang="ts">
/**
 * Пустое состояние с объяснением и (иногда) ссылкой: пустой список сам по себе ничего не говорит,
 * поэтому заголовок и текст объясняют, откуда берутся данные и куда нажать.
 */
const props = defineProps<{ title: string; text: string; linkHref?: string; linkLabel?: string }>();
</script>

<template>
  <div class="rounded-2xl border border-dashed border-base-300 bg-base-200/50 p-8 text-center">
    <p class="text-base font-semibold text-ink">{{ props.title }}</p>
    <p class="mt-2 text-sm text-ink/70">{{ props.text }}</p>
    <a
      v-if="props.linkHref && props.linkLabel"
      :href="props.linkHref"
      class="mt-4 inline-block text-sm font-medium text-brand hover:text-brand-dark"
    >
      {{ props.linkLabel }}
    </a>
  </div>
</template>
