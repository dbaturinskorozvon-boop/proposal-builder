import { readFileSync, statSync } from "fs";
import { join } from "path";
import Handlebars from "handlebars";
import { ADMIN_SECTIONS, ADMIN_ROOT, Role } from "./sections";

/**
 * Разметка админки — файлы в `views/` (Handlebars: {{ }}, {{{ }}} — без экранирования):
 * каркас `views/layout-admin.html`, вход `views/login.html`, раздел `views/sections/<id>.html`.
 * Сервер собирает страницу целиком и отдаёт готовый HTML: браузеру нечего досчитывать, поэтому
 * первого кадра «сначала пустая таблица, потом данные» больше нет. Шаблоны перечитываются по
 * дате правки — поправили файл, перегрузили вкладку, увидели результат.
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

interface Direction { id: string; name: string }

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

const SECTIONS_DIR = "sections";
const compiled = new Map<string, { mtime: number; fn: Handlebars.TemplateDelegate }>();
let helpersReady = false;

function pluralRu(n: number, forms: [string, string, string]): string {
  const value = Math.abs(Number(n) || 0);
  const tail = value % 100;
  const digit = tail % 10;
  const word = tail > 10 && tail < 20 ? forms[2] : digit === 1 ? forms[0] : digit >= 2 && digit <= 4 ? forms[1] : forms[2];
  return `${value} ${word}`;
}

function dateTime(value: unknown): string {
  const date = new Date(String(value || ""));
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function registerHelpers() {
  if (helpersReady) return;
  helpersReady = true;
  Handlebars.registerHelper("money", (value: unknown) =>
    `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Number(value) || 0)} ₽`);
  Handlebars.registerHelper("plural", (n: unknown, one: string, few: string, many: string) =>
    pluralRu(Number(n), [one, few, many]));
  Handlebars.registerHelper("dateTime", dateTime);
  /** JSON в <script>: закрывающий тег экранируем, иначе содержимое справочника сломало бы страницу */
  Handlebars.registerHelper("json", (value: unknown) =>
    new Handlebars.SafeString(JSON.stringify(value ?? null).replace(/</g, "\\u003c")));
}

function template(root: string, relative: string): Handlebars.TemplateDelegate {
  registerHelpers();
  const file = join(root, "views", relative);
  const mtime = statSync(file).mtimeMs;
  const cached = compiled.get(file);
  if (cached && cached.mtime === mtime) return cached.fn;
  const fn = Handlebars.compile(readFileSync(file, "utf8"));
  compiled.set(file, { mtime, fn });
  return fn;
}

/** стили и скрипты с отметкой времени правки — после обновления файла кэш браузера не мешает.
 * Версия подставляется числом: адрес файла остаётся в шаблоне как есть, иначе Handlebars
 * закодировал бы «=» в атрибуте. */
function assets(root: string) {
  const stamp = (file: string) => statSync(join(root, file)).mtimeMs.toFixed(0);
  return { cssVersion: stamp("admin.css"), jsVersion: stamp("admin.js") };
}

/** человек не вошёл: отдаём только экран входа — админной разметки в ответе нет */
export function renderLoginPage(root: string): string {
  return template(root, "login.html")({ ...assets(root), bootScript: "window.__ADMIN_SESSION__ = null;" });
}

function directionsOf(catalog: Catalog): Direction[] {
  const list = Array.isArray(catalog.directions) && catalog.directions.length ? catalog.directions : FALLBACK_DIRECTIONS;
  return list.map(d => ({ id: String(d.id), name: String(d.name || d.id) }));
}

/** направления, доступные этому человеку: суперадмин видит все, остальные — свои */
function visibleDirections(user: PageUser, directions: Direction[]): Direction[] {
  return user.role === "superadmin" ? directions : directions.filter(d => user.departments.includes(d.id));
}

/** фильтр направления из адреса: чужого направления не бывает, неверный — это «все» */
function directionFilter(user: PageUser, directions: Direction[], query: Record<string, string>): string {
  const requested = String(query.direction || "all");
  const visible = visibleDirections(user, directions);
  return visible.some(d => d.id === requested) ? requested : "all";
}

function filterOptions(directions: Direction[], current: string) {
  return [{ id: "all", name: "Все", current: current === "all" }].concat(
    directions.map(d => ({ id: d.id, name: d.name, current: d.id === current })));
}

function directionNames(directions: Direction[], ids: unknown): string {
  return (Array.isArray(ids) ? ids : []).map(id => directions.find(d => d.id === id)?.name || String(id)).join(", ");
}

function inDirection(item: Record<string, unknown>, filter: string): boolean {
  return filter === "all" || (item.directions as string[] || []).includes(filter);
}

/** заголовок «Раздел: N» и подпись про фильтр — то же, что считал скрипт админки */
function heading(title: string, filter: string, directionName: string | null, rows: number, total: number, forms: [string, string, string]) {
  return {
    heading: `${title}: ${rows}`,
    scope: filter === "all"
      ? `справочник общий для всей компании, всего ${total}`
      : `${pluralRu(rows, forms)} в направлении «${directionName}», всего в справочнике ${total}`,
    // пустой раздел без объяснения выглядит как потерянные данные
    emptyText: total === 0
      ? "В справочнике пока пусто — добавьте запись кнопкой выше"
      : `В направлении «${directionName}» пусто. Всего в справочнике ${total} — снимите фильтр.`,
  };
}

function modelFor(page: SectionPage, user: PageUser, catalog: Catalog, directions: Direction[]) {
  const visible = visibleDirections(user, directions);
  const filter = directionFilter(user, directions, page.query);
  const directionName = filter === "all" ? null : directions.find(d => d.id === filter)?.name || filter;
  const options = filterOptions(visible, filter);

  const managers = (catalog.managers || []).filter(m => inDirection(m, filter));
  const offers = (catalog.specialOffers || []).filter(o => inDirection(o, filter));

  switch (page.section) {
    case "managers":
      return {
        ...heading("Менеджеры", filter, directionName, managers.length, (catalog.managers || []).length, ["менеджер", "менеджера", "менеджеров"]),
        filterOptions: options,
        rows: managers.map(m => ({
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
        ...heading("Спецпредложения", filter, directionName, offers.length, (catalog.specialOffers || []).length, ["предложение", "предложения", "предложений"]),
        filterOptions: options,
        cards: offers.map(o => ({
          id: o.id,
          title: o.title,
          description: o.description || "",
          directions: directionNames(directions, o.directions),
          bonuses: ((o.bonuses as Record<string, unknown>[]) || []).map(bonus => ({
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
        managerOptions: [{ id: "all", name: "Все", current: !page.query.manager || page.query.manager === "all" }].concat(
          (catalog.managers || [])
            .filter(m => user.role === "superadmin" || (m.directions as string[] || []).some(d => visible.some(v => v.id === d)))
            .map(m => ({ id: String(m.id), name: String(m.name || m.id), current: String(m.id) === String(page.query.manager) }))),
      };
    case "settings":
      return { catalogNote: `Справочник сохранён ${dateTime(page.catalog.updatedAt)}, доступна история версий` };
    default:
      // обзор, журнал и пользователи: разметка раздела серверная, строки пока досылает скрипт
      return {};
  }
}

/**
 * Готовая страница раздела: меню по роли, раздел из адреса, строки из справочника. То, что сервер
 * уже прочитал, он передаёт скрипту в этом же ответе — окну нечего ждать, второго кадра нет.
 */
export function renderSectionPage(root: string, page: SectionPage, user: PageUser): string {
  let catalog: Catalog;
  try {
    catalog = JSON.parse(page.catalog.body) as Catalog;
  } catch (e) {
    catalog = {}; // пустой или битый справочник не роняет админку: разделы выходят пустыми
  }
  const directions = directionsOf(catalog);

  const nav = ADMIN_SECTIONS
    .filter(s => !s.roles || s.roles.includes(user.role as Role))
    .map(s => ({ href: `${ADMIN_ROOT}/${s.path}`, id: s.id, label: s.nav || s.title, current: s.id === page.section }));

  const boot = [
    `window.__ADMIN_SESSION__ = ${JSON.stringify({
      id: user.id, email: user.email, name: user.fullName, role: user.role,
      directions: user.departments, mustChangePassword: user.mustChangePassword,
    }).replace(/</g, "\\u003c")};`,
    `window.__ADMIN_SECTION__ = ${JSON.stringify(page.section)};`,
    `window.__ADMIN_DATA__ = ${page.catalog.body.replace(/</g, "\\u003c")};`,
    `window.__ADMIN_SHA__ = ${JSON.stringify(page.catalog.sha)};`,
    `window.__ADMIN_UPDATED_AT__ = ${JSON.stringify(String(page.catalog.updatedAt))};`,
  ].join("\n    ");

  return template(root, "layout-admin.html")({
    ...assets(root),
    title: `${ADMIN_SECTIONS.find(s => s.id === page.section)?.title || "Админка"} — админка конструктора КП`,
    sectionId: page.section,
    userName: user.fullName,
    roleLabel: ROLE_LABELS[user.role] || user.role,
    nav,
    content: template(root, `${SECTIONS_DIR}/${page.section}.html`)(modelFor(page, user, catalog, directions)),
    bootScript: boot,
  });
}

/** своей страницы у ошибки нет: каркас берём у layout, содержимое — одна фраза */
export function renderNotFound(root: string, message: string): string {
  const content = `<div class="editor-card"><div class="editor-card-body"><p>${Handlebars.escapeExpression(message)}</p>`
    + `<p style="margin-top: 8px;"><a class="btn-secondary btn-small" href="${ADMIN_ROOT}" style="display:inline-block;text-decoration:none;">Открыть обзор</a></p>`
    + `</div></div>`;
  return template(root, "layout-admin.html")({
    ...assets(root),
    title: "Страница не найдена — админка конструктора КП",
    sectionId: "error",
    userName: "",
    roleLabel: "",
    nav: [],
    content,
    bootScript: "window.__ADMIN_SESSION__ = null;",
  });
}
