<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { navGroups, sectionById, type Role } from "@shared/nav";
import { KpButton, KpConfirmHost, KpSidebar, KpToastHost, notify } from "../ui";
import { logout } from "../api/services/auth";
import { clearSession, session } from "../api/session";

/**
 * Каркас админки: сайдбар по роли, шапка с учёткой и выходом, раздел — router-view.
 * Отказ роли (query denied) показывается тостом: гард уводит на обзор, но причина видна.
 */
const route = useRoute();
const router = useRouter();

const groups = computed(() =>
  session.user
    ? [
        // возврат из админки в конструктор: главная команда менеджера живёт там
        {
          title: "Коммерческое предложение",
          items: [{ id: "builder", label: "Конструктор КП", href: "/admin-vue/builder" }],
        },
        ...navGroups(session.user.role as Role),
      ]
    : [],
);
const current = computed(() => String(route.meta.sectionId ?? ""));
const title = computed(() => {
  const section = sectionById(current.value);
  return section ? section.title : "Скорозвон";
});

onMounted(() => {
  const denied = route.query.denied;
  if (typeof denied === "string" && denied) notify(`Раздел ${denied} недоступен для вашей роли`, false);
});

watch(
  () => route.query.denied,
  (denied) => {
    if (typeof denied === "string" && denied) notify(`Раздел ${denied} недоступен для вашей роли`, false);
  },
);

const signOut = async (): Promise<void> => {
  await logout().catch(() => undefined);
  clearSession();
  await router.replace("/login");
};
</script>

<template>
  <div class="flex min-h-screen bg-gradient-to-br from-brand-50 via-base-200 to-base-200">
    <KpSidebar :groups="groups" :current="current" />
    <div class="flex min-w-0 flex-1 flex-col">
      <header class="flex items-center justify-between border-b border-base-300 bg-base-100 px-8 py-4">
        <h1 class="text-2xl font-black tracking-tight text-ink">{{ title }}</h1>
        <div class="flex items-center gap-4">
          <span class="text-sm text-ink-mute">{{ session.user?.email }}</span>
          <KpButton variant="secondary" size="small" @click="signOut">Выйти</KpButton>
        </div>
      </header>
      <main class="flex-1 space-y-8 p-10">
        <router-view />
      </main>
    </div>
    <KpConfirmHost />
    <KpToastHost />
  </div>
</template>
