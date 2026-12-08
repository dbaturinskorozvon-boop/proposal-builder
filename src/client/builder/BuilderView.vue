<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import logo from "../assets/brand/logo.svg";
import { createProposal, getCard } from "../api/services/proposals";
import { KpApiError } from "../api/core";
import { session } from "../api/session";
import { catalogContentShape, getCatalogDoc, type CatalogContent } from "../api/services/catalogdoc";
import {
  asStringList,
  builderState,
  catalog,
  catalogSha,
  clientTotals,
  compositionOf,
  parseCatalogView,
  setCatalog,
  totals,
} from "./state";
import type { ProposalCard } from "../api/services/proposals";
import { KpButton, KpModal, KpToastHost, notify } from "../ui";
import { formatMoney, formatNumber } from "../format";

/**
 * Конструктор КП: форма считает итоги общей lib/pricing, запись уходит на сервер с снимком
 * расчёта — сервер пересчитывает сам, и расхождение клиентских сумм с серверными видно баннером.
 * Дубль чужой сделки приходит как 409 с человеческим текстом; суперадмин может выставить вопреки.
 */
const TELEPHONY_OPTIONS: { id: string; label: string }[] = [
  { id: "md_basic", label: "Минуты (посекундно)" },
  { id: "md_basic_second", label: "Минуты (минимум)" },
  { id: "md_extended", label: "Расширенные минуты" },
  { id: "md_extended_fix", label: "Расширенные, фикс" },
  { id: "md_max_fix", label: "Максимум, фикс" },
  { id: "internod", label: "Интернод" },
];

const PERIODS = ["3", "6", "12", "daily"];

const loadError = ref("");
const busy = ref(false);
const saveError = ref("");
const conflict = ref("");
const mismatch = ref("");
const card = ref<ProposalCard | null>(null);
const cardOpen = ref(false);

const content = ref<CatalogContent | null>(null);

/** Флаги CalcInput — unknown; в шаблоне спрашиваем состояние через эти хелперы. */
const telephonySelected = (type: string): boolean => asStringList(builderState.calc.telephonyTypes).includes(type);
const featureSelected = (id: string): boolean => asStringList(builderState.calc.selectedFeatures).includes(id);
const internodShown = (): boolean => telephonySelected("internod");

onMounted(async () => {
  try {
    const doc = await getCatalogDoc();
    setCatalog(
      parseCatalogView(
        JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(doc.content), (c) => c.charCodeAt(0)))),
      ),
      doc.sha,
    );
    content.value = catalogContentShape.create(
      JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(doc.content), (c) => c.charCodeAt(0)))),
    );
  } catch (cause) {
    loadError.value = cause instanceof Error ? cause.message : "Не удалось загрузить справочник";
  }
});

const pickManager = (name: string): void => {
  const manager = content.value?.managers.find((row) => row.name === name);
  builderState.meta.managerName = name;
  builderState.meta.managerId = manager ? String(manager.id) : "";
  builderState.meta.departmentKey = manager?.directions[0] ?? "";
};

const toggleTelephony = (type: string): void => {
  const list = builderState.calc.telephonyTypes;
  const current = Array.isArray(list) ? [...list] : [];
  const index = current.indexOf(type);
  if (index === -1) current.push(type);
  else current.splice(index, 1);
  builderState.calc.telephonyTypes = current;
};

const toggleFeature = (id: string): void => {
  const list = builderState.calc.selectedFeatures;
  const current = Array.isArray(list) ? [...list] : [];
  const index = current.indexOf(id);
  if (index === -1) current.push(id);
  else current.splice(index, 1);
  builderState.calc.selectedFeatures = current;
};

const featureQuantity = (id: string): number | string =>
  (builderState.calc.featureQuantities as Record<string, number> | undefined)?.[id] ?? 1;

const setFeatureQuantity = (id: string, value: string): void => {
  const current = { ...((builderState.calc.featureQuantities as Record<string, number> | undefined) ?? {}) };
  current[id] = Number(value) || 1;
  builderState.calc.featureQuantities = current;
};

const bonuses = computed(() =>
  (content.value?.bonuses ?? []).filter(
    (bonus) =>
      !builderState.meta.departmentKey ||
      bonus.directions.length === 0 ||
      bonus.directions.includes(builderState.meta.departmentKey),
  ),
);

const offers = computed(() => content.value?.specialOffers ?? []);

const save = async (allowDuplicate = false): Promise<void> => {
  if (!catalog.value) return;
  busy.value = true;
  saveError.value = "";
  conflict.value = "";
  mismatch.value = "";
  const client = clientTotals();
  try {
    const row = await createProposal({
      id: "",
      status: builderState.meta.status,
      createdAt: new Date().toISOString(),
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
      items: [],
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

const cardComposition = computed(() => {
  const composition: unknown = card.value?.row.composition;
  const rows: unknown[] = Array.isArray(composition) ? composition : [];
  return rows.map((item) => {
    const row = (item ?? {}) as { id?: string; quantity?: number };
    return { id: row.id ?? "позиция", quantity: row.quantity ?? 1 };
  });
});
</script>

<template>
  <div class="min-h-screen bg-base-200">
    <header class="flex items-center justify-between border-b border-base-300 bg-base-100 px-8 py-4">
      <img :src="logo" alt="Скорозвон" width="164" height="54" class="h-auto w-40" />
      <div class="flex items-center gap-4 text-sm">
        <span class="text-ink/70">{{ session.user?.email }}</span>
        <a href="/admin-vue/dashboard" class="link link-primary">В админку</a>
      </div>
    </header>

    <main class="mx-auto grid max-w-6xl gap-6 p-6 lg:grid-cols-[1fr_22rem]">
      <p v-if="loadError" role="alert" class="rounded-2xl border border-error/40 bg-error/10 p-4 text-sm text-error">
        {{ loadError }}
      </p>
      <div class="space-y-4">
        <section class="rounded-2xl border border-base-300 bg-base-100 p-5">
          <h2 class="text-base font-semibold text-ink">КП и сделка</h2>
          <div class="mt-4 grid gap-3 sm:grid-cols-2">
            <label class="flex flex-col gap-1 text-sm">
              Компания
              <input
                v-model="builderState.meta.company"
                type="text"
                required
                class="input input-bordered h-10 rounded-full"
              />
            </label>
            <label class="flex flex-col gap-1 text-sm">
              Сделка (ссылка)
              <input
                v-model="builderState.meta.dealUrl"
                type="text"
                required
                placeholder="https://skorozvon.amocrm.ru/leads/detail/…"
                class="input input-bordered h-10 rounded-full"
              />
            </label>
            <label class="flex flex-col gap-1 text-sm">
              Менеджер
              <select
                :value="builderState.meta.managerName"
                class="select select-bordered h-10 rounded-full"
                @change="pickManager(($event.target as HTMLSelectElement).value)"
              >
                <option value="">Не указан</option>
                <option v-for="row in content?.managers ?? []" :key="row.id" :value="row.name">{{ row.name }}</option>
              </select>
            </label>
            <label class="flex flex-col gap-1 text-sm">
              Направление
              <select v-model="builderState.meta.departmentKey" class="select select-bordered h-10 rounded-full">
                <option value="">Не указано</option>
                <option v-for="row in content?.directions ?? []" :key="row.id" :value="row.id">{{ row.name }}</option>
              </select>
            </label>
          </div>
        </section>

        <section class="rounded-2xl border border-base-300 bg-base-100 p-5">
          <h2 class="text-base font-semibold text-ink">Тариф и операторы</h2>
          <div class="mt-4 grid gap-3 sm:grid-cols-2">
            <label class="flex flex-col gap-1 text-sm">
              Тариф лицензии
              <select v-model="builderState.calc.tariff" class="select select-bordered h-10 rounded-full">
                <option value="">Не выбран</option>
                <option value="basic">Базовый</option>
                <option value="pro">Профессиональный</option>
              </select>
            </label>
            <label class="flex flex-col gap-1 text-sm">
              Период
              <select v-model="builderState.calc.period" class="select select-bordered h-10 rounded-full">
                <option value="">Не выбран</option>
                <option v-for="period in PERIODS" :key="period" :value="period">
                  {{ period === "daily" ? "Ежедневно" : `${period} мес.` }}
                </option>
              </select>
            </label>
            <label class="flex flex-col gap-1 text-sm">
              Операторов
              <input
                :value="String(builderState.calc.operatorsCount ?? '')"
                type="number"
                min="1"
                class="input input-bordered h-10 rounded-full"
                @input="builderState.calc.operatorsCount = ($event.target as HTMLInputElement).value"
              />
            </label>
            <label class="flex flex-col gap-1 text-sm">
              Минут в месяц
              <input
                :value="String(builderState.calc.minutesCount ?? '')"
                type="number"
                min="0"
                class="input input-bordered h-10 rounded-full"
                @input="builderState.calc.minutesCount = ($event.target as HTMLInputElement).value"
              />
            </label>
          </div>
        </section>

        <section class="rounded-2xl border border-base-300 bg-base-100 p-5">
          <h2 class="text-base font-semibold text-ink">Входящие линии</h2>
          <div class="mt-4 grid gap-3 sm:grid-cols-2">
            <label class="flex flex-col gap-1 text-sm">
              Входящих номеров
              <input
                :value="String(builderState.calc.incomingNumbers ?? '')"
                type="number"
                min="0"
                class="input input-bordered h-10 rounded-full"
                @input="builderState.calc.incomingNumbers = ($event.target as HTMLInputElement).value"
              />
            </label>
            <label class="flex flex-col gap-1 text-sm">
              Тип входящей АТС
              <select v-model="builderState.calc.incomingAtcType" class="select select-bordered h-10 rounded-full">
                <option value="">Обычная</option>
                <option value="incoming_atc">Входящая АТС (+1500 ₽/мес.)</option>
              </select>
            </label>
          </div>
        </section>

        <section class="rounded-2xl border border-base-300 bg-base-100 p-5">
          <h2 class="text-base font-semibold text-ink">Телефония</h2>
          <div class="mt-4 flex flex-wrap gap-3">
            <label v-for="option in TELEPHONY_OPTIONS" :key="option.id" class="flex items-center gap-2 text-sm">
              <input type="checkbox" :checked="telephonySelected(option.id)" @change="toggleTelephony(option.id)" />
              {{ option.label }}
            </label>
          </div>
          <div v-if="internodShown()" class="mt-4 grid gap-3 sm:grid-cols-2">
            <label class="flex flex-col gap-1 text-sm">
              Тариф интернод, ₽/мин
              <input
                :value="String(builderState.calc.internodRate ?? '')"
                type="number"
                step="0.01"
                class="input input-bordered h-10 rounded-full"
                @input="builderState.calc.internodRate = ($event.target as HTMLInputElement).value"
              />
            </label>
            <label class="flex flex-col gap-1 text-sm">
              Тарификация
              <select v-model="builderState.calc.internodBilling" class="select select-bordered h-10 rounded-full">
                <option value="per_minute">Посекундно с наценкой</option>
                <option value="per_second">Посекундно</option>
              </select>
            </label>
            <label class="flex flex-col gap-1 text-sm">
              МAV-попыток
              <input
                :value="String(builderState.calc.internodMavAttempts ?? '')"
                type="number"
                min="0"
                class="input input-bordered h-10 rounded-full"
                @input="builderState.calc.internodMavAttempts = ($event.target as HTMLInputElement).value"
              />
            </label>
            <label class="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                :checked="Boolean(builderState.calc.internodCarousel)"
                @change="builderState.calc.internodCarousel = !builderState.calc.internodCarousel"
              />
              Карусель номеров (+3000 ₽/мес.)
            </label>
          </div>
        </section>

        <section class="rounded-2xl border border-base-300 bg-base-100 p-5">
          <h2 class="text-base font-semibold text-ink">Дополнительные услуги</h2>
          <div class="mt-4 space-y-2">
            <div v-for="feature in catalog?.features ?? []" :key="feature.id" class="flex items-center gap-3 text-sm">
              <input type="checkbox" :checked="featureSelected(feature.id)" @change="toggleFeature(feature.id)" />
              <span class="flex-1">{{ feature.id }}</span>
              <input
                v-if="featureSelected(feature.id)"
                :value="String(featureQuantity(feature.id))"
                type="number"
                min="1"
                class="input input-bordered h-9 w-24 rounded-full"
                @input="setFeatureQuantity(feature.id, ($event.target as HTMLInputElement).value)"
              />
            </div>
          </div>
        </section>

        <section class="rounded-2xl border border-base-300 bg-base-100 p-5">
          <h2 class="text-base font-semibold text-ink">Спецпредложения</h2>
          <select
            v-model="builderState.calc.selectedSpecialOffer"
            class="mt-4 select select-bordered h-10 w-full rounded-full"
          >
            <option value="">Без спецпредложения</option>
            <option v-for="offer in offers" :key="offer.id" :value="offer.id">{{ offer.title }}</option>
          </select>
        </section>
      </div>

      <aside class="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div class="rounded-2xl border border-base-300 bg-base-100 p-5">
          <h2 class="text-base font-semibold text-ink">Итоги</h2>
          <dl v-if="totals" class="mt-3 space-y-2 text-sm">
            <div class="flex justify-between">
              <dt class="text-ink/70">Продукт</dt>
              <dd class="tabular-nums">{{ formatMoney(totals.productTotal) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-ink/70">Доп. услуги</dt>
              <dd class="tabular-nums">{{ formatMoney(totals.extrasTotal) }}</dd>
            </div>
            <div class="flex justify-between border-t border-base-300 pt-2 text-base font-semibold">
              <dt>Итого</dt>
              <dd class="tabular-nums text-brand">{{ formatMoney(totals.total) }}</dd>
            </div>
            <div class="flex justify-between text-xs text-ink/60">
              <dt>В месяц</dt>
              <dd class="tabular-nums">{{ formatMoney(totals.monthlyTotal) }}</dd>
            </div>
            <div class="flex justify-between text-xs text-ink/60">
              <dt>За период</dt>
              <dd class="tabular-nums">{{ formatMoney(totals.periodTotal) }}</dd>
            </div>
            <div class="flex justify-between text-xs text-ink/60">
              <dt>Минут в месяц</dt>
              <dd class="tabular-nums">{{ formatNumber(totals.minutesMonthly) }}</dd>
            </div>
          </dl>
          <p v-else class="mt-3 text-sm text-ink/60">Справочник ещё грузится…</p>
          <p
            v-if="mismatch"
            role="alert"
            class="mt-3 rounded-2xl border border-warning/40 bg-warning/10 p-3 text-xs text-ink"
          >
            {{ mismatch }}
          </p>
          <p v-if="saveError" role="alert" class="mt-3 text-sm text-error">{{ saveError }}</p>
          <div
            v-if="conflict"
            role="alert"
            class="mt-3 space-y-2 rounded-2xl border border-error/40 bg-error/10 p-3 text-xs text-ink"
          >
            <p>{{ conflict }}</p>
            <KpButton v-if="session.user?.role === 'superadmin'" variant="danger" size="small" @click="save(true)">
              Выставить вопреки
            </KpButton>
          </div>
          <KpButton class="mt-4 w-full" :disabled="busy || !catalog" @click="save(false)">Записать КП</KpButton>
        </div>

        <div class="rounded-2xl border border-base-300 bg-brand-soft p-5">
          <h2 class="text-base font-semibold text-ink">Бонусы направления</h2>
          <ul class="mt-3 space-y-2 text-sm">
            <li v-for="bonus in bonuses" :key="bonus.id">
              <span class="mr-1">{{ bonus.icon ?? "" }}</span>{{ bonus.title }}
            </li>
            <li v-if="bonuses.length === 0" class="text-ink/60">Для направления бонусов нет</li>
          </ul>
        </div>
      </aside>
    </main>

    <KpModal :open="cardOpen" title="КП записано" @close="cardOpen = false">
      <div v-if="card" class="space-y-3 text-sm">
        <p class="text-lg font-semibold text-ink">{{ card.row.company }}</p>
        <dl class="space-y-1">
          <div class="flex justify-between">
            <dt class="text-ink/70">Итого</dt>
            <dd class="tabular-nums">{{ formatMoney(card.row.total) }}</dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-ink/70">Версия прайса</dt>
            <dd class="font-mono text-xs">{{ card.row.priceVersion }}</dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-ink/70">Сделка</dt>
            <dd>
              <a
                v-if="card.row.dealUrl"
                :href="card.row.dealUrl"
                target="_blank"
                rel="noreferrer"
                class="link link-primary"
                >открыть</a
              ><span v-else>—</span>
            </dd>
          </div>
        </dl>
        <ul v-if="cardComposition.length" class="space-y-1 border-t border-base-300 pt-2">
          <li v-for="(item, index) in cardComposition" :key="index" class="flex justify-between">
            <span>{{ item.id }}</span>
            <span class="tabular-nums text-ink/70">×{{ item.quantity }}</span>
          </li>
        </ul>
      </div>
    </KpModal>
    <KpToastHost />
  </div>
</template>
