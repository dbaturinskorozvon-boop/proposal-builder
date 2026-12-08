<script setup lang="ts">
/**
 * Кнопка бренда: одна точка правды для классов daisyUI.
 * primary — залитая brand-команда, secondary — контурная, danger — контейровая;
 * размеры btn-sm для плотных таблиц. rounded-full приходит из темы daisyUI (--radius-field).
 */
const props = withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "danger";
    size?: "std" | "small";
    disabled?: boolean;
    type?: "button" | "submit";
  }>(),
  { variant: "primary", size: "std", disabled: false, type: "button" },
);

const emit = defineEmits<{ click: [event: MouseEvent] }>();

const variantClass = (): string => {
  if (props.variant === "primary") return "btn-primary";
  if (props.variant === "danger") return "btn-error";
  return "btn-outline";
};
</script>

<template>
  <button
    :type="props.type"
    :disabled="props.disabled"
    :class="['btn', variantClass(), props.size === 'small' ? 'btn-sm' : '']"
    @click="emit('click', $event)"
  >
    <slot />
  </button>
</template>
