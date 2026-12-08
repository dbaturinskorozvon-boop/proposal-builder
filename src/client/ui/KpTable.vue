<script setup lang="ts">
/**
 * Таблица бренда: обёртка со скроллом и лимитом высоты, шапка и первая колонка липнут
 * (правила в app.css под .kp-table), числа в ячейках — класс .num (tabular-nums, вправо).
 * loading — скелетон строк той же высоты, что у реальных: контейнер не схлопывается
 * и не прыгает, когда данные доезжают после каркаса.
 */
const props = withDefaults(defineProps<{ loading?: boolean }>(), { loading: false });
</script>

<template>
  <div
    class="max-h-[70vh] overflow-auto rounded-2xl border border-base-300 bg-base-100"
    tabindex="0"
    :aria-busy="props.loading || undefined"
  >
    <table class="table kp-table">
      <slot />
      <tbody v-if="props.loading">
        <tr v-for="row in 5" :key="row">
          <td v-for="cell in 6" :key="cell">
            <span class="kp-skeleton block h-4 w-full max-w-40"></span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
