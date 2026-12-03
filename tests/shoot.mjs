// Скриншоты страниц админки настоящим Chromium — внутри контейнера browser-playwright.
// Нужен, чтобы правку вёрстки видно было до того, как её увидит заказчик: браузера на хосте нет.
//
//   docker cp tests/shoot.mjs browser-playwright:/tmp/shoot.mjs
//   docker exec browser-playwright node /tmp/shoot.mjs <base> "<cookie>" <каталог> <адреса через запятую>
//
// Адрес можно дополнить действием: ".../admin/managers#addManagerBtn" — нажать элемент,
// ".../admin/directions~input[data-direction-field=name]" — ввести пробел (появляется панель
// несохранённого). Cookie — "kp_session=…", тот, что выдал вход.
import { createRequire } from "node:module";

const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright-core");

const base = process.argv[2] || "http://176.53.245.238:8180";
const cookie = process.argv[3] || "";
const out = process.argv[4] || "/tmp/shots";
const pages = (process.argv[5] || "/admin").split(",").filter(Boolean);
const width = Number(process.argv[6] || 1440);   // на широком экране видны пролёты, которых нет на 1440

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width, height: 900 } });
if (cookie) {
    const [name, ...rest] = cookie.split("=");
    await context.addCookies([{ name, value: rest.join("="), url: base }]);
}

require("node:fs").mkdirSync(out, { recursive: true });

for (const entry of pages) {
    // "...#кнопка" — нажать, "...~поле" — ввести пробел: так видно модальные окна и панель несохранённого
    const action = entry.match(/^(.*?)([#~])(.+)$/);
    const path = action ? action[1] : entry;
    const click = action && action[2] === "#" ? action[3] : null;
    const type = action && action[2] === "~" ? action[3] : null;

    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e.message)));
    page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
    page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });

    await page.goto(base + path, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(600);                                   // пусть дорисуются таблицы и счётчики
    if (click) { await page.click("#" + click); await page.waitForTimeout(400); }
    if (type) { await page.type(type, " "); await page.waitForTimeout(400); }

    const file = `${out}/${(path.replace(/^\/+/, "") || "home").replace(/[/?]/g, "_")}${click || type ? "__" + (click || type).replace(/[^\w-]/g, "") : ""}.png`;
    await page.screenshot({ path: file });        // что видно в окне: страница целиком не скроллится
    console.log(`${entry} -> ${file}${errors.length ? "   ОШИБКИ: " + errors.join(" | ") : ""}`);
    await page.close();
}

await browser.close();
