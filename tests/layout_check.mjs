// Проверка того, что глазом видно: в админке — первый кадр, квадратные галочки, отступы
// между блоками и ширина раздела; в конструкторе — селект-боксы. Браузерных проверок раньше
// не было — правки вёрстки расходились с тем, что видит человек (неквадратный чекбокс
// прячется именно в computed style, как и системные стрелки у селекта).
//
//   docker cp tests/layout_check.mjs browser-playwright:/tmp/layout_check.mjs
//   docker exec browser-playwright node /tmp/layout_check.mjs <base> "kp_session=…" [ширина]
//
// Вход — суперадмин, уже сменивший пароль (иначе админка держит модалку смены пароля).
import { createRequire } from "node:module";

const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright-core");

const base = process.argv[2] || "http://127.0.0.1:18082";
const cookie = process.argv[3] || "";
const width = Number(process.argv[4] || 2168);        // как на широком экране, где всё это и заметили
const height = 1360;

// модальные окна смотрим там, где в них есть галочки направлений
const CASES = [
    { path: "/admin", section: "dashboard" },
    { path: "/admin/managers", section: "managers", filled: "#managersTable tbody tr td" },
    { path: "/admin/special-offers", section: "special-offers", modal: "addOfferBtn", filled: "#offersList .editor-card, #offersList .empty-state" },
    { path: "/admin/bonuses", section: "bonuses", modal: "addBonusBtn" },
    { path: "/admin/users", section: "users", modal: "addUserBtn" },
    { path: "/admin/directions", section: "directions" },
    { path: "/admin/report", section: "report" },
    { path: "/admin/settings", section: "settings", filled: "#passwordStatus, .editor-card" },
];

const MIN_GAP = 20;        // меньше — блоки сливаются в простыню
const FILL = 0.95;         // раздел обязан занимать ширину рабочей колонки, а не 1000 px

let fails = 0;
const fail = (page, text) => { fails++; console.log(`FAIL ${page}: ${text}`); };
const ok = (text) => console.log(`ok   ${text}`);

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width, height } });
if (cookie) {
    const [name, ...rest] = cookie.split("=");
    await context.addCookies([{ name, value: rest.join("="), url: base }]);
}

// первый кадр: какой блок активен в ответе сервера, до того как скрипт что-либо переключил
await context.addInitScript(() => {
    window.__firstActive = "нет";
    document.addEventListener("DOMContentLoaded", () => {
        const el = document.querySelector(".admin-section.active");
        window.__firstActive = el ? el.id : "нет";
    });
});

for (const item of CASES) {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e.message)));

    await page.goto(base + item.path, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForSelector("#adminLayout", { state: "visible" });
    await page.waitForFunction(() => document.querySelector(".admin-section.active") !== null, { timeout: 15000 });
    await page.waitForTimeout(400);

    // 1. первый кадр и итог — один и тот же раздел: обзор мелькать не должен
    const first = await page.evaluate(() => window.__firstActive);
    const now = await page.evaluate(() => (document.querySelector(".admin-section.active") || {}).id || "нет");
    if (first !== item.section + "Section") fail(item.path, `в первом кадре блок «${first}», ждали «${item.section}Section» — отсюда скачок через обзор`);
    else ok(`${item.path}: в первом кадре сразу ${item.section}Section`);
    if (now !== item.section + "Section") fail(item.path, `после загрузки активен «${now}»`);

    // 1b. окно ожидания и пустой первый кадр: сервер обязан прислать раздел с данными
    const veil = await page.evaluate(() => !!document.getElementById("globalLoadingOverlay"));
    if (veil) fail(item.path, "на странице снова есть окно «Загрузка данных…»");
    if (item.filled) {
        const count = await page.evaluate((selector) => document.querySelectorAll(selector).length, item.filled);
        if (!count) fail(item.path, `в первом кадре нет содержимого (${item.filled}) — раздел дорисовывается скриптом`);
        else ok(`${item.path}: содержимого в первом кадре — ${count}`);
    }

    // 2. раздел занимает ширину рабочей колонки
    const fill = await page.evaluate(() => {
        const main = document.querySelector(".admin-main");
        const box = document.querySelector(".admin-section.active");
        const cs = getComputedStyle(main);
        const available = main.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        return { used: box.getBoundingClientRect().width, available };
    });
    if (fill.used < fill.available * FILL) fail(item.path, `размер раздела ${Math.round(fill.used)} px из ${Math.round(fill.available)} px — справа пустота`);
    else ok(`${item.path}: раздел на всю ширину (${Math.round(fill.used)} из ${Math.round(fill.available)} px)`);

    // 3. отступы между соседними блоками раздела
    const gaps = await page.evaluate(() => {
        const box = document.querySelector(".admin-section.active");
        const visible = [...box.children].filter(el => el.getBoundingClientRect().height > 0);
        const out = [];
        for (let i = 1; i < visible.length; i++) {
            const prev = visible[i - 1].getBoundingClientRect(), cur = visible[i].getBoundingClientRect();
            out.push({ after: visible[i - 1].id || visible[i - 1].className, gap: Math.round(cur.top - prev.bottom) });
        }
        return out;
    });
    const tight = gaps.filter(g => g.gap < MIN_GAP);
    if (tight.length) fail(item.path, `слиплись блоки: ${tight.map(g => `${g.after} → ${g.gap}px`).join(", ")}`);
    else if (gaps.length) ok(`${item.path}: отступы между блоками ${Math.min(...gaps.map(g => g.gap))}–${Math.max(...gaps.map(g => g.gap))} px (${gaps.length} стыков)`);

    // 4. галочки — квадрат и размера 16 px, а не растянутая строка
    if (item.modal) {
        await page.click("#" + item.modal);
        await page.waitForSelector(".modal-overlay", { state: "visible" });
        await page.waitForTimeout(200);
        const boxes = await page.evaluate(() => [...document.querySelectorAll(".modal input[type=checkbox]")].map(el => {
            const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
            return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, padding: cs.padding, appearance: cs.appearance };
        }));
        if (!boxes.length) fail(item.path, "в окне нет галочек — менять нечего?");
        const wrong = boxes.filter(b => Math.abs(b.w - b.h) > 1 || b.w < 14 || b.w > 20);
        if (wrong.length) fail(item.path, `галочки не квадраты: ${wrong.map(b => `${b.w}×${b.h} (padding ${b.padding}, appearance ${b.appearance})`).join(", ")}`);
        else ok(`${item.path}: ${boxes.length} галочек, каждая ${boxes[0].w}×${boxes[0].h} px`);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(150);
    }

    if (errors.length) fail(item.path, "ошибки скрипта: " + errors.join(" | "));
    await page.close();
}

// 5. конструктор: поле выбора оформляет стиль, а не операционная система. Без appearance:none
//    macOS рисует свои стрелки «вверх-вниз», и подпись обрезается по высоте рамки.
{
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e.message)));
    await page.goto(base + "/", { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForSelector("#managerSelect", { timeout: 15000 });
    await page.waitForTimeout(400);

    const selects = await page.evaluate(() => [...document.querySelectorAll("select")].map(el => {
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        return {
            id: el.id, shown: r.width > 0 && r.height > 0,
            appearance: cs.appearance, pr: parseFloat(cs.paddingRight),
            arrow: cs.backgroundImage.startsWith("url"),
            clipped: el.scrollHeight > el.clientHeight + 1,
        };
    }).filter(x => x.shown));

    const detail = (b) => `${b.id} (appearance ${b.appearance}, стрелка ${b.arrow ? "своя" : "системная"}, справа ${b.pr} px${b.clipped ? ", подпись обрезана" : ""})`;
    const bad = selects.filter(x => x.appearance !== "none" || !x.arrow || x.clipped || x.pr < 28);
    if (!selects.length) fail("/", "в конструкторе нет ни одного видимого поля выбора — проверка не о чём");
    else if (bad.length) fail("/", `поле выбора рисует система: ${bad.map(detail).join("; ")}`);
    else ok(`/: ${selects.length} полей выбора оформлены стилем (своя стрелка, под неё ${selects[0].pr} px, подпись целая)`);

    if (errors.length) fail("/", "ошибки скрипта: " + errors.join(" | "));
    await page.close();
}

await browser.close();
console.log(fails ? `\nитог: отказов ${fails}` : "\nитог: отказов 0");
process.exit(fails ? 1 : 0);
