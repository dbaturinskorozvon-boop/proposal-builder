<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { getStats } from "../api/services/stats";
import type { StatsResponse } from "@shared/contracts/proposals.shape";
import { KpMetricCard, KpSparkline, KpTable } from "../ui";
import { formatMoney, formatNumber, formatPercent } from "../format";

/**
 * Обзор: плитки кликабельны — ведут в отчёт с тем же окном; спарклайн — выдачи КП по дням.
 * Окно берём из сервера (window), чтобы плитка и спарклайн всегда показывали один период.
 */
const router = useRouter();
const stats = ref<StatsResponse | null>(null);
const error = ref("");
const loading = ref(true);

const load = async (): Promise<void> => {
  loading.value = true;
  error.value = "";
  try {
    stats.value = await getStats();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "Не удалось загрузить обзор";
  } finally {
    loading.value = false;
  }
};

onMounted(load);

const windowQuery = computed(() => {
  const params = new URLSearchParams();
  const window = stats.value?.window;
  if (window?.from) params.set("from", window.from);
  if (window?.to) params.set("to", window.to);
  const query = params.toString();
  return query ? `?${query}` : "";
});

const openReport = (): void => {
  void router.push(`/admin/report${windowQuery.value}`);
};

const points = computed(() => stats.value?.daily.map((row) => row.count) ?? []);
</script>

<template>
  <section class="space-y-6">
    <p v-if="error" role="alert" class="border border-error/40 bg-error/10 p-4 text-sm text-error">
      {{ error }}
    </p>
    <template v-else-if="loading">
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div v-for="n in 4" :key="n" class="border border-base-300 bg-base-100 p-5">
          <span class="kp-skeleton block h-4 w-24"></span>
          <span class="kp-skeleton mt-3 block h-8 w-32"></span>
          <span class="kp-skeleton mt-2 block h-3 w-20"></span>
        </div>
      </div>
      <div class="border border-base-300 bg-base-100 p-5">
        <span class="kp-skeleton block h-6 w-56"></span>
        <span class="kp-skeleton mt-4 block h-24 w-full"></span>
      </div>
    </template>
    <template v-else-if="stats">
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button type="button" class="cursor-pointer text-left" @click="openReport">
          <KpMetricCard
            label="Генераций КП"
            :value="formatNumber(stats.totals.generations)"
            :hint="`выдано сделок: ${formatNumber(stats.totals.dealsIssued)}`"
          />
        </button>
        <button type="button" class="cursor-pointer text-left" @click="openReport">
          <KpMetricCard
            label="Сумма КП"
            :value="formatMoney(stats.totals.sumTotal)"
            :hint="`продукт ${formatMoney(stats.totals.sumProduct)}`"
            own
          />
        </button>
        <button type="button" class="cursor-pointer text-left" @click="openReport">
          <KpMetricCard
            label="Средний чек"
            :value="formatMoney(stats.totals.avgCheck)"
            :hint="`доп. услуги ${formatMoney(stats.totals.sumExtras)}`"
          />
        </button>
        <button type="button" class="cursor-pointer text-left" @click="openReport">
          <KpMetricCard
            label="Конверсия в оплату"
            :value="formatPercent(stats.totals.conversionPercent)"
            :hint="`оплаченных сделок: ${formatNumber(stats.totals.paidDeals)}`"
          />
        </button>
      </div>

      <div class="border border-base-300 bg-base-100 p-5">
        <div class="flex items-baseline justify-between">
          <h2 class="text-base font-semibold text-ink">Генерации КП по дням</h2>
          <span class="text-xs text-ink/75">
            {{ stats.window.from ?? "начало" }} — {{ stats.window.to ?? "сегодня" }}
          </span>
        </div>
        <div class="mt-4">
          <KpSparkline :points="points" caption="Генерации КП по дням выбранного окна" />
        </div>
      </div>

      <KpTable>
        <thead>
          <tr>
            <th>Менеджер</th>
            <th class="num">Генерации</th>
            <th class="num">Сделки</th>
            <th class="num">Сумма КП</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in stats.byManager" :key="row.key">
            <td>{{ row.key }}</td>
            <td class="num">{{ formatNumber(row.generations) }}</td>
            <td class="num">{{ formatNumber(row.deals) }}</td>
            <td class="num">{{ formatMoney(row.sumTotal) }}</td>
          </tr>
          <tr v-if="stats.byManager.length === 0">
            <td colspan="4" class="text-ink/75">В окне нет выданных КП</td>
          </tr>
        </tbody>
      </KpTable>
    </template>
    <p v-else-if="loading" class="text-sm text-ink/75">Загружаем обзор…</p>
  </section>
</template>
