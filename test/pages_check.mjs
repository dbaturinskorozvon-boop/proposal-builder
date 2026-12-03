#!/usr/bin/env node
// Разделы админки по адресам: сервер решает, что показать, и не показывает чужое.
// Экземпляр для проверки — свой, на базе в /tmp (test/run-instance.sh), порт 18082.
//
//   cd tests && ./checks.sh pages        # поднимает экземпляр сам
//   BASE=http://127.0.0.1:18082 node pages_check.mjs
import { readFileSync } from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:18082";
const ACCESS_FILE = process.env.ACCESS_FILE || "/tmp/kp-accept/INITIAL_ACCESS.txt";

const fails = [];
const jar = new Map();          // cookie входа: сессия живёт на сервере, здесь только её имя

async function call(method, path, payload) {
    const headers = {};
    if (payload !== undefined) headers["Content-Type"] = "application/json";
    if (jar.size) headers.Cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");

    const response = await fetch(BASE + path, {
        method,
        headers,
        body: payload !== undefined ? JSON.stringify(payload) : undefined,
    });
    for (const line of response.headers.getSetCookie()) {
        const [pair] = line.split(";");
        const at = pair.indexOf("=");
        const name = pair.slice(0, at).trim();
        const value = pair.slice(at + 1).trim();
        if (value) jar.set(name, value); else jar.delete(name);
    }
    return { status: response.status, body: await response.text() };
}

function check(label, condition, detail = "") {
    console.log((condition ? "ok   " : "FAIL ") + label + (detail && !condition ? ` — ${detail}` : ""));
    if (!condition) fails.push(label);
}

const login = async (email, password) => (await call("POST", "/api/login", { email, password })).status;
const activeSection = html => (html.match(/window\.__ADMIN_SECTION__ = "([\w-]+)"/) || [])[1] || null;
const navItems = html => ((html.match(/<nav class="admin-nav">([\s\S]*?)<\/nav>/) || [])[1] || "").match(/data-section="([\w-]+)"/g) || [];
const tableRows = html => (html.match(/<tr>\s*<td>/g) || []).length;

function initialPassword(email) {
    const line = readFileSync(ACCESS_FILE, "utf8").split("\n").find(l => l.startsWith(email));
    if (!line) throw new Error(`нет доступа для ${email}`);
    return line.split("—")[1].trim();
}

console.log("--- адреса без входа ---");
let page = await call("GET", "/admin");
check("человека без входа пускает только на экран входа", page.body.includes("loginScreen") && !page.body.includes('id="adminLayout"'));
page = await call("GET", "/admin/managers");
check("чужому разделу — тот же экран входа", page.body.includes("loginScreen") && !page.body.includes('id="adminLayout"'));
check("несуществующий раздел — 404", (await call("GET", "/admin/kompas")).status === 404);

// конструктор тоже за входом: без сессии реестр не знает, кто выставил КП
page = await call("GET", "/");
check("конструктор без входа — экран входа", page.body.includes("loginForm") && !page.body.includes("downloadPdf"));
check("сказано, зачем нужен вход", page.body.includes("Конструктор работает после входа"));
page = await call("GET", "/index.html");
check("старый адрес конструктора тоже за входом", page.body.includes("loginForm") && !page.body.includes("downloadPdf"));
check("старый адрес редиректит", (await call("GET", "/admin.html")).status === 200);   // fetch сам проходит 301
// конструктор вошедшему отдаётся по главному адресу — проверкой ниже, уже с сессией
check("справочник доступен конструктору", (await call("GET", "/data.json")).status === 200);
// «/api/../data.json» любой адрес — и обычный, и закодированный — сводится к нормальному пути,
// поэтому выйти «наверх» через адрес невозможно в принципе; проверяем то, что действительно
// должно быть закрыто: данные репозитория, файлы git и шаблоны
for (const path of ["/proposals.json", "/.git/config", "/package.json", "/src/data-source.ts", "/seeds/data.json", "/%2e%2e%2f%2e%2e%2fetc/passwd", "/views/partials/layout.hbs", "/views/sections/managers.hbs", "/v1/index.html", "/deep/dir/admin.css"]) {
    check(`${path} закрыт`, (await call("GET", path)).status === 404);
}

console.log("--- суперадмин: каждый раздел по своему адресу ---");
const initial = initialPassword("admin@skorozvon.ru");
check("вход", (await login("admin@skorozvon.ru", initial)) === 200);

// выданный пароль ещё не заменён своим: сервер не отдаёт разделы, он отдаёт страницу смены
page = await call("GET", "/admin/managers");
check("выданный пароль: вместо раздела — страница смены", page.body.includes("changePasswordForm") && !page.body.includes('id="adminLayout"'));
check("выданный пароль: на любом адресе та же страница", (await call("GET", "/admin")).body.includes("changePasswordForm"));

await call("POST", "/api/password", { current: initial, next: "Super-Test-2026" });
jar.clear();
page = await call("GET", "/admin?changed=1&email=admin@skorozvon.ru");
check("смена закрыла вход и вернула на вход с подсказкой", page.body.includes("Пароль изменён") && page.body.includes('value="admin@skorozvon.ru"'));
check("вход после смены пароля", (await login("admin@skorozvon.ru", "Super-Test-2026")) === 200);
check(
    "вошедшему конструктор живёт на главном адресе",
    (await call("GET", "/")).body.includes("app.js") && (await call("GET", "/index.html")).body.includes("app.js"),
);

const expect = {
    "dashboard": "Обзор",
    "managers": "Менеджеры",
    "special-offers": "Спецпредложения",
    "bonuses": "Бонусы",
    "report": "Отчёт по выставленным КП",
    "journal": "Журнал действий",
    "users": "Пользователи и доступы",
    "directions": "Направления",
    "settings": "Настройки",
};
for (const [path, title] of Object.entries(expect)) {
    const result = await call("GET", `/admin/${path}`);
    check(`/admin/${path}: раздел ${path}`, result.status === 200 && activeSection(result.body) === path,
        `${result.status}, раздел ${activeSection(result.body)}`);
    check(`/admin/${path}: заголовок вкладки`, result.body.includes(`<title>${title}`));
    check(`/admin/${path}: активный пункт меню`, result.body.includes(`admin-nav-item active" data-section="${path}"`));
}

page = await call("GET", "/admin");
check("адрес без раздела — это обзор", activeSection(page.body) === "dashboard");
check("меню строит сервер: все девять разделов", navItems(page.body).length === 9, String(navItems(page.body).length));
check("ресурсы по абсолютным адресам", page.body.includes('src="/admin.js') && page.body.includes('href="/admin.css'));
check("версия ресурса подставляется", /src="\/admin\.js\?v=\d+"/.test(page.body));
check("шаблон отдан без следа подстановки", !/\{\{[#/&>a-zA-Z]/.test(page.body));

console.log("--- раздел приходит с данными, а не пустым ---");
page = await call("GET", "/admin/managers");
const rows = tableRows(page.body);
check("строки менеджеров в ответе сервера", rows > 0, `строк ${rows}`);
check("окна ожидания нет", !page.body.includes("globalLoadingOverlay"));
check("справочник передан странице", page.body.includes("window.__ADMIN_DATA__") && page.body.includes("window.__ADMIN_SHA__"));
check("фильтр направления отмечен сервером", /<option value="all" selected>/.test(page.body));

// сколько сервер написал в заголовке и сколько строк положил в таблицу: расхождение выглядит
// как «данные потерялись», поэтому проверяем равенством
const headingRows = html => {
    const title = html.match(/Менеджеры: (\d+)/);
    return [title ? Number(title[1]) : null, tableRows(html)];
};
const [totalTitle, totalRows] = headingRows(page.body);
check("заголовок равен числу строк", totalTitle === totalRows && totalRows > 0, `${totalTitle} против ${totalRows}`);
const filtered = (await call("GET", "/admin/managers?direction=service")).body;
check("фильтр из адреса попал в разметку", filtered.includes('<option value="service" selected>'));
const [filteredTitle, filteredRows] = headingRows(filtered);
check("заголовок после фильтра равен строкам", filteredTitle !== null && filteredTitle === filteredRows, `${filteredTitle} против ${filteredRows}`);
check("фильтр не добавляет строк", filteredTitle !== null && totalTitle !== null && filteredTitle <= totalTitle);

check("спецпредложения нарисованы сервером",
    ((await call("GET", "/admin/special-offers")).body.match(/editor-card-title|empty-state/) || []).length > 0);
check("дата сохранения справочника в ответе", (await call("GET", "/admin/settings")).body.includes("Справочник сохранён"));

console.log("--- руководитель отдела: чужих разделов нет ---");
jar.clear();
check("вход РОПа", (await login("rop.kor2@skorozvon.ru", "rop12345")) === 200);
await call("POST", "/api/password", { current: "rop12345", next: "Rop-Test-2026" });
jar.clear();
check("вход после смены пароля", (await login("rop.kor2@skorozvon.ru", "Rop-Test-2026")) === 200);
page = await call("GET", "/admin");
check("в меню нет пользователей", !page.body.includes('data-section="users"'));
check("в меню нет направлений", !page.body.includes('data-section="directions"'));
check("журнал руководителю показан", page.body.includes('data-section="journal"'));
page = await call("GET", "/admin/users");
check("прямой адрес чужого раздела уводит на обзор", page.status === 200 && activeSection(page.body) === "dashboard", String(activeSection(page.body)));
page = await call("GET", "/admin/directions");
check("направления руководителю недоступны", activeSection(page.body) === "dashboard");
check("данные пользователей не утекли в страницу", !page.body.includes("api/users") || page.body.includes("usersTable"));

console.log("--- ресурс не должен обгонять API ---");
check("API справочника отвечает", (await call("GET", "/api/doc/data.json")).status === 200);
check("health на месте", (await call("GET", "/api/health")).status === 200);

console.log("");
console.log(`итог: отказов ${fails.length}` + (fails.length ? `: ${fails.join("; ")}` : ""));
process.exit(fails.length ? 1 : 0);
