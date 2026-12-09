<script setup lang="ts">
/**
 * Кнопка-иконка для действий в строках таблиц: тихий ghost без обводки — иконка приглушена,
 * плоскость проявляется только при наведении, смысл — в label (aria-label + title).
 * Деструктивное действие — иконка цвета error и мягкая подсветка плоскости при наведении.
 */
const props = withDefaults(defineProps<{ label: string; icon: string; danger?: boolean }>(), { danger: false });
defineEmits<{ click: [] }>();
</script>

<template>
  <button
    type="button"
    :class="[
      'flex size-8 cursor-pointer items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
      props.danger ? 'text-error hover:bg-error/10' : 'text-ink-mute hover:bg-base-200 hover:text-ink',
    ]"
    :title="props.label"
    :aria-label="props.label"
    @click="$emit('click')"
  >
    <i class="fa-solid text-sm" :class="props.icon" aria-hidden="true"></i>
  </button>
</template>
