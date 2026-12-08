// Скриншоты ролей для docs/screenshots/vue: суперадмин, РОП и менеджер видят свои списки
// разделов — каждый адрес снимается под своей учёткой, чтобы в репозитории лежали именно те
// страницы, которые человек видит в этой роли.
//
//   docker cp test/shoot-roles.mjs browser-playwright:/tmp/shoot-roles.mjs
//   SHOT_ADMIN=a:b SHOT_ROP=c:d SHOT_MANAGER=e:f docker exec -e SHOT_ADMIN -e SHOT_ROP \
//     -e SHOT_MANAGER browser-playwright node /tmp/shoot-roles.mjs <base> /tmp/shots
//
// Пароли — только тестовых учёток на тестовом или боевом стенде с ведома владельца; сюда они
// не записываются, только в env процесса.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire("/usr/local/lib/node_modules/@playwright/mcp/x.js");
const { chromium } = require("playwright-core");

const base = process.argv[2] || "http://127.0.0.1:8180";
const out = process.argv[3] || "/tmp/shots";

const ROLES = [
  {
    name: "superadmin",
    creds: process.env.SHOT_ADMIN ?? "",
    pages: [
      "dashboard",
      "report",
      "managers",
      "special-offers",
      "bonuses",
      "directions",
      "journal",
      "users",
      "settings",
      "builder",
    ],
  },
  {
    name: "rop",
    creds: process.env.SHOT_ROP ?? "",
    pages: ["dashboard", "report", "managers", "special-offers", "bonuses", "journal", "settings", "builder"],
  },
  { name: "manager", creds: process.env.SHOT_MANAGER ?? "", pages: ["dashboard", "report", "builder"] },
];

// по чему видно, что раздел дорисовался (те же смыслы, что в layout_check)
const CONTENT = {
  dashboard: "h1",
  builder: "text=Тарификация в сервисе",
};
// остальные разделы — корневой <section> вида; ждём именно его, а не таблицу (данные могут грузиться)
const sectionReady = (section) => CONTENT[section] ?? "main section";


const login = async (email, password) => {
  const res = await fetch(`${base}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`вход ${email}: ${res.status}`);
  const set = res.headers.getSetCookie?.() ?? [];
  const cookie = set.map((c) => c.split(";")[0]).find((c) => c.startsWith("kp_session="));
  if (!cookie) throw new Error(`вход ${email}: нет cookie сессии`);
  return cookie;
};

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] });
const saved = [];
for (const role of ROLES) {
  if (!role.creds) {
    console.log(`skip ${role.name}: нет учётки в env`);
    continue;
  }
  const [email, password] = role.creds.split(":");
  const cookie = await login(email, password);
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await context.addCookies([{ name: "kp_session", value: cookie.slice("kp_session=".length), url: base }]);
  const page = await context.newPage();
  for (const section of role.pages) {
    await page.goto(`${base}/admin-vue/${section}`);
    const file = `${out}/${role.name}-${section}.jpg`;
    try {
      await page
        .locator(sectionReady(section).includes("text=") ? `text=${sectionReady(section).slice(5)}` : sectionReady(section))
        .first()
        .waitFor({ timeout: 15_000 });
      await page.screenshot({ path: file, fullPage: false });
      saved.push(file);
      console.log(`ok   ${role.name}/${section}`);
    } catch {
      console.log(`FAIL ${role.name}/${section}`);
    }
  }
  await context.close();
}
await browser.close();
console.log(saved.length ? saved.join("\n") : "нет ни одного снимка");
