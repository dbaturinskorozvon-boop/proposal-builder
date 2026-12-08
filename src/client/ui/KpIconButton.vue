<script setup lang="ts">
/**
 * Кнопка-иконка для действий в строках таблиц: одинаковый размер во всех разделах, смысл —
 * в label (aria-label + title). Без рамок — волосяные квадраты вокруг каждой иконки шумят
 * в строке; деструктивное действие — красная иконка. Цвет — через переменную daisyUI
 * --btn-color; наведение подсвечивает плоскость base-200.
 */
const props = withDefaults(defineProps<{ label: string; icon: string; danger?: boolean }>(), { danger: false });
defineEmits<{ click: [] }>();
</script>

<template>
  <button
    type="button"
    :class="[
      'btn btn-square btn-ghost h-9 w-9',
      props.danger ? '[--btn-color:var(--color-error)]' : '[--btn-color:var(--color-ink)]',
    ]"
    :title="props.label"
    :aria-label="props.label"
    @click="$emit('click')"
  >
    <i class="fa-solid text-base" :class="props.icon" aria-hidden="true"></i>
  </button>
</template>
