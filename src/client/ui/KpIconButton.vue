<script setup lang="ts">
/**
 * Кнопка-иконка для действий в строках таблиц: одинаковый размер и волосяная обводка во
 * всех разделах, смысл — в label (aria-label + title). Деструктивное действие — красная
 * иконка и обводка через переменную daisyUI --btn-color. При наведении плоскость подсвечивается
 * base-200 без смены цвета иконки — у daisyUI hover-состояние залило бы квадрат цветом кнопки.
 */
const props = withDefaults(defineProps<{ label: string; icon: string; danger?: boolean }>(), { danger: false });
defineEmits<{ click: [] }>();
</script>

<template>
  <button
    type="button"
    :class="[
      'btn btn-square btn-outline h-8 w-8',
      props.danger
        ? '[--btn-color:var(--color-error)] hover:text-base-100'
        : '[--btn-color:var(--color-ink-mute)] hover:bg-ink hover:text-base-100',
    ]"
    :title="props.label"
    :aria-label="props.label"
    @click="$emit('click')"
  >
    <i class="fa-solid text-sm" :class="props.icon" aria-hidden="true"></i>
  </button>
</template>
