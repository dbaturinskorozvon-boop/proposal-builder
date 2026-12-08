/**
 * Разделы админки на сервере: таблица и помощники живут в изоморфном src/shared/nav.ts
 * (там же их читает Vue-приложение), здесь — серверный корень адреса и повтор-экспорт,
 * чтобы контроллеры не зависели от того, кто именно рисует раздел.
 */
import { ADMIN_SECTIONS, type AdminSection } from "../shared/nav";

export { ADMIN_SECTIONS, sectionByPath, sectionById, type AdminSection, type Role } from "../shared/nav";

export const ADMIN_ROOT = "/admin";

/** Разделы, доступные роли: меню серверной страницы строится по ней же */
export function sectionsForRole(role: string): AdminSection[] {
  return ADMIN_SECTIONS.filter((section) => !section.roles || section.roles.includes(role as never));
}
