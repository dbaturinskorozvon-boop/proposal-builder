// Стенд печати КП: рендер живого конструктора в print-media и численная проверка вёрстки.
// Запуск (на сервере, в контейнере с playwright):
//   docker cp test/print-stand.mjs browser-playwright:/tmp/e2e/ && \
//   docker exec browser-playwright sh -c 'cd /tmp/e2e && KP_BASE_URL=http://176.53.245.238:8180 node print-stand.mjs'
// Артефакты: /tmp/kp-print.pdf, /tmp/kp-print-top.png, /tmp/kp-print-bottom.png (внутри контейнера).
import { chromium } from "@playwright/test";

const base = process.env.KP_BASE_URL || "http://176.53.245.238:8180";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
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
    const hit = br && tr && !(br.right <= tr.left || br.left >= tr.right || br.bottom <= tr.top || br.top >= tr.bottom);
    return { footOverflowPx: fr ? Math.round(fr.right - cr.right) : 0, badgeOnTitle: !!hit };
  });
  const body = document.querySelector(".kp-doc-body");
  return JSON.stringify({
    cols,
    heights: rects.map((r) => Math.round(r.height)),
    tops: rects.map((r) => Math.round(r.y)),
    per,
    bodyPadTop: body ? getComputedStyle(body).paddingTop : "",
    heroH: Math.round(
      (document.querySelector(".kp-hero") || { getBoundingClientRect: () => ({ height: 0 }) }).getBoundingClientRect()
        .height,
    ),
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
