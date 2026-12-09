/**
 * Гейт hover-состояния контурных кнопок: при наведении подложка заливается цветом кнопки,
 * текст и иконка становятся белыми — читаемость на тёмной подложке обязательна.
 * Запуск внутри browser-playwright: node /tmp/hover-probe.mjs <base> <cookie>
 */
import { createRequire } from "node:module";
const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright");

const base = process.argv[2] ?? "http://172.17.0.1:8180";
const cookie = process.argv[3];
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
if (cookie) {
  const eq = cookie.indexOf("=");
  await page.context().addCookies([{ name: cookie.slice(0, eq), value: cookie.slice(eq + 1), url: base }]);
}

/** chromium отдаёт computed-цвета в oklab; приводим к rgb через canvas, чтобы сверять прямо. */
const toRgb = (css) =>
  page.evaluate((c) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  }, css);

const read = async (sel) =>
  page
    .evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const st = getComputedStyle(el);
      return { bg: st.backgroundColor, color: st.color };
    }, sel)
    .then(async (r) => (r ? { bg: await toRgb(r.bg), color: await toRgb(r.color) } : null));

const hoverAndRead = async (sel) => {
  await page.hover(sel);
  await page.waitForTimeout(250);
  return read(sel);
};

await page.goto(`${base}/admin-vue/report`, { waitUntil: "networkidle" });
await page.waitForSelector("text=Отчёт по выставленным КП");

/** Тёмная подложка: суммарная яркость rgb ниже 0.25 — иначе текст белым не читается. */
const isDark = (rgb) => {
  const [r, g, b] = rgb.match(/\d+/g).map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.25;
};

const failures = [];
const csv = "main a.btn-outline";
const before = await read(csv);
const after = await hoverAndRead(csv);
if (!after || after.color !== "rgb(255, 255, 255)" || !isDark(after.bg) || after.bg === before?.bg) {
  failures.push(`Скачать CSV hover: ${JSON.stringify(after)} (ожидали тёмную подложку и белый текст)`);
}

await page.goto(`${base}/admin-vue/managers`, { waitUntil: "networkidle" });
await page.waitForSelector("table.kp-table");
const icon = "table.kp-table button[title]";
const iconBefore = await read(icon);
const iconAfter = await hoverAndRead(icon);
const borderWidth = await page.evaluate((s) => {
  const el = document.querySelector(s);
  return el ? getComputedStyle(el).borderTopWidth : null;
}, icon);
if (borderWidth !== "0px") failures.push(`Иконка-действие: обводка ${borderWidth} (ожидали тихий ghost без рамки)`);
if (!iconAfter || iconAfter.bg === iconBefore?.bg || isDark(iconAfter.bg)) {
  failures.push(`Иконка-действие hover: ${JSON.stringify(iconAfter)} (ожидали мягкую светлую подложку base-200)`);
}
const danger = "table.kp-table button.text-error";
const dangerBefore = await read(danger);
const dangerAfter = await hoverAndRead(danger);
if (!dangerBefore || dangerAfter?.color !== dangerBefore.color || isDark(dangerAfter?.bg ?? "")) {
  failures.push(
    `Деструктивная иконка hover: ${JSON.stringify(dangerAfter)} (ожидали мягкую подсветку без смены цвета иконки)`,
  );
}

await browser.close();
if (failures.length) {
  console.error(`итог: отказов ${failures.length}`);
  for (const line of failures) console.error(line);
  process.exit(1);
}
console.log(`итог: отказов 0; до наведения CSV ${JSON.stringify(before)}, иконка ${JSON.stringify(iconBefore)}`);
