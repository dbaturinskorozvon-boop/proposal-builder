<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { listAudit } from "../api/services/audit";
import type { AuditRow } from "@shared/contracts/audit.shape";
import { journalActionOptions, journalLabel } from "@shared/audit-labels";
import { KpButton, KpPagination, KpTable } from "../ui";
import { formatDateTime } from "../format";

/**
 * Журнал: фильтры (действие, автор, окно) и пагинация серверные; длинный payload разворачивается
 * по кнопке в строке, чтобы таблица не распухала.
 */
const PAGE = 50;

const filters = reactive({ action: "all", actor: "", from: "", to: "" });
const rows = ref<AuditRow[]>([]);
const total = ref(0);
const loading = ref(true);
const error = ref("");
const expanded = ref<Set<number>>(new Set());

const actionOptions = computed(() => journalActionOptions(rows.value.map((row) => row.action)));

const load = async (): Promise<void> => {
  loading.value = true;
  error.value = "";
  try {
    const page = await listAudit({
      action: filters.action === "all" ? undefined : filters.action,
      actor: filters.actor || undefined,
      from: filters.from || undefined,
      to: filters.to || undefined,
      limit: PAGE,
      offset: rows.value.length,
    });
    rows.value = rows.value.length === 0 ? page.rows : [...rows.value, ...page.rows];
    total.value = page.total;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "Не удалось загрузить журнал";
  } finally {
    loading.value = false;
  }
};

const reload = async (): Promise<void> => {
  rows.value = [];
  expanded.value = new Set();
  await load();
};

onMounted(load);

const more = (): void => {
  void load();
};

const isExpanded = (id: number): boolean => expanded.value.has(id);

const toggle = (id: number): void => {
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expanded.value = next;
};

const payloadShort = (payload: string | null): string => (payload ?? "").slice(0, 160);
</script>

<template>
  <section class="space-y-4">
    <form
      class="flex flex-wrap items-end gap-3 rounded-2xl border border-base-300 bg-base-100 p-4"
      @submit.prevent="reload"
    >
      <label class="flex flex-col gap-1 text-sm">
        Действие
        <select v-model="filters.action" class="select select-bordered h-10 rounded-full">
          <option v-for="option in actionOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-sm">
        Автор
        <input v-model="filters.actor" type="text" placeholder="почта" class="input input-bordered h-10 rounded-full" />
      </label>
      <label class="flex flex-col gap-1 text-sm">
        С даты
        <input v-model="filters.from" type="date" class="input input-bordered h-10 rounded-full" />
      </label>
      <label class="flex flex-col gap-1 text-sm">
        По дату
        <input v-model="filters.to" type="date" class="input input-bordered h-10 rounded-full" />
      </label>
      <KpButton type="submit" :disabled="loading">Применить</KpButton>
    </form>

    <p v-if="error" role="alert" class="rounded-2xl border border-error/40 bg-error/10 p-4 text-sm text-error">
      {{ error }}
    </p>

    <KpTable>
      <thead>
        <tr>
          <th>Дата</th>
          <th>Автор</th>
          <th>Действие</th>
          <th>Детали</th>
          <th>IP</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <td class="whitespace-nowrap">{{ formatDateTime(row.createdAt) }}</td>
          <td>{{ row.actorEmail }}</td>
          <td>{{ journalLabel(row.action) }}</td>
          <td class="max-w-md">
            <template v-if="row.payload">
              <span v-if="isExpanded(row.id)" class="break-all font-mono text-xs">{{ row.payload }}</span>
              <template v-else>
                <span class="break-all font-mono text-xs">{{ payloadShort(row.payload) }}</span>
                <button
                  v-if="row.payload.length > 160"
                  type="button"
                  class="ml-2 link link-primary text-xs"
                  @click="toggle(row.id)"
                >
                  развернуть
                </button>
              </template>
            </template>
            <span v-else class="text-ink/75">—</span>
          </td>
          <td class="whitespace-nowrap text-ink/75">{{ row.ip ?? "—" }}</td>
        </tr>
        <tr v-if="rows.length === 0 && !loading">
          <td colspan="5" class="text-ink/75">В выбранных фильтрах нет записей</td>
        </tr>
      </tbody>
    </KpTable>

    <KpPagination :shown="rows.length" :total="total" :loading="loading" @more="more" />
  </section>
</template>
