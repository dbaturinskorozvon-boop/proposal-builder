<script setup lang="ts">
import { computed } from "vue";

/**
 * Бейдж статуса: тихий контурный чип без залитых плашек — статус читается текстом и
 * иконкой, а не цветом. success — чернильный текст с галочкой; error/warning — приглушённые
 * с крестом/восклицательным; neutral — просто контур. Rounded corners запрещены темой.
 */
const props = withDefaults(defineProps<{ text: string; tone?: "neutral" | "success" | "error" | "warning" }>(), {
  tone: "neutral",
});

const icon = computed(() => {
  if (props.tone === "success") return "fa-circle-check";
  if (props.tone === "error") return "fa-circle-xmark";
  if (props.tone === "warning") return "fa-triangle-exclamation";
  return "";
});
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 border border-base-300 bg-base-100 px-2 py-0.5 text-[0.7rem] font-semibold uppercase tracking-[0.06em]"
    :class="props.tone === 'success' ? 'text-ink' : 'text-ink-mute'"
  >
    <i v-if="icon" class="fa-solid" :class="icon" aria-hidden="true"></i>
    {{ props.text }}
  </span>
</template>
