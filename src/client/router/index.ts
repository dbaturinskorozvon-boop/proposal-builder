import { createRouter, createWebHistory } from "vue-router";
import { ADMIN_SECTIONS, type Role } from "@shared/nav";
import { setUnauthorizedHandler } from "../api/core";
import { loadSession, session } from "../api/session";
import LayoutView from "../views/LayoutView.vue";

/**
 * Роуты Vue-приложения: ленивые разделы из общей таблицы ADMIN_SECTIONS, гард сессии и роли.
 * Базар /admin-vue/ совпадает с маршрутом Nest; история — history API, catch-all отдаёт контроллер.
 */
const sectionViews: Record<string, () => Promise<unknown>> = {
  dashboard: () => import("../views/DashboardView.vue"),
  managers: () => import("../views/ManagersView.vue"),
  "special-offers": () => import("../views/OffersView.vue"),
  bonuses: () => import("../views/BonusesView.vue"),
  report: () => import("../views/ReportView.vue"),
  journal: () => import("../views/JournalView.vue"),
  users: () => import("../views/UsersView.vue"),
  directions: () => import("../views/DirectionsView.vue"),
  settings: () => import("../views/SettingsView.vue"),
};

const sectionRoutes = ADMIN_SECTIONS.map((section) => ({
  path: `/${section.path}`,
  name: section.id,
  component: sectionViews[section.id],
  meta: { sectionId: section.id, roles: section.roles ?? [] },
}));

export const router = createRouter({
  history: createWebHistory("/admin-vue/"),
  routes: [
    { path: "/", component: LayoutView, children: [{ path: "", redirect: "/dashboard" }, ...sectionRoutes] },
    {
      path: "/builder",
      name: "builder",
      component: () => import("../builder/BuilderView.vue"),
    },
    {
      path: "/login",
      name: "login",
      component: () => import("../views/LoginView.vue"),
      meta: { public: true },
    },
    {
      path: "/password",
      name: "password",
      component: () => import("../views/PasswordView.vue"),
    },
    { path: "/:pathMatch(.*)*", redirect: "/dashboard" },
  ],
});

setUnauthorizedHandler(() => {
  session.user = null;
  void router.replace("/login");
});

router.beforeEach(async (to) => {
  // сессия читается один раз за жизнь вкладки: повторный me() на каждом переходе был бы
  // походом в сеть, а 401-хук в середине навигации ломал бы переход на /login
  if (!session.checked) await loadSession();
  const user = session.user;
  if (to.meta.public) return user ? { path: "/dashboard" } : true;
  if (!user) return { path: "/login", query: { next: to.fullPath } };
  if (user.mustChangePassword) return to.path === "/password" ? true : { path: "/password" };
  if (to.path === "/password") return { path: "/dashboard" };
  const roles = (to.meta.roles as Role[] | undefined) ?? [];
  if (roles.length > 0 && !roles.includes(user.role as Role)) return { path: "/dashboard", query: { denied: to.path } };
  return true;
});
