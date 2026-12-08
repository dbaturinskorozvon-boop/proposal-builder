<script setup lang="ts">
/**
 * Таблица бренда: обёртка со скроллом и лимитом высоты, шапка и первая колонка липнут
 * (правила в app.css под .kp-table), числа в ячейках — класс .num (tabular-nums, вправо).
 */
</script>

<template>
  <div class="max-h-[70vh] overflow-auto rounded-2xl border border-base-300 bg-base-100" tabindex="0">
    <table class="table kp-table">
      <slot />
    </table>
  </div>
</template>
