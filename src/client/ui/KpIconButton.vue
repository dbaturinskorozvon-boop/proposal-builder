<script setup lang="ts">
/**
 * Кнопка-иконка для действий в строках таблиц: одинаковый размер и обводка во всех
 * разделах, смысл — в label (aria-label + title), деструктивное действие — красный контур.
 * Текстовые кнопки разной ширины в строках заменяет: колонка действий перестаёт
 * «прыгать» от строки к строке. Цвет контура — через переменную daisyUI --btn-color.
 */
const props = withDefaults(defineProps<{ label: string; icon: string; danger?: boolean }>(), { danger: false });
defineEmits<{ click: [] }>();
</script>

<template>
  <button
    type="button"
    :class="[
      'btn btn-square btn-outline h-9 w-9',
      props.danger ? '[--btn-color:var(--color-error)]' : '[--btn-color:var(--color-ink)]',
    ]"
    :title="props.label"
    :aria-label="props.label"
    @click="$emit('click')"
  >
    <i class="fa-solid text-sm" :class="props.icon" aria-hidden="true"></i>
  </button>
</template>
