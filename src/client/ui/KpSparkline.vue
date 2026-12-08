<script setup lang="ts">
import { computed } from "vue";

/**
 * Спарклайн без библиотек: инлайновый SVG, точки — значения по дням (нули сохранены).
 * Путь строится в viewBox «0 0 N-1 100»: x — индекс дня, y — значение против максимума окна.
 */
const props = defineProps<{ points: number[]; caption?: string }>();

const max = computed(() => Math.max(1, ...props.points));

const linePath = computed(() => {
  const n = props.points.length;
  if (n === 0) return "";
  return props.points
    .map((value, index) => {
      const x = n === 1 ? 0 : index;
      const y = 100 - (value / max.value) * 100;
      return `${index === 0 ? "M" : "L"}${x} ${y.toFixed(2)}`;
    })
    .join(" ");
});

const areaPath = computed(() => {
  if (props.points.length === 0) return "";
  const last = props.points.length - 1;
  return `${linePath.value} L${last} 100 L0 100 Z`;
});
</script>

<template>
  <div>
    <svg
      :viewBox="`0 0 ${Math.max(1, props.points.length - 1)} 100`"
      class="h-16 w-full"
      preserveAspectRatio="none"
      role="img"
      :aria-label="props.caption ?? 'График по дням'"
    >
      <path :d="areaPath" class="fill-brand/15" />
      <path :d="linePath" class="fill-none stroke-brand" stroke-width="2" vector-effect="non-scaling-stroke" />
    </svg>
    <p v-if="props.caption" class="mt-2 text-xs text-ink/70">{{ props.caption }}</p>
  </div>
</template>
