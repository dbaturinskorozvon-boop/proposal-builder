// Стенд печати КП: рендер конструктора в print-media и численная проверка вёрстки документа.
// Запуск: test/print-stand.sh — сам поднимает тестовый экземпляр на /tmp (боевую не трогает),
// логинится сид-учёткой из INITIAL_ACCESS.txt и гоняет Chromium в контейнере browser-playwright.
// Артефакты прогона (внутри контейнера): /tmp/kp-print.pdf, /tmp/kp-print-top.png, /tmp/kp-print-bottom.png.
import { chromium } from "@playwright/test";

const base = process.env.KP_BASE_URL || "http://176.53.245.238:18082";
const email = process.env.KP_ADMIN_EMAIL;
const pass = process.env.KP_ADMIN_PASS;

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/usr/bin/chromium" });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();

if (email && pass) {
  const next = process.env.KP_ADMIN_NEW || "Stand-Print-2026";
  const first = await page.request.post(`${base}/api/login`, { data: { email, password: pass } });
  if (!first.ok()) throw new Error(`login failed: ${first.status()}`);
  // свежий экземпляр требует принудительную смену пароля — проходим её и входим заново
  const change = await page.request.post(`${base}/api/password`, { data: { current: pass, next } });
  if (change.ok()) {
    const again = await page.request.post(`${base}/api/login`, { data: { email, password: next } });
    if (!again.ok()) throw new Error(`relogin failed: ${again.status()}`);
  }
}

await page.goto(`${base}/`, { waitUntil: "networkidle" });
await page.waitForSelector(".kp-hero", { timeout: 20000 });
await page.emulateMedia({ media: "print" });
await page.waitForTimeout(400);

const metrics = await page.evaluate(() => {
  const cards = [...document.querySelectorAll(".kp-price-card")];
  const rects = cards.map((c) => c.getBoundingClientRect());
  const grid = document.querySelector(".kp-price-grid");
  const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 0;
  const per = cards.map((c) => {
    const cr = c.getBoundingClientRect();
    const foot = c.querySelector(".kp-price-foot");
    const badge = c.querySelector(".kp-price-chip");
    const title = c.querySelector("p");
    const fr = foot ? foot.getBoundingClientRect() : null;
    const br = badge ? badge.getBoundingClientRect() : null;
    const tr = title ? title.getBoundingClientRect() : null;
    const hit =
      !!br && !!tr && !(br.right <= tr.left || br.left >= tr.right || br.bottom <= tr.top || br.top >= tr.bottom);
    return { footOverflowPx: fr ? Math.round(fr.right - cr.right) : 0, badgeOnTitle: hit };
  });
  const body = document.querySelector(".kp-doc-body");
  const hero = document.querySelector(".kp-hero");
  return JSON.stringify({
    cols,
    heights: rects.map((r) => Math.round(r.height)),
    tops: rects.map((r) => Math.round(r.y)),
    per,
    bodyPadTop: body ? getComputedStyle(body).paddingTop : "",
    heroH: hero ? Math.round(hero.getBoundingClientRect().height) : 0,
  });
});
console.log("METRICS " + metrics);

await page.pdf({ path: "/tmp/kp-print.pdf", format: "A4", printBackground: true });
await page.screenshot({ path: "/tmp/kp-print-top.png", clip: { x: 0, y: 0, width: 1280, height: 900 } });
const fullH = await page.evaluate(() => document.body.scrollHeight);
await page.screenshot({
  path: "/tmp/kp-print-bottom.png",
  clip: { x: 0, y: Math.max(0, fullH - 900), width: 1280, height: 900 },
});
await browser.close();
console.log("STAND_OK fullH=" + fullH);
