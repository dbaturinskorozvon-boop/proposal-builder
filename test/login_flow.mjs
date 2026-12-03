// Проверка входа настоящего браузера: пустые поля, выданный пароль, смена, вход своим.
// Внутри контейнера browser-playwright: docker cp test/login_flow.mjs browser-playwright:/tmp/login_flow.mjs
//   docker exec browser-playwright node /tmp/login_flow.mjs <base> <каталог> <email> <выданный> <свой>
import { createRequire } from "node:module";

const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright-core");

const base = process.argv[2] || "http://176.53.245.238:18082";
const out = process.argv[3] || "/tmp/login-shots";
const email = process.argv[4];
const issued = process.argv[5];
const own = process.argv[6];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
require("node:fs").mkdirSync(out, { recursive: true });

const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

async function shot(name) {
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
    console.log(`кадр ${name}: ${page.url()}`);
}

await page.goto(`${base}/admin`, { waitUntil: "networkidle" });
await page.fill("#loginEmail", email);
await page.fill("#loginPassword", issued);
await page.click("#loginForm button[type=submit]");
await page.waitForSelector("#changePasswordForm", { timeout: 8000 });
await shot("01_smena_paritya");
console.log("форма смены есть:", await page.locator("#changePasswordForm").count());

await page.fill("#currentPassword", issued);
await page.fill("#newPassword", own);
await page.fill("#newPasswordRepeat", own);
await page.click("#changePasswordForm button[type=submit]");
await page.waitForURL(/changed=1/, { timeout: 8000 }).catch(() => {});
await shot("02_vhod_posle_smeny");
console.log("подсказка:", (await page.locator(".login-note").textContent().catch(() => "нет")) || "нет");
console.log("email подставлен:", await page.inputValue("#loginEmail"));
await page.fill("#loginPassword", own);

await page.click("#loginForm button[type=submit]");
await page.waitForSelector("#adminLayout", { timeout: 8000 });
await shot("03_adminka_svoim_parolem");
console.log("каркас админки:", await page.locator("#adminLayout").count());

console.log(errors.length ? "ОШИБКИ СТРАНИЦЫ:\n" + errors.join("\n") : "ошибок страницы нет");
await browser.close();
