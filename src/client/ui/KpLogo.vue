<script setup lang="ts">
import logo from "../assets/brand/logo.svg";
import logoWhite from "../assets/brand/logo-white.svg";

/**
 * Логотип бренда в одном месте: размер во всех шапках панелей одинаковый (левый верхний
 * угол сайдбара админки и конструктора), вариант зависит от подложки — на тёмной белой.
 */
const props = withDefaults(defineProps<{ onDark?: boolean }>(), { onDark: false });
</script>

<template>
  <img :src="props.onDark ? logoWhite : logo" alt="Скорозвон" width="164" height="54" class="h-auto w-40" />
</template>
