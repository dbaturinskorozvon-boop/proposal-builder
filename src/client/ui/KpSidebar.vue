<script setup lang="ts">
import KpLogo from "./KpLogo.vue";
/**
 * Сайдбар с группами разделов: тёмная подложка бренда, белый логотип из ассетов проекта,
 * активный пункт — залитый brand. Группы приходят из модели разделов, наружу компонент ничего не отдаёт.
 */
export type NavItem = { id: string; label: string; href: string };
export type NavGroup = { title: string; items: NavItem[] };

const props = defineProps<{ groups: NavGroup[]; current: string }>();

/** Иконки разделов из FontAwesome: у каждого пункта свой глиф, активный — brand-цветом. */
const SECTION_ICONS: Record<string, string> = {
  builder: "fa-wand-magic-sparkles",
  dashboard: "fa-chart-line",
  report: "fa-file-invoice-dollar",
  managers: "fa-user-tie",
  offers: "fa-tags",
  "special-offers": "fa-tags",
  bonuses: "fa-gift",
  directions: "fa-compass",
  journal: "fa-clock-rotate-left",
  users: "fa-users-gear",
  settings: "fa-sliders",
};
</script>

<template>
  <aside class="sticky top-0 flex h-screen w-64 shrink-0 flex-col overflow-y-auto bg-ink py-6 text-base-100">
    <a href="/admin-vue/" class="px-6">
      <KpLogo on-dark />
    </a>
    <nav aria-label="Разделы" class="mt-6 flex flex-col">
      <div v-for="group in props.groups" :key="group.title" class="mt-4 flex flex-col border-t border-base-100/10 pt-4">
        <p class="px-6 pb-2 text-xs uppercase tracking-wide text-base-100/60">{{ group.title }}</p>
        <a
          v-for="item in group.items"
          :key="item.id"
          :href="item.href"
          class="mx-3 flex items-center gap-3 px-4 py-2 text-sm"
          :class="item.id === props.current ? 'bg-brand text-base-100 shadow-sm' : 'hover:bg-white/10'"
          :aria-current="item.id === props.current ? 'page' : undefined"
        >
          <i class="fa-solid w-4 text-center" :class="SECTION_ICONS[item.id] ?? 'fa-circle'" aria-hidden="true"></i>
          {{ item.label }}
        </a>
      </div>
    </nav>
  </aside>
</template>
