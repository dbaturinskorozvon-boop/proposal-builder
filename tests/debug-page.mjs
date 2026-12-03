// Что именно происходит на странице раздела: ответ API, состояние переменных, ошибки консоли.
import { createRequire } from "node:module";
const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright-core");

const base = process.argv[2];
const cookie = process.argv[3];
const path = process.argv[4] || "/admin/users";

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const [name, ...rest] = cookie.split("=");
await context.addCookies([{ name, value: rest.join("="), url: base }]);
const page = await context.newPage();
page.on("console", m => console.log("console:", m.type(), m.text()));
page.on("pageerror", e => console.log("pageerror:", e.message));
await page.goto(base + path, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
console.log(await page.evaluate(async () => ({
    раздел: window.__ADMIN_SECTION__,
    пользователейВМассиве: typeof usersData === "undefined" ? "переменной нет" : (usersData ? usersData.length : "null"),
    строкВТаблице: document.querySelectorAll("#usersTable tbody tr").length,
    содержимоеПервойСтроки: (document.querySelector("#usersTable tbody tr") || {}).innerText,
    запросПрямоСейчас: await fetch("/api/users").then(r => r.status).then(async st => ({ st, rows: st === 200 ? (await fetch("/api/users").then(r => r.json())).rows.length : "?" })),
    какиеСекцииАктивны: [...document.querySelectorAll(".admin-section")].filter(s => s.classList.contains("active")).map(s => s.id),
    какиеСекцииЕсть: [...document.querySelectorAll(".admin-section")].map(s => s.id)
})));
await browser.close();
