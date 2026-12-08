<script setup lang="ts">
/**
 * Карточка метрики обзора: rounded-2xl из темы; вариант own — «наша» колонка бренда
 * (оранжевая рамка и цифра), как в скиле skorozvon-design.
 */
const props = withDefaults(defineProps<{ label: string; value: string; hint?: string; own?: boolean }>(), {
  hint: "",
  own: false,
});
</script>

<template>
  <div class="border p-5" :class="props.own ? 'border-brand/30 bg-brand-soft' : 'border-base-300 bg-base-100'">
    <p class="text-xs uppercase tracking-[0.08em] text-ink-mute">{{ props.label }}</p>
    <p class="mt-2 text-3xl font-black tabular-nums tracking-tight" :class="props.own ? 'text-brand-dark' : 'text-ink'">
      {{ props.value }}
    </p>
    <p v-if="props.hint" class="mt-1 text-xs text-ink-mute">{{ props.hint }}</p>
  </div>
</template>
