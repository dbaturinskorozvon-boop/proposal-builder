/**
 * Разделы админки как настоящие адреса. Одна таблица — источник и для навигации,
 * и для того, какой раздел показать, и для заголовка страницы.
 */
export type Role = "superadmin" | "rop" | "manager";

export interface AdminSection {
  /** ключ раздела: он же data-section в разметке и класс секции в admin.js */
  id: string;
  /** часть адреса: /admin/managers */
  path: string;
  /** заголовок в <title> и в шапке раздела */
  title: string;
  /** подпись в боковом меню */
  nav: string;
  /** группа бокового меню: Обзор и отчёт / Справочники / Учёт и доступы */
  group: string;
  /** кого пускать; пустой список — всех, кто вошёл (права всё равно проверяет API) */
  roles?: Role[];
}

export const ADMIN_SECTIONS: AdminSection[] = [
  { id: "dashboard", path: "dashboard", title: "Обзор", nav: "Обзор", group: "Обзор и отчёт" },
  { id: "managers", path: "managers", title: "Менеджеры", nav: "Менеджеры", group: "Справочники" },
  {
    id: "special-offers",
    path: "special-offers",
    title: "Спецпредложения",
    nav: "Спецпредложения",
    group: "Справочники",
  },
  { id: "bonuses", path: "bonuses", title: "Бонусы", nav: "Бонусы", group: "Справочники" },
  { id: "report", path: "report", title: "Отчёт по выставленным КП", nav: "Отчёт", group: "Обзор и отчёт" },
  {
    id: "journal",
    path: "journal",
    title: "Журнал действий",
    nav: "Журнал",
    roles: ["superadmin", "rop"],
    group: "Учёт и доступы",
  },
  {
    id: "users",
    path: "users",
    title: "Пользователи и доступы",
    nav: "Пользователи",
    roles: ["superadmin"],
    group: "Учёт и доступы",
  },
  {
    id: "directions",
    path: "directions",
    title: "Направления",
    nav: "Направления",
    roles: ["superadmin"],
    group: "Справочники",
  },
  { id: "settings", path: "settings", title: "Настройки", nav: "Настройки", group: "Учёт и доступы" },
];

export const ADMIN_ROOT = "/admin";

export function sectionByPath(path: string): AdminSection | null {
  return ADMIN_SECTIONS.find((section) => section.path === path) || null;
}

export function sectionById(id: string): AdminSection | null {
  return ADMIN_SECTIONS.find((section) => section.id === id) || null;
}
