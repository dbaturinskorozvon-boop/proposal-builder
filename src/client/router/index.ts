import { createRouter, createWebHistory } from "vue-router";
import { ADMIN_SECTIONS, type Role } from "@shared/nav";
import { setUnauthorizedHandler } from "../api/core";
import { loadSession, session } from "../api/session";
import LayoutView from "../views/LayoutView.vue";

/**
 * Роуты Vue-приложения: корень — конструктор КП, /admin/* — разделы админки из общей таблицы
 * ADMIN_SECTIONS, /login и /password — формы входа. База истории — корень сайта: адрес в
 * браузере совпадает с адресом на сервере, catch-all уводит на конструктор.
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
  path: `/admin/${section.path}`,
  name: section.id,
  component: sectionViews[section.id],
  meta: { sectionId: section.id, roles: section.roles ?? [] },
}));

export const router = createRouter({
  history: createWebHistory("/"),
  routes: [
    { path: "/", name: "builder", component: () => import("../builder/BuilderView.vue") },
    {
      path: "/admin",
      component: LayoutView,
      children: [{ path: "", redirect: "/admin/dashboard" }, ...sectionRoutes],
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
    { path: "/:pathMatch(.*)*", redirect: "/" },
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
  if (to.meta.public) return user ? { path: "/admin/dashboard" } : true;
  if (!user) return { path: "/login", query: { next: to.fullPath } };
  if (user.mustChangePassword) return to.path === "/password" ? true : { path: "/password" };
  if (to.path === "/password") return { path: "/admin/dashboard" };
  const roles = (to.meta.roles as Role[] | undefined) ?? [];
  if (roles.length > 0 && !roles.includes(user.role as Role))
    return { path: "/admin/dashboard", query: { denied: to.path } };
  return true;
});
