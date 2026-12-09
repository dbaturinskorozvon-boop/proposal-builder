/**
 * Разделы админки как настоящие адреса: одна таблица — источник и для навигации серверных
 * шаблонов, и для роутов Vue-приложения, и для заголовков. Группы бокового меню берутся из поля
 * group; roles — кого пускать в раздел (права всё равно проверяет API, гард лишь не мучает человека).
 */
import type { Role } from "../models/roles.model";
export type { Role };

export interface AdminSection {
  /** ключ раздела: он же data-section в разметке legacy и имя роута Vue */
  id: string;
  /** часть адреса: /admin/managers — и серверный контроллер, и роут Vue */
  path: string;
  /** заголовок в <title> и в шапке раздела */
  title: string;
  /** подпись в боковом меню */
  nav: string;
  /** группа бокового меню: Обзор и отчёт / Справочники / Учёт и доступы */
  group: string;
  /** кого пускать; пустой список — всех, кто вошёл */
  roles?: Role[];
}

export const ADMIN_SECTIONS: AdminSection[] = [
  { id: "dashboard", path: "dashboard", title: "Обзор", nav: "Обзор", group: "Обзор и отчёт" },
  {
    id: "managers",
    path: "managers",
    title: "Менеджеры",
    nav: "Менеджеры",
    roles: ["superadmin", "rop"],
    group: "Справочники",
  },
  {
    id: "special-offers",
    path: "special-offers",
    title: "Спецпредложения",
    nav: "Спецпредложения",
    roles: ["superadmin", "rop"],
    group: "Справочники",
  },
  {
    id: "bonuses",
    path: "bonuses",
    title: "Бонусы",
    nav: "Бонусы",
    roles: ["superadmin", "rop"],
    group: "Справочники",
  },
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
  {
    id: "settings",
    path: "settings",
    title: "Настройки",
    nav: "Настройки",
    roles: ["superadmin", "rop"],
    group: "Учёт и доступы",
  },
];

export function sectionByPath(path: string): AdminSection | null {
  return ADMIN_SECTIONS.find((section) => section.path === path) || null;
}

export function sectionById(id: string): AdminSection | null {
  return ADMIN_SECTIONS.find((section) => section.id === id) || null;
}

/** Боковое меню: группы в порядке встречи, пункты — разделы роли */
export function navGroups(role: Role): { title: string; items: { id: string; label: string; href: string }[] }[] {
  const groups: { title: string; items: { id: string; label: string; href: string }[] }[] = [];
  for (const section of ADMIN_SECTIONS) {
    if (section.roles && !section.roles.includes(role)) continue;
    let group = groups.find((entry) => entry.title === section.group);
    if (!group) {
      group = { title: section.group, items: [] };
      groups.push(group);
    }
    group.items.push({ id: section.id, label: section.nav, href: `/admin/${section.path}` });
  }
  return groups;
}
