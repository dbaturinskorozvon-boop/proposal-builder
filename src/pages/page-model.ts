import { statSync } from "fs";
import { join } from "path";
import { ADMIN_SECTIONS, ADMIN_ROOT, Role } from "./sections";
import { dateTime, pluralRu } from "../common/format";

/**
 * Что именно положить в шаблон раздела. Шаблоны (`views/`) знают разметку, этот файл — данные:
 * кого пустить в меню, как отфильтровать справочник по адресу, как подписать заголовок. Готовый
 * HTML собирает Express (`res.render`); здесь только данные, разметки в этом файле нет.
 */

export interface PageUser {
  id: number;
  email: string;
  fullName: string;
  /** роль приходит из базы строкой: проверяет её гварды, здесь она нужна только для меню */
  role: string;
  departments: string[];
  mustChangePassword: boolean;
  managerId: number | null;
}

export interface SectionPage {
  /** id раздела из sections.ts */
  section: string;
  query: Record<string, string>;
  /** справочник из базы: тело, его версия и когда сохранён */
  catalog: { body: string; sha: string; updatedAt: Date | string };
}

interface Direction {
  id: string;
  name: string;
}

interface Catalog {
  directions?: Direction[];
  managers?: Record<string, unknown>[];
  specialOffers?: Record<string, unknown>[];
  bonuses?: Record<string, unknown>[];
}

const ROLE_LABELS: Record<string, string> = {
  superadmin: "Суперадмин",
  rop: "Руководитель отдела",
  manager: "Менеджер",
};

/** виды КП, которые знает калькулятор: если в справочнике их нет, меню строится по ним */
const FALLBACK_DIRECTIONS: Direction[] = [
  { id: "kor2", name: "КОР-2" },
  { id: "discovery", name: "Дискавери" },
  { id: "active", name: "Активные" },
  { id: "service", name: "Сервисные" },
];

/** стили и скрипты с отметкой времени правки — после обновления файла кэш браузера не мешает.
 * Версия подставляется числом: адрес файла остаётся в шаблоне как есть, иначе подстановка
 * закодировала бы «=» в атрибуте. */
function assets(root: string) {
  const stamp = (file: string) => statSync(join(root, file)).mtimeMs.toFixed(0);
  return { cssVersion: stamp("admin.css"), jsVersion: stamp("admin.js") };
}

/**
 * Экран входа: делать нечего, кроме версий ресурсов. После смены пароля сервер закрывает все
 * входы, поэтому сюда попадают с подсказкой (`?changed=1`) и с именем, чтобы не набирать его снова.
 */
export function loginModel(root: string, query: Record<string, string> = {}): Record<string, unknown> {
  return {
    ...assets(root),
    email: String(query.email || ""),
    notice: query.changed ? "Пароль изменён. Войдитесь новым паролем." : "",
    // та же форма встречает и того, кто пришёл в конструктор: права у них одни
    hint:
      query.gate === "constructor"
        ? "Конструктор работает после входа: КП запишется на вас."
        : "Для SSO свяжитесь с ИТ-отделом",
  };
}

/** выданный пароль ещё не заменён: вместо разделов отдаётся страница смены пароля */
export function changePasswordModel(root: string, user: PageUser): Record<string, unknown> {
  return { ...assets(root), email: user.email, fullName: user.fullName || user.email };
}

function directionsOf(catalog: Catalog): Direction[] {
  const list =
    Array.isArray(catalog.directions) && catalog.directions.length ? catalog.directions : FALLBACK_DIRECTIONS;
  return list.map((d) => ({ id: String(d.id), name: String(d.name || d.id) }));
}

/** направления, доступные этому человеку: суперадмин видит все, остальные — свои */
function visibleDirections(user: PageUser, directions: Direction[]): Direction[] {
  return user.role === "superadmin" ? directions : directions.filter((d) => user.departments.includes(d.id));
}

/** фильтр направления из адреса: чужого направления не бывает, неверный — это «все» */
function directionFilter(user: PageUser, directions: Direction[], query: Record<string, string>): string {
  const requested = String(query.direction || "all");
  const visible = visibleDirections(user, directions);
  return visible.some((d) => d.id === requested) ? requested : "all";
}

function filterOptions(directions: Direction[], current: string) {
  return [{ id: "all", name: "Все", current: current === "all" }].concat(
    directions.map((d) => ({ id: d.id, name: d.name, current: d.id === current })),
  );
}

function directionNames(directions: Direction[], ids: unknown): string {
  return (Array.isArray(ids) ? ids : [])
    .map((id) => directions.find((d) => d.id === id)?.name || String(id))
    .join(", ");
}

function inDirection(item: Record<string, unknown>, filter: string): boolean {
  return filter === "all" || ((item.directions as string[]) || []).includes(filter);
}

/** заголовок «Раздел: N» и подпись про фильтр — то же, что считал скрипт админки */
function heading(
  title: string,
  filter: string,
  directionName: string | null,
  rows: number,
  total: number,
  forms: [string, string, string],
) {
  return {
    heading: `${title}: ${rows}`,
    scope:
      filter === "all"
        ? `справочник общий для всей компании, всего ${total}`
        : `${pluralRu(rows, forms)} в направлении «${directionName}», всего в справочнике ${total}`,
    // пустой раздел без объяснения выглядит как потерянные данные
    emptyText:
      total === 0
        ? "В справочнике пока пусто — добавьте запись кнопкой выше"
        : `В направлении «${directionName}» пусто. Всего в справочнике ${total} — снимите фильтр.`,
  };
}

function contentModel(page: SectionPage, user: PageUser, catalog: Catalog, directions: Direction[]) {
  const visible = visibleDirections(user, directions);
  const filter = directionFilter(user, directions, page.query);
  const directionName = filter === "all" ? null : directions.find((d) => d.id === filter)?.name || filter;
  const options = filterOptions(visible, filter);

  const managers = (catalog.managers || []).filter((m) => inDirection(m, filter));
  const offers = (catalog.specialOffers || []).filter((o) => inDirection(o, filter));

  switch (page.section) {
    case "managers":
      return {
        ...heading("Менеджеры", filter, directionName, managers.length, (catalog.managers || []).length, [
          "менеджер",
          "менеджера",
          "менеджеров",
        ]),
        filterOptions: options,
        rows: managers.map((m) => ({
          id: m.id,
          name: m.name,
          email: m.email || "",
          phone: m.phone || "",
          telegram: m.telegram || "",
          max: m.max || "",
          directions: directionNames(directions, m.directions),
        })),
      };
    case "special-offers":
      return {
        ...heading("Спецпредложения", filter, directionName, offers.length, (catalog.specialOffers || []).length, [
          "предложение",
          "предложения",
          "предложений",
        ]),
        filterOptions: options,
        cards: offers.map((o) => ({
          id: o.id,
          title: o.title,
          description: o.description || "",
          directions: directionNames(directions, o.directions),
          bonuses: ((o.bonuses as Record<string, unknown>[]) || []).map((bonus) => ({
            title: bonus.title,
            intro: bonus.intro || "",
            items: (bonus.items as string[]) || [],
          })),
        })),
      };
    case "bonuses":
      // строки бонусов пока собирает скрипт: раздел следующий на перевод
      return { filterOptions: options };
    case "report":
      return {
        from: /^\d{4}-\d{2}-\d{2}$/.test(String(page.query.from || "")) ? String(page.query.from) : "",
        to: /^\d{4}-\d{2}-\d{2}$/.test(String(page.query.to || "")) ? String(page.query.to) : "",
        hasAddons: page.query.hasAddons === "yes",
        reportDepartments: visible.map((v) => ({ ...v, current: v.id === page.query.department })),
        managerOptions: [
          { id: "all", name: "Все", current: !page.query.manager || page.query.manager === "all" },
        ].concat(
          (catalog.managers || [])
            .filter(
              (m) =>
                user.role === "superadmin" ||
                ((m.directions as string[]) || []).some((d) => visible.some((v) => v.id === d)),
            )
            .map((m) => ({
              id: String(m.id),
              name: String(m.name || m.id),
              current: String(m.id) === String(page.query.manager),
            })),
        ),
      };
    case "settings":
      return { catalogNote: `Справочник сохранён ${dateTime(page.catalog.updatedAt)}, доступна история версий` };
    default:
      // обзор, журнал и пользователи: разметка раздела серверная, строки пока досылает скрипт
      return {};
  }
}

/**
 * Модель раздела для `res.render("sections/<id>")`: каркас (меню по роли, заголовок вкладки,
 * версии ресурсов) и содержимое раздела. Справочник передаётся разобранным — шаблон и скрипт
 * получают одни и те же данные из этого же ответа, второго запроса нет.
 */
export function sectionModel(root: string, page: SectionPage, user: PageUser): Record<string, unknown> {
  let catalog: Catalog;
  try {
    catalog = JSON.parse(page.catalog.body) as Catalog;
  } catch {
    catalog = {}; // пустой или битый справочник не роняет админку: разделы выходят пустыми
  }
  const directions = directionsOf(catalog);

  const nav = ADMIN_SECTIONS.filter((s) => !s.roles || s.roles.includes(user.role as Role)).map((s) => ({
    href: `${ADMIN_ROOT}/${s.path}`,
    id: s.id,
    label: s.nav || s.title,
    current: s.id === page.section,
    group: s.group,
  }));

  // боковое меню сгруппировано: девять пунктов плоским списком читаются как свалка
  const navGroups: { title: string; items: typeof nav }[] = [];
  for (const item of nav) {
    let group = navGroups.find((entry) => entry.title === item.group);
    if (!group) {
      group = { title: item.group, items: [] };
      navGroups.push(group);
    }
    group.items.push(item);
  }

  return {
    ...assets(root),
    ...contentModel(page, user, catalog, directions),
    title: `${ADMIN_SECTIONS.find((s) => s.id === page.section)?.title || "Админка"} — админка конструктора КП`,
    sectionId: page.section,
    section: page.section,
    userName: user.fullName,
    roleLabel: ROLE_LABELS[user.role] || user.role,
    nav,
    navGroups,
    session: {
      id: user.id,
      email: user.email,
      name: user.fullName,
      role: user.role,
      directions: user.departments,
      mustChangePassword: user.mustChangePassword,
    },
    catalog,
    sha: page.catalog.sha,
    updatedAt: String(page.catalog.updatedAt),
  };
}

/** своей страницы у ошибки нет: каркас тот же, содержимое — одна фраза */
export function notFoundModel(root: string, message: string): Record<string, unknown> {
  return {
    ...assets(root),
    title: "Страница не найдена — админка конструктора КП",
    sectionId: "error",
    userName: "",
    roleLabel: "",
    nav: [],
    navGroups: [],
    message,
  };
}
