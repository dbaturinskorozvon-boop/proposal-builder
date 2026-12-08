#!/usr/bin/env node
// Разметка и скрипт должны совпадать: это единственная проверка опечаток в id без браузера.
//
// Смысл: admin.js ищет элементы по id. Если такого id нет ни в разметке, ни среди элементов,
// которые скрипт создаёт сам, раздел открывается пустым — выглядит как «данные пропали», хотя
// сломан один идентификатор. Разметка админки лежит в views/ (каркас, вход, по файлу на раздел),
// поэтому id собираются со всех этих файлов сразу.
import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SECTIONS_DIR = fileURLToPath(new URL("../views/sections/", import.meta.url));

const FAILS = [];
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

/** id, за которыми скрипт приходит сам */
const usedIds = (script) =>
  new Set([
    ...(script.match(/getElementById\(\s*["']([\w-]+)["']/g)?.map((s) => s.match(/["']([\w-]+)["']/)[1]) || []),
    ...(script.match(/querySelector(?:All)?\(\s*["']#([\w-]+)/g)?.map((s) => s.match(/#([\w-]+)/)[1]) || []),
  ]);

/** id, которые есть на странице до запуска скрипта, и те, что скрипт делает сам */
function declaredIds(...sources) {
  const ids = new Set();
  for (const text of sources) {
    for (const re of [/\bid="([^"$(]+)"/g, /\bid=`([^`$]+)`/g, /\bid='([^'$(]+)'/g, /\.id\s*=\s*["']([\w-]+)["']/g]) {
      for (const match of text.matchAll(re)) ids.add(match[1]);
    }
  }
  return ids;
}

/** разделы, которые отдаёт сервер: общая таблица src/shared/nav.ts (шим pages.ts её только реэкспортит) */
const serverSections = () =>
  new Set([...read("../src/shared/nav.ts").matchAll(/\bid:\s*"([\w-]+)"/g)].map((m) => m[1]));

/** файлы разделов: views/sections/managers.hbs → managers */
const sectionTemplates = () =>
  Object.fromEntries(
    globSync("*.hbs", { cwd: SECTIONS_DIR })
      .sort()
      .map((name) => [name.replace(/\.hbs$/, ""), `${SECTIONS_DIR}${name}`]),
  );

const adminSources = [
  read("../views/partials/layout.hbs"),
  read("../views/login.hbs"),
  read("../views/change_password.hbs"),
  read("../views/error.hbs"),
].concat(Object.values(sectionTemplates()).map(read));

// — id из скрипта против разметки —
for (const [markup, scriptPath, label] of [
  [adminSources, "../public/admin.js", "admin.js"],
  [[read("../public/index.html")], "../public/app.js", "app.js"],
]) {
  const script = read(scriptPath);
  const missing = [...usedIds(script)].filter((id) => !declaredIds(...markup, script).has(id)).sort();
  if (missing.length) {
    console.log(`FAIL ${label}: ищет элементы, которых нет в разметке: ${missing.join(", ")}`);
    FAILS.push(label);
  } else {
    console.log(`ok   ${label}: все запрошенные элементы есть в разметке`);
  }
}

// — адрес раздела и его файл: разъехались — раздел открывается пустым —
const addresses = serverSections();
const templates = sectionTemplates();
const withoutFile = [...addresses].filter((id) => !(id in templates)).sort();
const withoutAddress = Object.keys(templates)
  .filter((name) => !addresses.has(name))
  .sort();
if (withoutFile.length) {
  console.log(`FAIL раздел отдаётся по адресу, файла разметки нет: ${withoutFile.join(", ")}`);
  FAILS.push("файлы разделов");
}
if (withoutAddress.length) {
  console.log(`FAIL файл разметки есть, адреса на сервере нет: ${withoutAddress.join(", ")}`);
  FAILS.push("файлы разделов");
}
if (!withoutFile.length && !withoutAddress.length) {
  console.log(`ok   адреса разделов и файлы разметки соответствуют друг другу (${addresses.size} разделов)`);
}

// — каждый раздел оборачивается в каркас: без этого он приходит без меню и скриптов —
const naked = Object.entries(templates)
  .filter(([, file]) => !read(file).startsWith("{{#> layout}}"))
  .map(([name]) => name);
if (naked.length) {
  console.log(`FAIL раздел без каркаса {{#> layout}}: ${naked.join(", ")}`);
  FAILS.push("каркас раздела");
} else {
  console.log("ok   каждый раздел вставлен в каркас");
}

// — экран входа не должен содержать админного каркаса: иначе «мелькание» возвращается —
const login = read("../views/login.hbs");
if (login.includes('id="adminLayout"') || login.includes('class="admin-nav"')) {
  console.log("FAIL на странице входа оказалась админная разметка");
  FAILS.push("экран входа");
} else {
  console.log("ok   страница входа отдельно: админной разметки в ней нет");
}

// — каркас: помечает раздел активным и вставляет блок, переданный разделом —
const layout = read("../views/partials/layout.hbs");
if (!layout.includes('class="admin-section active"') || !layout.includes("{{>@partial-block}}")) {
  console.log("FAIL каркас не помечает раздел активным или не вставляет его содержимое");
  FAILS.push("каркас");
} else {
  console.log("ok   каркас вставляет раздел готовым и помеченным активным");
}

console.log("");
console.log(`итог: отказов ${FAILS.length}` + (FAILS.length ? `: ${FAILS.join(", ")}` : ""));
process.exit(FAILS.length ? 1 : 0);
