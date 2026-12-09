#!/usr/bin/env node
// Разделы админки по адресам: сервер отдаёт оболочку Vue на настоящие адреса и не показывает чужое.
// Экземпляр для проверки — свой, на базе в /tmp (test/run-instance.sh), порт 18082.
//
//   cd tests && ./checks.sh pages        # поднимает экземпляр сам
//   BASE=http://127.0.0.1:18082 node pages_check.mjs
import { readFileSync } from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:18082";
const ACCESS_FILE = process.env.ACCESS_FILE || "/tmp/kp-accept/INITIAL_ACCESS.txt";

const fails = [];
const jar = new Map(); // cookie входа: сессия живёт на сервере, здесь только её имя

async function call(method, path, payload, opts = {}) {
  const headers = {};
  if (payload !== undefined) headers["Content-Type"] = "application/json";
  if (jar.size) headers.Cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");

  const response = await fetch(BASE + path, {
    method,
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
    redirect: opts.redirect ?? "follow",
  });
  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const at = pair.indexOf("=");
    const name = pair.slice(0, at).trim();
    const value = pair.slice(at + 1).trim();
    if (value) jar.set(name, value);
    else jar.delete(name);
  }
  return { status: response.status, body: await response.text(), location: response.headers.get("location") };
}

function check(label, condition, detail = "") {
  console.log((condition ? "ok   " : "FAIL ") + label + (detail && !condition ? ` — ${detail}` : ""));
  if (!condition) fails.push(label);
}

const login = async (email, password) => (await call("POST", "/api/login", { email, password })).status;
const isShell = (page) => page.status === 200 && page.body.includes('id="app"');

function initialPassword(email) {
  const line = readFileSync(ACCESS_FILE, "utf8")
    .split("\n")
    .find((l) => l.startsWith(email));
  if (!line) throw new Error(`нет доступа для ${email}`);
  return line.split("—")[1].trim();
}

console.log("--- адреса без входа ---");
// Сервер больше не рисует hbs-страницы: разметку отдаёт Vue-бандл на настоящих адресах —
// / (конструктор) и /admin/* (разделы); старые /admin-vue/* уезжают 301 на новые. Вход и
// принудительную смену пароля показывает само приложение (гарды роутера). API для анонима
// закрыт отдельной проверкой ниже — оболочка без сессии данных не отдаёт.
let page = await call("GET", "/admin", undefined, { redirect: "manual" });
check("анонимный /admin — оболочка Vue", isShell(page), `${page.status} ${page.location}`);
page = await call("GET", "/admin/managers", undefined, { redirect: "manual" });
check("анонимный раздел — та же оболочка", isShell(page), String(page.status));
check("несуществующий раздел — 404", (await call("GET", "/admin/kompas")).status === 404);
page = await call("GET", "/admin-vue/dashboard", undefined, { redirect: "manual" });
check(
  "старый /admin-vue/dashboard → 301 на /admin/dashboard",
  page.status === 301 && page.location === "/admin/dashboard",
  `${page.status} ${page.location}`,
);
check("API без входа закрыт", (await call("GET", "/api/me")).status === 401);

// конструктор и без входа получает оболочку: реестр и запись — за API-сессией (ТЗ 3.2)
page = await call("GET", "/", undefined, { redirect: "manual" });
check("корень — конструктор, без цепочки редиректов", isShell(page), `${page.status} ${page.location}`);
check("старый index.html конструктора удалён", (await call("GET", "/index.html")).status === 404);
check("старый адрес редиректит", (await call("GET", "/admin.html", undefined, { redirect: "manual" })).status === 301);
check("публичный /data.json закрыт (справочник только через /api/doc/data.json под сессией)", (await call("GET", "/data.json")).status === 404);
// «/api/../data.json» любой адрес — и обычный, и закодированный — сводится к нормальному пути,
// поэтому выйти «наверх» через адрес невозможно в принципе; проверяем то, что действительно
// должно быть закрыто: данные репозитория, файлы git и шаблоны
for (const path of [
  "/proposals.json",
  "/.git/config",
  "/package.json",
  "/src/data-source.ts",
  "/seeds/data.json",
  "/%2e%2e%2f%2e%2e%2fetc/passwd",
  "/views/partials/layout.hbs",
  "/views/sections/managers.hbs",
  "/v1/index.html",
  "/deep/dir/admin.css",
]) {
  check(`${path} закрыт`, (await call("GET", path)).status === 404);
}

console.log("--- суперадмин: каждый раздел по своему адресу ---");
const initial = initialPassword("admin@skorozvon.ru");
check("вход", (await login("admin@skorozvon.ru", initial)) === 200);

// выданный пароль ещё не заменён своим: API отвечает 423, страницы сервер не отдаёт —
// вход в админку делает Vue-гард на /password
page = await call("GET", "/admin/managers", undefined, { redirect: "manual" });
check("выданный пароль: раздел — оболочка, гард на клиенте", isShell(page), String(page.status));
check("выданный пароль: API держит под 423", (await call("GET", "/api/users")).status === 423);

await call("POST", "/api/password", { current: initial, next: "Super-Test-2026" });
check("смена пароля закрывает сессию", (await call("GET", "/api/me")).status === 401);
jar.clear();
check("вход после смены пароля", (await login("admin@skorozvon.ru", "Super-Test-2026")) === 200);
page = await call("GET", "/", undefined, { redirect: "manual" });
check("вошедшему корень — конструктор", isShell(page), `${page.status} ${page.location}`);

const sections = [
  "dashboard",
  "managers",
  "special-offers",
  "bonuses",
  "report",
  "journal",
  "users",
  "directions",
  "settings",
];
for (const path of sections) {
  const result = await call("GET", `/admin/${path}`, undefined, { redirect: "manual" });
  check(`/admin/${path}: настоящий адрес — оболочка`, isShell(result), `${result.status} ${result.location}`);
  const old = await call("GET", `/admin-vue/${path}`, undefined, { redirect: "manual" });
  check(
    `/admin-vue/${path}: старый адрес → 301`,
    old.status === 301 && old.location === `/admin/${path}`,
    `${old.status} ${old.location}`,
  );
}

console.log("--- данные приходят из API, а не из разметки ---");
const docRaw = await call("GET", "/api/doc/data.json");
const doc = JSON.parse(Buffer.from(JSON.parse(docRaw.body).content, "base64").toString("utf8"));
check(
  "справочник содержит менеджеров",
  Array.isArray(doc.managers) && doc.managers.length > 0,
  String(doc.managers?.length),
);
check("справочник содержит спецпредложения", Array.isArray(doc.specialOffers));
check("дата сохранения справочника есть в документе", Boolean(JSON.parse(docRaw.body).updatedAt));

console.log("--- руководитель отдела: чужих разделов нет ---");
jar.clear();
check("вход РОПа", (await login("rop.kor2@skorozvon.ru", "rop12345")) === 200);
await call("POST", "/api/password", { current: "rop12345", next: "Rop-Test-2026" });
jar.clear();
check("вход после смены пароля", (await login("rop.kor2@skorozvon.ru", "Rop-Test-2026")) === 200);
// меню рисует Vue по роли; сервер гарантирует сам API: чужие данные РОПу не отдаются
const usersPage = await call("GET", "/admin/users", undefined, { redirect: "manual" });
check("чужой раздел: оболочка отвечает, данные за API", usersPage.status === 200, String(usersPage.status));
check("API пользователей РОПу закрыт", (await call("GET", "/api/users")).status === 403);
check("журнал руководителю доступен", (await call("GET", "/api/audit?page=1")).status === 200);

console.log("--- ресурс не должен обгонять API ---");
check("API справочника отвечает", (await call("GET", "/api/doc/data.json")).status === 200);
check("health на месте", (await call("GET", "/api/health")).status === 200);

console.log("");
console.log(`итог: отказов ${fails.length}` + (fails.length ? `: ${fails.join("; ")}` : ""));
process.exit(fails.length ? 1 : 0);
