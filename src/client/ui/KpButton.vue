<script setup lang="ts">
/**
 * Кнопка бренда: одна точка правды для классов daisyUI.
 * primary — залитая brand-команда (главное действие), secondary — контурная чернильная
 * (нейтральные действия), danger — красный контур (деструктив): primary и danger не сливаются.
 * Цвет контурных задаётся переменной daisyUI --btn-color через arbitrary-свойство Tailwind —
 * это производная фреймворка, а не рукописное правило поверх него.
 * Отключённое состояние рисует сам daisyUI (.btn:disabled — серая подложка без обводки).
 * Размеры btn-sm/md из daisyUI; приходит из темы (--radius-field).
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

const INK_OUTLINE = "btn-outline [--btn-color:var(--color-ink)] hover:text-base-100";
const variantClass = (): string => {
  if (props.variant === "danger") return `btn-outline [--btn-color:var(--color-error)] hover:text-base-100`;
  if (props.variant === "secondary") return INK_OUTLINE;
  return "btn [--btn-color:var(--color-brand)] text-base-100 hover:[--btn-color:var(--color-brand-dark)] hover:text-base-100";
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
