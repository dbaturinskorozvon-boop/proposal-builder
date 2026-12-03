// Кадры конструктора настоящим браузером: вход, поле ссылки на сделку, отказ без ссылки.
// Нужен, чтобы правку было видно до того, как её увидит заказчик: браузера на хосте нет.
//
// docker cp test/builder_flow.mjs browser-playwright:/tmp/builder_flow.mjs
// docker exec browser-playwright node /tmp/builder_flow.mjs <base> <почта> <выданный пароль> <свой пароль> [каталог кадров]
//
// Экземпляр берётся свой (test/run-instance.sh, порт 18082, база в /tmp): боевую базу не трогаем.
// playwright лежит в глобальном @playwright/mcp — оттуда и берём, как в shoot.mjs
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright");

const base = process.argv[2] || "http://176.53.245.238:18082";
const email = process.argv[3];
const issued = process.argv[4];
const own = process.argv[5];
const out = process.argv[6] || "/tmp/builder-shots";
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

async function shot(name) {
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
    console.log(`кадр ${name}: ${page.url()}`);
}

// вход: выпущенный пароль сервер заставляет сменить, поэтому проходим и смену, если она случилась
async function login(first, second) {
    await page.fill("#loginEmail", email);
    await page.fill("#loginPassword", first);
    await page.click("#loginForm button[type=submit]");
    if (await page.locator("#changePasswordForm").count()) {
        await page.fill("#currentPassword", first);
        await page.fill("#newPassword", second);
        await page.fill("#newPasswordRepeat", second);
        await page.click("#changePasswordForm button[type=submit]");
        await page.waitForSelector("#loginForm", { timeout: 10000 });
        await page.fill("#loginEmail", email);
        await page.fill("#loginPassword", second);
        await page.click("#loginForm button[type=submit]");
    }
    await page.waitForSelector("#clientName", { timeout: 10000 });
}

await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
await shot("00_vhod_pered_vhodom");
await login(issued, own);

console.log("подсказка под менеджером:", await page.textContent("#kor2AccountNote"));
console.log("подсказка под ссылкой:", await page.textContent("#dealLinkHint"));
await shot("01_konstruktor_s_vhodom");

// без ссылки на сделку: PDF не отдаётся, поле говорит, чего не хватает
await page.fill("#clientName", "ИП Василёк (приёмка)");
await page.click("#downloadPdf");
await page.waitForTimeout(600);
console.log("после отказа кнопка активна:", await page.isEnabled("#downloadPdf"));
console.log("подсказка после отказа:", await page.textContent("#dealLinkHint"));
console.log("красная ли:", await page.evaluate(() => document.getElementById("dealLinkHint").classList.contains("is-error")));
await shot("02_bez_ssylki_otkaz");

// чужой домен — та же подсказка
await page.fill("#dealLink", "https://example.com/leads/detail/123456");
await page.click("#downloadPdf");
await page.waitForTimeout(600);
console.log("чужой домен отклонён:", await page.evaluate(() => document.getElementById("dealLinkHint").classList.contains("is-error")));
await shot("03_chuzhoy_domen");

// рабочая ссылка: счёт не меняется, запись уходит в реестр
await page.fill("#dealLink", "https://skorozvon.amocrm.ru/leads/detail/555001");
await page.waitForTimeout(200);
console.log("после правильной ссылки:", await page.textContent("#dealLinkHint"));
await shot("04_ssylka_prinyata");
await page.click("#downloadPdf");
await page.waitForFunction(() => !document.getElementById("downloadPdf").disabled, null, { timeout: 90000 });
await page.waitForTimeout(2500); // запись уходит следом за PDF

const rows = await page.evaluate(async () => {
    const response = await fetch("api/proposals?dealId=555001", { credentials: "same-origin" });
    return response.ok ? (await response.json()).rows : [];
});
console.log("запись в реестре:", rows.length ? {
    company: rows[0].company,
    manager: rows[0].managerName,
    dealId: rows[0].dealId,
    priceVersion: rows[0].priceVersion,
    total: rows[0].total,
} : "нет");
await shot("05_posle_skachivaniya");

console.log("ошибок страницы:", errors.length ? errors : "нет");
await browser.close();
