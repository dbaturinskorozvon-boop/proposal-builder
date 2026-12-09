<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { createProposal, getCard, type ProposalCard } from "../api/services/proposals";
import { KpApiError } from "../api/core";
import { catalogContentShape, getCatalogDoc } from "../api/services/catalogdoc";
import {
  builderState,
  catalog,
  catalogSha,
  clientTotals,
  compositionOf,
  content,
  parseCatalogView,
  setCatalog,
} from "./state";
import { KpButton, KpModal, KpToastHost, notify } from "../ui";
import { formatMoney, formatNumber } from "../format";
import DocumentPreview from "./DocumentPreview.vue";
import SectionAutoInformer from "./sections/SectionAutoInformer.vue";
import SectionBonuses from "./sections/SectionBonuses.vue";
import SectionClientProblem from "./sections/SectionClientProblem.vue";
import SectionDiscovery from "./sections/SectionDiscovery.vue";
import SectionLaunch from "./sections/SectionLaunch.vue";
import SectionManagerClient from "./sections/SectionManagerClient.vue";
import SectionRobots from "./sections/SectionRobots.vue";
import SectionService from "./sections/SectionService.vue";
import SectionSpecialOffer from "./sections/SectionSpecialOffer.vue";
import SectionTariffs from "./sections/SectionTariffs.vue";
import SectionTelephony from "./sections/SectionTelephony.vue";

/**
 * Конструктор КП в концепции исходной страницы: слева нумерованные разделы формы, справа —
 * живое превью документа КП с разбивкой итогов. Итоги считает общая lib/pricing (recalcTotals),
 * запись уходит на сервер с снимком расчёта; сервер пересчитывает сам и хранит клиентские суммы.
 * Разделы формы — блочные компоненты в sections/, превью — DocumentPreview и PreviewCalculations,
 * общее состояние и хелперы — ./state.
 */
const loadError = ref("");
const busy = ref(false);
const saveError = ref("");
const conflict = ref("");
const mismatch = ref("");
const card = ref<ProposalCard | null>(null);
const cardOpen = ref(false);

onMounted(async () => {
  try {
    const doc = await getCatalogDoc();
    const decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(doc.content), (c) => c.charCodeAt(0))));
    setCatalog(parseCatalogView(decoded), doc.sha);
    content.value = catalogContentShape.create(decoded);
  } catch (cause) {
    loadError.value = cause instanceof Error ? cause.message : "Не удалось загрузить справочник";
  }
});

/** Табы продукта: КОР-2 / Дискавери / Сервисные, как сегменты в исходной шапке. */
const PRODUCT_TABS: { id: string; label: string }[] = [
  { id: "skorozvon", label: "КОР-2" },
  { id: "discovery", label: "Дискавери" },
  { id: "service", label: "Сервисные" },
];

const save = async (allowDuplicate = false): Promise<void> => {
  if (!catalog.value) return;
  busy.value = true;
  saveError.value = "";
  conflict.value = "";
  mismatch.value = "";
  const client = clientTotals();
  const bonusRows = builderState.meta.bonuses.map((id) => ({
    category: "bonus",
    id,
    name: content.value?.bonuses.find((bonus) => bonus.id === id)?.title ?? id,
  }));
  const launchRows = [
    builderState.meta.registrationStatus
      ? { category: "launch", id: "registration", name: `Регистрация: ${builderState.meta.registrationStatus}` }
      : null,
    builderState.meta.partnersNeeded
      ? { category: "launch", id: "partners", name: `Партнёры парсинга: ${builderState.meta.partnersNeeded}` }
      : null,
  ].filter((row): row is { category: string; id: string; name: string } => row !== null);
  try {
    const row = await createProposal({
      id: "",
      status: builderState.meta.status,
      createdAt: builderState.meta.createdAt,
      managerId: builderState.meta.managerId || null,
      managerName: builderState.meta.managerName,
      departmentKey: builderState.meta.departmentKey || null,
      managerDepartments: [],
      company: builderState.meta.company,
      proposalType: builderState.meta.proposalType,
      dealUrl: builderState.meta.dealUrl,
      allowDuplicate,
      productTotal: client.productTotal,
      extrasTotal: client.extrasTotal,
      total: client.total,
      addonsCount: compositionOf().length,
      discountAmount: 0,
      priceVersion: catalogSha.value,
      composition: compositionOf(),
      items: [...bonusRows, ...launchRows],
      calc: builderState.calc,
      source: "builder",
    });
    if (row.totalsMismatch) {
      mismatch.value = `Сервер пересчитал иначе: клиентские ${formatMoney(client.total)}, серверные ${formatMoney(row.total)}. В реестр записаны серверные суммы.`;
    }
    card.value = await getCard(row.id);
    cardOpen.value = true;
    notify("КП записано в реестр", true);
  } catch (cause) {
    if (cause instanceof KpApiError && cause.status === 409) conflict.value = cause.message;
    else saveError.value = cause instanceof Error ? cause.message : "Не удалось записать КП";
  } finally {
    busy.value = false;
  }
};

const cardRows = computed(() => {
  const composition: unknown = card.value?.row.composition;
  const items: unknown = card.value?.items;
  const rows: unknown[] = [...(Array.isArray(composition) ? composition : []), ...(Array.isArray(items) ? items : [])];
  return rows.map((item) => {
    const row = (item ?? {}) as { id?: string; name?: string; quantity?: number };
    return { id: row.name ?? row.id ?? "позиция", quantity: row.quantity ?? 1 };
  });
});

/** Печать КП в PDF: диалог печати браузера, стили @media print оставляют только документ. */
const printKp = (): void => {
  window.print();
};
</script>

<template>
  <div class="flex min-h-screen bg-base-200/60">
    <!-- Сайдбар: все контрольные элементы конструктора, как в исходном концепте -->
    <aside
      class="print-hide sticky top-0 flex h-screen w-[380px] shrink-0 flex-col border-r border-base-300 bg-base-100"
    >
      <div class="flex-1 overflow-y-auto px-5 py-5">
        <p class="text-xs uppercase tracking-[0.18em] text-ink-mute">Скорозвон</p>
        <h1 class="mt-2 text-xl font-black tracking-tight text-ink">Конструктор КП</h1>
        <p class="mt-1 text-sm text-ink-mute">
          Собери персональное коммерческое предложение для клиента всего за несколько кликов и перевыполняй план продаж
        </p>
        <div class="mt-5 border-t border-base-300"></div>
        <p v-if="loadError" role="alert" class="mt-4 border border-error/40 bg-error/10 p-3 text-sm text-error">
          {{ loadError }}
        </p>
        <div class="mt-5 flex gap-1 bg-base-200 p-1">
          <button
            v-for="tab in PRODUCT_TABS"
            :key="tab.id"
            type="button"
            class="flex-1 cursor-pointer px-4 py-1.5 text-sm font-semibold transition"
            :class="
              builderState.meta.proposalType === tab.id
                ? 'bg-base-100 text-ink shadow-sm'
                : 'text-ink/75 hover:text-ink'
            "
            @click="builderState.meta.proposalType = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>
        <div class="kp-form mt-5 pb-10">
          <SectionManagerClient />
          <SectionClientProblem />
          <SectionSpecialOffer />
          <SectionTariffs />
          <SectionTelephony />
          <SectionAutoInformer />
          <SectionRobots />
          <SectionDiscovery />
          <SectionService />
          <SectionBonuses />
          <SectionLaunch />
        </div>
      </div>
      <!-- Подвал сайдбара, как в исходном концепте: главная команда записи и экспорт, вход в админку -->
      <div class="border-t border-base-300 space-y-2 px-5 py-4">
        <KpButton class="w-full" :disabled="busy || !catalog" @click="save(false)">
          <i class="fa-solid fa-floppy-disk mr-2" aria-hidden="true"></i>Записать КП
        </KpButton>
        <KpButton class="w-full" variant="secondary" @click="printKp">
          <i class="fa-solid fa-file-pdf mr-2" aria-hidden="true"></i>Скачать PDF
        </KpButton>
        <a href="/admin-vue/dashboard" class="link link-neutral block text-center text-sm">В админку</a>
      </div>
    </aside>
    <!-- Превью: только чтение, контрольные элементы живут в сайдбаре слева -->
    <DocumentPreview
      :mismatch="mismatch"
      :save-error="saveError"
      :conflict="conflict"
      @print="printKp"
      @force-save="save(true)"
    />
    <KpModal :open="cardOpen" title="КП записано" @close="cardOpen = false">
      <div v-if="card" class="space-y-3 text-sm">
        <p class="text-lg font-semibold text-ink">{{ card.row.company }}</p>
        <dl class="space-y-1">
          <div class="flex justify-between">
            <dt class="text-ink-mute">Итого</dt>
            <dd class="tabular-nums">{{ formatMoney(card.row.total) }}</dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-ink-mute">Версия прайса</dt>
            <dd class="font-mono text-xs">{{ card.row.priceVersion }}</dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-ink-mute">Сделка</dt>
            <dd>
              <a
                v-if="card.row.dealUrl"
                :href="card.row.dealUrl"
                target="_blank"
                rel="noreferrer"
                class="link link-neutral"
                >открыть</a
              ><span v-else>—</span>
            </dd>
          </div>
        </dl>
        <ul v-if="cardRows.length" class="space-y-1 border-t border-base-300 pt-2">
          <li v-for="(item, index) in cardRows" :key="index" class="flex justify-between">
            <span>{{ item.id }}</span>
            <span class="tabular-nums text-ink/70">×{{ formatNumber(item.quantity) }}</span>
          </li>
        </ul>
      </div>
    </KpModal>
    <KpToastHost />
  </div>
</template>
