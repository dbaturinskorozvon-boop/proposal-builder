// Проверка того, что глазом видно: админка на Vue рендерит раздел целиком, контролы —
// «таблетки» с тонкой обводкой, раздел занимает ширину рабочей колонки, без ошибок в консоли.
// Раньше проверка смотрела hbs-разметку (#adminLayout, .admin-section.active); после переезда
// на Vue те же смыслы читаются с клиента: контент раздела, скругления, обводки, ошибки страницы.
//
//   docker cp test/layout_check.mjs browser-playwright:/tmp/layout_check.mjs
//   docker exec browser-playwright node /tmp/layout_check.mjs <base> "kp_session=…" [ширина]
//
// Вход — суперадмин, уже сменивший пароль (иначе админка держит модалку смены пароля).
import { createRequire } from "node:module";

const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright-core");

const base = process.argv[2] || "http://127.0.0.1:18082";
const cookie = process.argv[3] || "";
const width = Number(process.argv[4] || 2168); // как на широком экране, где всё это и заметили
const height = 1360;

// разделы админки и содержимое, по которому видно, что раздел дорисовался
const CASES = [
  { path: "/admin-vue/dashboard", content: "main h1, main h2, main .kp-card" },
  { path: "/admin-vue/report", content: "main h1, main h2, main .kp-table, main form" },
  { path: "/admin-vue/managers", content: "main .kp-table, main h2" },
  { path: "/admin-vue/special-offers", content: "main .kp-table, main section" },
  { path: "/admin-vue/bonuses", content: "main section" },
  { path: "/admin-vue/directions", content: "main section" },
  { path: "/admin-vue/journal", content: "main h2, main .kp-table, main form" },
  { path: "/admin-vue/users", content: "main .kp-table, main h2" },
  { path: "/admin-vue/settings", content: "main section" },
  { path: "/admin-vue/builder", content: "text=Коммерческое предложение" },
];

let fails = 0;
const fail = (page, text) => {
  fails++;
  console.log(`FAIL ${page}: ${text}`);
};
const ok = (text) => console.log(`ok   ${text}`);

const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({ viewport: { width, height } });
if (cookie) {
  const [name, ...rest] = cookie.split("=");
  await context.addCookies([{ name, value: rest.join("="), url: base }]);
}

for (const item of CASES) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));

  await page.goto(base + item.path, { waitUntil: "networkidle", timeout: 30000 });
  try {
    await page.waitForSelector(item.content, { state: "visible", timeout: 15000 });
  } catch {
    fail(item.path, "контент раздела не появился — оболочка без данных");
    await page.close();
    continue;
  }
  await page.waitForTimeout(300);

  if (errors.length) fail(item.path, `ошибки страницы: ${errors.join("; ")}`);
  else ok(`${item.path}: раздел дорисовался, ошибок консоли нет`);

  // контролы — единая сетка: «таблетка» и обводка 1px (daisyUI не должен их перебивать)
  const controls = await page.evaluate(() => {
    const pick = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { radius: cs.borderTopLeftRadius, border: cs.borderTopWidth };
    };
    const input = pick('main input:not([type="checkbox"]), main select, main textarea');
    const button = pick("main .btn, aside .btn");
    const checkbox = pick('main input[type="checkbox"]');
    return { input, button, checkbox };
  });
  if (controls.input && controls.input.radius !== "9999px") {
    fail(item.path, `радиус поля ${controls.input.radius} — не «таблетка»`);
  } else if (controls.input) {
    ok(`${item.path}: поля-«таблетки»`);
  }
  if (controls.button && controls.button.border !== "1px") {
    fail(item.path, `обводка кнопки ${controls.button.border} — не 1px`);
  } else if (controls.button) {
    ok(`${item.path}: обводка кнопки 1px`);
  }
  if (controls.checkbox && parseFloat(controls.checkbox.border) > 2) {
    fail(item.path, `чекбокс с толстой обводкой ${controls.checkbox.border}`);
  }

  // раздел занимает ширину рабочей колонки: контент не схлопнут в узкую колонку
  const fill = await page.evaluate(() => {
    const main = document.querySelector("main");
    if (!main) return null;
    const box = main.firstElementChild;
    return box ? box.getBoundingClientRect().width : 0;
  });
  if (fill !== null && fill < width * 0.4)
    fail(item.path, `контент ${Math.round(fill)} px из ${width} px — справа пустота`);
  else if (fill !== null) ok(`${item.path}: раздел на всю ширину (${Math.round(fill)} px)`);

  // axe: серьёзные нарушения запрещены; белый на бренд-оранжевом (#FF5F42) — канон скила
  // skorozvon-design и исходного сайта, этот один контраст документирован как отклонение
  let axeViolations = [];
  try {
    await page.addScriptTag({ url: "https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js" });
    axeViolations = await page.evaluate(async () => {
      const result = await window.axe.run();
      return result.violations
        .map((v) => ({
          id: v.id,
          nodes:
            v.id === "color-contrast"
              ? v.nodes.filter((n) => {
                  // брендовый контраст (#FF5F42 + белый) — канон скила, отклонение документировано
                  let el = null;
                  try {
                    el = document.querySelector(n.target.join(" "));
                  } catch {
                    el = null;
                  }
                  return !el || !(el.classList.contains("bg-brand") || el.classList.contains("btn-primary"));
                })
              : v.nodes,
        }))
        .filter((v) => v.nodes.length > 0)
        .map((v) => `${v.id}(${v.nodes.length})`);
    });
  } catch {
    axeViolations = ["axe не загрузился"];
  }
  if (axeViolations.length) fail(item.path, `axe: ${axeViolations.join(", ")}`);
  else ok(`${item.path}: axe без нарушений (кроме брендового контраста)`);

  // визуальный бейслайн для глаза и для сравнения в CI
  await page.screenshot({ path: `/tmp/kp-baseline${item.path.replace(/[^a-z-]/g, "-")}.png` });

  await page.close();
}

await browser.close();
console.log("");
console.log(`итог: отказов ${fails}`);
process.exit(fails ? 1 : 0);
