<script setup lang="ts">
import { onMounted, ref } from "vue";
import { getCatalogDoc, listCatalogHistory, restoreCatalog } from "../api/services/catalogdoc";
import type { CatalogHistory } from "@shared/contracts/catalog.shape";
import { KpIconButton, KpTable, confirmDialog, notify } from "../ui";
import { formatDateTime } from "../format";

/**
 * Настройки справочника: текущая версия и история с возвратом. Возврат — через подтверждение,
 * сервер сам пишет replacedAt/replacedBy, клиент после успеха перечитывает историю и документ.
 */
const history = ref<CatalogHistory>([]);
const currentSha = ref("");
const loading = ref(true);
const error = ref("");

const load = async (): Promise<void> => {
  loading.value = true;
  error.value = "";
  try {
    const [doc, rows] = await Promise.all([getCatalogDoc(), listCatalogHistory()]);
    currentSha.value = doc.sha;
    history.value = rows;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "Не удалось загрузить историю";
  } finally {
    loading.value = false;
  }
};

onMounted(load);

const restore = async (sha: string): Promise<void> => {
  const ok = await confirmDialog(
    "Вернуть версию",
    "Справочник будет перезаписан выбранный версию. Текущее состояние уйдёт в историю.",
    "Вернуть",
  );
  if (!ok) return;
  try {
    await restoreCatalog(sha);
    notify("Версия восстановлена", true);
    await load();
  } catch (cause) {
    notify(cause instanceof Error ? cause.message : "Не удалось вернуть версию", false);
  }
};

const short = (sha: string): string => sha.slice(0, 10);
</script>

<template>
  <section class="space-y-4">
    <p v-if="error" role="alert" class="rounded-2xl border border-error/40 bg-error/10 p-4 text-sm text-error">
      {{ error }}
    </p>
    <p v-else-if="loading" class="text-sm text-ink/75">Загружаем историю…</p>
    <template v-else>
      <p class="text-sm text-ink/70">
        Текущая версия справочника: <span class="font-mono">{{ short(currentSha) }}</span>
      </p>
      <KpTable :loading="loading">
        <thead>
          <tr>
            <th>Версия</th>
            <th>Когда</th>
            <th>Кем</th>
            <th>Размер</th>
            <th>Возврат</th>
            <th><span class="sr-only">Управление</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in history" :key="row.sha">
            <td class="font-mono text-xs">{{ short(row.sha) }}</td>
            <td class="whitespace-nowrap">{{ formatDateTime(row.updatedAt) }}</td>
            <td>{{ row.updatedBy }}</td>
            <td class="num">{{ row.size }} Б</td>
            <td class="text-sm text-ink/75">
              {{ row.replacedAt ? `возвращена ${formatDateTime(row.replacedAt)}` : "—" }}
            </td>
            <td class="text-right">
              <KpIconButton
                v-if="row.sha !== currentSha"
                label="Вернуть эту версию"
                icon="fa-rotate-left"
                @click="restore(row.sha)"
              />
            </td>
          </tr>
        </tbody>
      </KpTable>
    </template>
  </section>
</template>
