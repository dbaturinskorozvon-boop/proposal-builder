// Журнал всех запросов страницы: куда, какой ответ, что вернулось. Чтобы не гадать,
// почему таблица осталась пустой, когда API отвечает данными.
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
await page.addInitScript(() => {
    window.__net = [];
    const orig = window.fetch;
    window.fetch = async (...args) => {
        const url = typeof args[0] === "string" ? args[0] : args[0].url;
        const res = await orig(...args);
        const clone = res.clone();
        const text = await clone.text().catch(() => "");
        window.__net.push({ url, status: res.status, длина: text.length, начало: text.slice(0, 90) });
        return res;
    };
});
await page.goto(base + path, { waitUntil: "networkidle" });
await page.waitForTimeout(700);
for (const r of await page.evaluate(() => window.__net)) console.log(`${r.status} ${r.url}  ${r.длина}Б  ${r.начало}`);
console.log("usersData:", await page.evaluate(() => (typeof usersData === "undefined" ? "нет переменной" : JSON.stringify(usersData)?.slice(0, 80))));
await browser.close();
