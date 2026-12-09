// Проверка устройства кода — то, что правило умеет видеть машина без человека.
// Правила записаны в AGENTS.md, обещания экрану — в SPEC.md; здесь их механическая часть:
// равномерность размеров, имена общих мест, один дом у функции, актуальность карты путей.
//
//   node test/structure_check.mjs        (из корня проекта или из test/)
//
// Legacy (hbs-шаблоны и vanilla-скрипты public/) удалён на этапе 6: проверка следит,
// чтобы он не вернулся и чтобы не плодились новые «общие» папки и вторые копии функций.

import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const MAX_FILE_LINES = 600;

// известный долг, перечисленный в AGENTS.md:новый долг не допускается, старое ждёт своего шага
const KNOWN_TOO_LONG = [];
const KNOWN_VAGUE_NAMES = [
  "src/common/access.ts",
  "src/common/all-exceptions.filter.ts",
  "src/common/env-file.ts",
  "src/common/format.ts",
  "src/common/load-env.ts",
  "src/common/password.ts",
  "src/common/serialize.ts",
  "src/common/utils.ts",
];

let passed = 0;
let failed = 0;
const ok = (text) => {
  passed++;
  console.log(`ok   ${text}`);
};
const fail = (text) => {
  failed++;
  console.log(`FAIL ${text}`);
};

const walk = (dir, out = []) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|js|mjs|hbs|vue)$/.test(entry)) out.push(full);
  }
  return out;
};

const files = walk(join(ROOT, "src"));

// .vue сканируем только по длине: область скрипта SFC своя у каждого компонента, повторы emit/props не «двойники».
const codeFiles = files.filter((file) => !file.endsWith(".vue"));
const rel = (file) => relative(ROOT, file).split("\\").join("/");
const linesOf = (file) => readFileSync(file, "utf8").split("\n").length;

// 1. Равномерность: файл — одна работа, и он не толще ~600 строк.
const tooLong = files
  .map((file) => ({ file: rel(file), lines: linesOf(file) }))
  .filter(({ file, lines }) => lines > MAX_FILE_LINES && !KNOWN_TOO_LONG.includes(file));
if (tooLong.length === 0) ok(`файлы src/ не длиннее ${MAX_FILE_LINES} строк (${files.length} файлов)`);
else for (const { file, lines } of tooLong) fail(`${file}: ${lines} строк — файл делает две работы, делить`);

// 2. Имена общих мест: папка называется тем, что в ней лежит.
const vague = codeFiles
  .map(rel)
  .flatMap((file) => {
    const parts = file.split("/");
    return parts
      .filter(
        (part) => /^(utils|misc|helpers|stuff|common)\.(ts|js)$/.test(part) || part === "misc" || part === "helpers",
      )
      .map(() => file);
  })
  .concat(
    files
      .map(rel)
      .filter(
        (file) => /(^|\/)(utils|misc|helpers|stuff)\/|(^|\/)common\/[^/]+$/.test(file) && file.startsWith("src/"),
      ),
  )
  .filter((file, index, all) => all.indexOf(file) === index)
  .filter((file) => !KNOWN_VAGUE_NAMES.includes(file));
if (vague.length === 0) ok("новых папок и файлов с именами utils/misc/helpers/common нет");
else for (const file of vague) fail(`${file}: имя не говорит, что внутри — назвать по содержимому`);

// 3. Один дом у функции: одно имя не может жить в двух файлах.
const homes = new Map();
for (const file of codeFiles) {
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(/^(?:export\s+)?(?:async\s+)?(?:const|function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    const name = match[1];
    if (!homes.has(name)) homes.set(name, []);
    homes.get(name).push(rel(file));
  }
}
const twins = [...homes].filter(([, places]) => places.length > 1);
if (twins.length === 0) ok(`у каждой функции один дом (${homes.size} имён)`);
else for (const [name, places] of twins) fail(`${name} определена в ${places.join(" и ")} — копии разойдутся`);

// 4. SPEC.md: обещания экрану и у каждого — способ проверки.
const specPath = join(ROOT, "SPEC.md");
if (existsSync(specPath)) {
  const spec = readFileSync(specPath, "utf8");
  const screenSection = spec.split(/^## /m).find((part) => part.startsWith("Что видит человек"));
  if (!screenSection) fail("SPEC.md: нет раздела «## Что видит человек»");
  else {
    const promises = screenSection.split(/^- \*\*/m).slice(1);
    const unchecked = promises.filter((promise) => !promise.includes("Check:"));
    if (promises.length >= 10 && unchecked.length === 0)
      ok(`SPEC.md: обещаний экрану ${promises.length}, у каждого есть Check:`);
    else {
      if (promises.length < 10) fail(`SPEC.md: обещаний всего ${promises.length} — экран шире`);
      for (const line of unchecked) fail(`SPEC.md: без проверки: ${line.slice(0, 70)}…`);
    }
  }
} else fail("SPEC.md отсутствует");

// 5. Карта путей в AGENTS.md не отстаёт от дерева.
const agentsPath = join(ROOT, "AGENTS.md");
if (existsSync(agentsPath)) {
  const agents = readFileSync(agentsPath, "utf8");
  const folders = readdirSync(join(ROOT, "src"))
    .filter((entry) => statSync(join(ROOT, "src", entry)).isDirectory())
    .map((entry) => `src/${entry}/`);
  const extras = ["public/", "test/", "docs/"];
  const missing = [...folders, ...extras].filter((folder) => !agents.includes(`\`${folder}\``));
  if (missing.length === 0) ok(`AGENTS.md называет все папки (${folders.length + extras.length})`);
  else fail(`AGENTS.md молчит про: ${missing.join(", ")} — карту надо дополнить`);
} else fail("AGENTS.md отсутствует");

// 6. Legacy не вернулся, Vue-источники на месте: разметку рисует public/vue.
const legacy = [
  "views",
  "src/views",
  "public/app.js",
  "public/admin.js",
  "public/admin.css",
  "public/index.html",
  "public/styles.css",
];
const left = legacy.filter((path) => existsSync(join(ROOT, path)));
if (left.length === 0) ok("legacy hbs/vanilla не вернулся в репозиторий");
else for (const path of left) fail(`${path}: legacy не должен существовать`);
const vueSources = [
  "src/client/main.ts",
  "src/client/builder/BuilderView.vue",
  "src/client/views/LayoutView.vue",
  "vite.config.mts",
];
const absent = vueSources.filter((path) => !existsSync(join(ROOT, path)));
if (absent.length === 0) ok(`Vue-источники на месте (${vueSources.length} файлов)`);
else for (const path of absent) fail(`${path}: нет Vue-источника`);
console.log(`\nпройдено: ${passed}, провалено: ${failed}`);
process.exit(failed ? 1 : 0);
