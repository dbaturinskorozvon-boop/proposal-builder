<script setup lang="ts">
/**
 * Бейдж статуса: тон из палитры бренда (success/error/warning/neutral), rounded-full из темы.
 */
const props = withDefaults(defineProps<{ text: string; tone?: "neutral" | "success" | "error" | "warning" }>(), {
  tone: "neutral",
});

const toneClass = (): string => {
  if (props.tone === "success") return "badge-success";
  if (props.tone === "error") return "badge-error";
  if (props.tone === "warning") return "badge-warning";
  return "badge-ghost";
};
</script>

<template>
  <span class="badge" :class="toneClass()">{{ props.text }}</span>
</template>
