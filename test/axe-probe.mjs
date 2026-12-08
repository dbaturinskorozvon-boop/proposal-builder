// Диагностика гейта: какие узлы axe считает color-contrast и какие радиусы у полей.
import { createRequire } from "node:module";
const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright-core");

const base = process.argv[2] || "http://127.0.0.1:8180";
const [email, password] = (process.env.SHOT_ADMIN ?? "").split(":");
const PAGES = ["dashboard", "report", "journal", "builder"];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 2168, height: 1360 } });
await page.goto(`${base}/admin-vue/login`);
await page.fill('input[type="email"]', email);
await page.fill('input[type="password"]', password);
await page.click('button[type="submit"]');
await page.waitForTimeout(1200);
for (const p of PAGES) {
  await page.goto(`${base}/admin-vue/${p}`);
  await page.waitForTimeout(1500);
  const radii = await page.evaluate(() =>
    [...document.querySelectorAll('main input:not([type="checkbox"]), main select, main textarea')]
      .slice(0, 4)
      .map((el) => {
        const cs = getComputedStyle(el);
        return { tag: el.tagName, type: el.type, cls: el.className.slice(0, 60), radius: cs.borderTopLeftRadius };
      }),
  );
  console.log(`== ${p} radii:`, JSON.stringify(radii));
  await page.addScriptTag({ url: "https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js" });
  const violations = await page.evaluate(async () => {
    const r = await window.axe.run();
    return r.violations
      .filter((v) => v.id === "color-contrast" || v.id === "label")
      .flatMap((v) =>
        v.nodes.slice(0, 20).map((n) => ({
          id: v.id,
          target: n.target.join(" "),
          msg: (n.any[0]?.message || n.all[0]?.message || "").slice(0, 160),
        })),
      );
  });
  console.log(`== ${p} violations:`, JSON.stringify(violations, null, 1));
}
await browser.close();
