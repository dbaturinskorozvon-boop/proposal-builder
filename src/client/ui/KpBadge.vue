<script setup lang="ts">
/**
 * Бейдж статуса: только тональные варианты daisyUI поверх бренд-токенов темы.
 * success — badge-neutral (чернильный залитый: в токенах скила зелёного нет),
 * error — badge-error (brand-700), warning — badge-warning (приглушённый slate),
 * neutral — badge-ghost (мягкий контур). Rounded-full приходит из темы daisyUI.
 */
const props = withDefaults(defineProps<{ text: string; tone?: "neutral" | "success" | "error" | "warning" }>(), {
  tone: "neutral",
});

const toneClass = (): string => {
  if (props.tone === "success") return "badge-neutral";
  if (props.tone === "error") return "badge-error";
  if (props.tone === "warning") return "badge-warning";
  return "badge-ghost";
};
</script>

<template>
  <span class="badge" :class="toneClass()">{{ props.text }}</span>
</template>
