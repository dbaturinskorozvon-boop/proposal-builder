<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useRoute } from "vue-router";
import { exportCsvHref, listProposals } from "../api/services/proposals";
import { decodeCatalog, getCatalogDoc } from "../api/services/catalogdoc";
import type { ProposalRow } from "@shared/contracts/proposals.shape";
import { KpBadge, KpButton, KpDateField, KpPagination, KpTable } from "../ui";
import { formatDate, formatMoney, formatNumber } from "../format";

/**
 * Отчёт реестра: фильтры и пагинация серверные, CSV скачивается ссылкой с той же сессией.
 * Окно и менеджер могут приехать из query-строк (плитки обзора) — подставляем в форму.
 */
const route = useRoute();
const PAGE = 50;

const filters = reactive({
  from: typeof route.query.from === "string" ? route.query.from : "",
  to: typeof route.query.to === "string" ? route.query.to : "",
  manager: typeof route.query.manager === "string" ? route.query.manager : "",
});

const rows = ref<ProposalRow[]>([]);
const total = ref(0);
const loading = ref(true);
const error = ref("");
const managers = ref<{ id: number; name: string }[]>([]);
const directions = ref<Record<string, string>>({});

const load = async (): Promise<void> => {
  loading.value = true;
  error.value = "";
  try {
    const page = await listProposals({ ...filters, limit: PAGE, offset: rows.value.length });
    rows.value = rows.value.length === 0 ? page.rows : [...rows.value, ...page.rows];
    total.value = page.total;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "Не удалось загрузить реестр";
  } finally {
    loading.value = false;
  }
};

const reload = async (): Promise<void> => {
  rows.value = [];
  await load();
};

onMounted(async () => {
  await load();
  try {
    const content = decodeCatalog(await getCatalogDoc());
    managers.value = content.managers.map((row) => ({ id: row.id, name: row.name }));
    directions.value = Object.fromEntries(content.directions.map((row) => [row.id, row.name]));
  } catch {
    managers.value = [];
    directions.value = {};
  }
});

const more = (): void => {
  void load();
};

const directionName = (key: string | null): string => (key ? (directions.value[key] ?? key) : "—");

const statusTone = (status: string): "success" | "warning" | "neutral" => {
  if (status === "issued") return "success";
  if (status === "draft") return "warning";
  return "neutral";
};

/** системные значения статуса живёт в БД; человек читает только подписи на русском */
const STATUS_LABELS: Record<string, string> = { issued: "Выдано", draft: "Черновик" };
const statusLabel = (status: string): string => STATUS_LABELS[status] ?? status;

const csvHref = computed(() => exportCsvHref(filters));
</script>

<template>
  <section class="space-y-4">
    <form
      class="flex flex-wrap items-end gap-3 rounded-2xl border border-base-300 bg-base-100 p-4"
      @submit.prevent="reload"
    >
      <div class="w-44">
        <KpDateField v-model="filters.from" label="С даты" />
      </div>
      <div class="w-44">
        <KpDateField v-model="filters.to" label="По дату" />
      </div>
      <label class="flex w-44 flex-col gap-1 text-sm">
        Менеджер
        <select v-model="filters.manager" class="select select-bordered h-10 w-full">
          <option value="">Все</option>
          <option v-for="row in managers" :key="row.id" :value="row.name">{{ row.name }}</option>
        </select>
      </label>
      <KpButton type="submit" :disabled="loading">Применить</KpButton>
      <a :href="csvHref" class="btn btn-outline [--btn-color:var(--color-ink)] text-sm"
        ><i class="fa-solid fa-file-arrow-down mr-2" aria-hidden="true"></i>Скачать CSV</a
      >
    </form>

    <p v-if="error" role="alert" class="rounded-2xl border border-error/40 bg-error/10 p-4 text-sm text-error">
      {{ error }}
    </p>

    <KpTable :loading="loading">
      <thead>
        <tr>
          <th>Дата</th>
          <th>Менеджер</th>
          <th v-if="filters.manager === ''">Компания</th>
          <th>Направление</th>
          <th>Статус</th>
          <th class="num">КП</th>
          <th class="num">Продукт</th>
          <th class="num">Доп. услуги</th>
          <th class="num">Итого</th>
          <th>Сделка</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <td>{{ row.dayLocal ? formatDate(row.dayLocal) : formatDate(row.createdAt) }}</td>
          <td>{{ row.managerName }}</td>
          <td v-if="filters.manager === ''">{{ row.company ?? "—" }}</td>
          <td>{{ directionName(row.departmentKey) }}</td>
          <td>
            <KpBadge :text="statusLabel(row.status)" :tone="statusTone(row.status)" />
            <span
              v-if="row.totalsMismatch"
              class="ml-2 inline-flex items-center gap-1 text-error"
              title="Клиентские суммы расходятся с серверным пересчётом"
            >
              <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>сверка
            </span>
          </td>
          <td class="num">v{{ formatNumber(row.version) }}{{ row.isLatest ? "" : " (не актуально)" }}</td>
          <td class="num">{{ formatMoney(row.productTotal) }}</td>
          <td class="num">{{ formatMoney(row.extrasTotal) }}</td>
          <td class="num">{{ formatMoney(row.total) }}</td>
          <td>
            <a v-if="row.dealUrl" :href="row.dealUrl" target="_blank" rel="noreferrer" class="link link-neutral">
              сделка
            </a>
            <span v-else>—</span>
          </td>
        </tr>
        <tr v-if="rows.length === 0 && !loading">
          <td colspan="10" class="text-ink/75">В выбрнном окне нет записей</td>
        </tr>
      </tbody>
    </KpTable>

    <KpPagination :shown="rows.length" :total="total" :loading="loading" @more="more" />
  </section>
</template>
