// «Протыкаем каждое поле»: на каждой странице открываем все календари и модалки и меряем
// геометрию: панель в вьюпорте и не обрезана, поля модалок на всю ширину, у всех контролов
// высота 40px, радиус-«таблетка» и обводка 1px. Аномалии печатает список.
import { createRequire } from "node:module";
const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright-core");

const base = process.argv[2] || "http://127.0.0.1:8180";
const [email, password] = (process.env.SHOT_ADMIN ?? "").split(":");
const PAGES = [
  "dashboard",
  "report",
  "journal",
  "managers",
  "special-offers",
  "bonuses",
  "directions",
  "users",
  "settings",
  "builder",
];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 2168, height: 1360 } });
await page.goto(`${base}/admin-vue/login`);
await page.fill('input[type="email"]', email);
await page.fill('input[type="password"]', password);
await page.click('button[type="submit"]');
await page.waitForTimeout(1200);

const problems = [];
for (const p of PAGES) {
  await page.goto(`${base}/admin-vue/${p}`);
  await page.waitForTimeout(1200);

  // 1. геометрия всех полей страницы
  const fields = await page.evaluate(() =>
    [...document.querySelectorAll("main input, main select, main textarea")].map((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        tag: el.tagName,
        type: el.type,
        label: el.getAttribute("aria-label") || el.placeholder || "",
        radius: cs.borderTopLeftRadius,
        height: Math.round(r.height),
        border: cs.borderTopWidth,
      };
    }),
  );
  for (const f of fields) {
    if (f.type === "checkbox" || f.type === "radio") continue;
    if (f.radius !== "9999px") problems.push(`${p}: ${f.tag}[${f.label}] радиус ${f.radius}`);
    if (f.height !== 40) problems.push(`${p}: ${f.tag}[${f.label}] высота ${f.height}px`);
    if (f.border !== "1px") problems.push(`${p}: ${f.tag}[${f.label}] обводка ${f.border}`);
  }

  // 2. каждый календарь: открыть, померить панель, закрыть Esc
  const dateCount = await page.locator("main input[readonly][aria-label]").count();
  for (let i = 0; i < dateCount; i += 1) {
    const trigger = page.locator("main input[readonly][aria-label]").nth(i);
    await trigger.click();
    await page.waitForTimeout(350);
    const panel = await page.evaluate(() => {
      const panelEl =
        document.querySelector('div.fixed[role="dialog"]') ??
        [...document.querySelectorAll('[role="dialog"]')].find((d) => d.className.includes("fixed")) ??
        null;
      if (!panelEl)
        return {
          missing: true,
          bodyKids: [...document.body.children].map((d) => d.tagName + "." + String(d.className).slice(0, 30)),
        };
      const r = panelEl.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight };
    });
    if (!panel || panel.missing) {
      problems.push(`${p}: календарь #${i} не открылся ${panel ? JSON.stringify(panel.bodyKids) : ""}`);
    } else {
      if (panel.w < 280) problems.push(`${p}: календарь #${i} ширина ${Math.round(panel.w)}`);
      if (panel.x < 0 || panel.y < 0 || panel.x + panel.w > panel.vw || panel.y + panel.h > panel.vh)
        problems.push(`${p}: календарь #${i} вне вьюпорта ${JSON.stringify(panel)}`);
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
  }

  // 3. модалка первой строки/создания: поля на всю ширину
  const opener = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("main button")];
    const b =
      btns.find((x) => /создать|добавить/i.test(x.textContent ?? "")) ??
      btns.find((x) => (x.getAttribute("aria-label") ?? "").includes("Правка"));
    if (!b) return null;
    b.click();
    return (b.textContent ?? b.getAttribute("aria-label") ?? "").trim().slice(0, 24);
  });
  if (opener) {
    await page.waitForTimeout(500);
    const modal = await page.evaluate(() => {
      const dialogs = [...document.querySelectorAll('[role="dialog"]')];
      const d = dialogs.find((x) => x.getBoundingClientRect().width > 400);
      if (!d) return null;
      const dr = d.getBoundingClientRect();
      const inner = d.clientWidth - 48;
      const inputs = [...d.querySelectorAll("input:not([type=checkbox]):not([type=radio]), select, textarea")].map((el) => Math.round(el.getBoundingClientRect().width));
      return inputs.filter((w) => w < inner * 0.98).length;
    });
    if (modal === null) problems.push(`${p}: модалка («${opener}») не открылась`);
    else if (modal > 0) problems.push(`${p}: модалка «${opener}»: ${modal} полей уже на 90% ширины`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  console.log(`протыкан: ${p} (поля=${fields.length}, календари=${dateCount}, модалка=${opener ?? "—"})`);
}
await browser.close();
if (problems.length) {
  console.log("АНОМАЛИИ:");
  for (const pr of problems) console.log(" -", pr);
  process.exit(1);
}
console.log("все поля и оверлеи в норме");
