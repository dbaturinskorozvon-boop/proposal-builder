<script setup lang="ts">
/**
 * Кнопка бренда: одна точка правды для классов daisyUI.
 * primary — залитая brand-команда (главное действие), secondary — контурная чернильная
 * (нейтральные действия), danger — красный ghost (деструктив): primary и danger не сливаются.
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
  if (props.variant === "danger") return "btn-danger-ghost";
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
