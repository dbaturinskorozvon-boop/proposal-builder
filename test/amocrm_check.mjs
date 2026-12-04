// Проверка интеграции с amoCRM без живой CRM: поднимает фейковый amoCRM на localhost и экземпляр
// приложения, которое настроено на этот фейк. Живой skorozvon.amocrm.ru здесь не трогаем никак:
// KP_AMOCRM_BASE_URL подменяет адрес, а без KP_AMOCRM_ENABLED модуль вообще не делает запросов.
//
//   node amocrm_check.mjs
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";

const DIR = "/tmp/kp-amocrm-check";
const APP_PORT = Number(process.env.APP_PORT || 18098);
const CRM_PORT = Number(process.env.CRM_PORT || 18099);
// второй экземпляр — «без знамени»: свой порт, чтобы не столкнуть его с подставным CRM
const OFF_PORT = Number(process.env.OFF_PORT || 18100);
const app = `http://127.0.0.1:${APP_PORT}`;

let passed = 0;
const fails = [];
const ok = (name, condition, detail = "") => {
  if (condition) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    fails.push(`${name}${detail ? ` — ${detail}` : ""}`);
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
};

/** что отдаёт «CRM»: три сделки, у одной нет ни этапа, ни цены, четвёртой нет вовсе */
const STAGES = [
  { id: 10, name: "Отправлено КП" },
  { id: 11, name: "Оплачено", is_won: true },
  { id: 12, name: "Отказ", is_lost: 1 },
];
const DEALS = {
  555001: { id: 555001, price: 25000, pipeline_id: 1, status_id: 11, responsible_user_id: 5, updated_at: 1700000000, custom_fields_values: [{ field_id: 1, field_name: "Сфера", values: [{ value: "Интернет-магазин" }] }], _embedded: { tags: [{ name: "кор2" }] } },
  555002: { id: 555002, price: 0, pipeline_id: 1, status_id: 10, responsible_user_id: 5, updated_at: 1700000100, _embedded: { tags: [] } },
  555003: { id: 555003, price: 900, pipeline_id: 1, status_id: 12, responsible_user_id: 5, updated_at: 1700000200, _embedded: { tags: [] } },
};

const seen = [];
const crm = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${CRM_PORT}`);
  seen.push({ path: url.pathname, auth: req.headers.authorization || "" });
  const json = (body) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === "/api/v4/account") return json({ name: "Тестовый аккаунт", id: 1 });
  if (url.pathname === "/api/v4/leads/pipelines") return json({ _embedded: { pipelines: [{ id: 1, name: "Воронка продаж" }] } });
  if (/^\/api\/v4\/leads\/pipelines\/\d+\/statuses$/.test(url.pathname)) return json({ _embedded: { statuses: STAGES } });
  if (url.pathname === "/api/v4/users") return json({ _embedded: { users: [{ id: 5, name: "Анна", last_name: "Смирнова" }] } });
  if (url.pathname === "/api/v4/leads") {
    const ids = [...url.searchParams.entries()].filter(([k]) => k.startsWith("filter[id]")).map(([, v]) => v);
    return json({ _embedded: { leads: ids.map((id) => DEALS[id]).filter(Boolean) } });
  }
  res.writeHead(404).end("{}");
});
await new Promise((resolve) => crm.listen(CRM_PORT, "127.0.0.1", resolve));

rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });

const child = spawn("node", ["dist/main.js"], {
  cwd: new URL("..", import.meta.url).pathname,
  env: {
    ...process.env,
    KP_DB_PATH: `${DIR}/kp.sqlite`,
    PORT: String(APP_PORT),
    KP_AMOCRM_ENABLED: "1",
    KP_AMOCRM_BASE_URL: `http://127.0.0.1:${CRM_PORT}`,
    KP_AMOCRM_SUBDOMAIN: "skorozvon.amocrm.ru",
    KP_AMOCRM_ACCESS_TOKEN: "test-token",
    KP_AMOCRM_WEBHOOK_SECRET: "wh-test-secret",
  },
  stdio: ["ignore", "ignore", "inherit"],
});

const stop = () => {
  child.kill("SIGTERM");
  crm.close();
};
process.on("exit", stop);

for (let i = 0; i < 60; i++) {
  const healthy = await fetch(`${app}/api/health`).then((r) => r.ok).catch(() => false);
  if (healthy) break;
  await new Promise((resolve) => setTimeout(resolve, 500));
}

/** куки держим по именам: смена пароля выпускает новую сессию, старая уже недействительна */
const jar = new Map();
const call = async (path, options = {}) => {
  const response = await fetch(`${app}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
    },
  });
  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const [name, ...rest] = pair.split("=");
    jar.set(name.trim(), rest.join("="));
  }
  return { status: response.status, body: await response.json().catch(() => null) };
};

const access = readFileSync(`${DIR}/INITIAL_ACCESS.txt`, "utf8");
const adminPassword = access.match(/^admin@skorozvon\.ru — (\S+)$/m)[1];
const login = await call("/api/login", { method: "POST", body: JSON.stringify({ email: "admin@skorozvon.ru", password: adminPassword }) });
ok("вход администратора", login.status === 200 && login.body?.mustChangePassword === true);
await call("/api/password", { method: "POST", body: JSON.stringify({ current: adminPassword, next: "Amocrm-Test-2026" }) });
await call("/api/login", { method: "POST", body: JSON.stringify({ email: "admin@skorozvon.ru", password: "Amocrm-Test-2026" }) });

const status = await call("/api/amocrm/status");
ok("раздел видит CRM как доступный", status.body?.enabled === true && status.body?.account === "Тестовый аккаунт", JSON.stringify(status.body));
ok("ключ уходит в CRM как Bearer", seen.some((r) => r.auth === "Bearer test-token"));

const created = await call("/api/proposals", {
  method: "POST",
  body: JSON.stringify({
    company: "CRM-test ООО Ромашка (проверка amoCRM)",
    proposalType: "skorozvon",
    dealUrl: "https://skorozvon.amocrm.ru/leads/detail/555001",
    total: 26100,
    productTotal: 21000,
    extrasTotal: 5100,
    status: "issued",
  }),
});
ok("КП записано", created.status === 201, JSON.stringify(created.body));

const synced = await call("/api/proposals/sync-deals", { method: "POST", body: JSON.stringify({}) });
ok("обмен с CRM прошёл", synced.body?.enabled === true && synced.body?.updated === 1, JSON.stringify(synced.body));

const list = await call("/api/proposals?limit=10");
const row = (list.body?.rows || []).find((r) => r.company.includes("Romashka") || r.company.includes("Ромашка"));
const deal = row?.deal;
ok("строка реестра получила сделку", !!deal, JSON.stringify(row?.deal));
ok("этап подписан именем, а не числом", deal?.stage === "Оплачено" && deal?.pipeline === "Воронка продаж", JSON.stringify(deal));
ok("исход — оплачено", deal?.outcome === "paid", String(deal?.outcome));
ok("сумма сделки и расхождение с КП", deal?.price === 25000 && deal?.diff === -1100, JSON.stringify({ price: deal?.price, diff: deal?.diff }));
ok("ответственный и отрасль подтянуты", deal?.responsible === "Смирнова Анна" && deal?.sector === "Интернет-магазин", JSON.stringify({ r: deal?.responsible, s: deal?.sector }));

// вторая сделка: этап «в работе», и третья — «отказ»; четвёртой в CRM нет
for (const [id, total, outcome] of [[555002, 1000, "in_work"], [555003, 900, "refused"]]) {
  await call("/api/proposals", {
    method: "POST",
    body: JSON.stringify({ company: `CRM-test Проверка этапа ${id}`, proposalType: "skorozvon", dealUrl: `https://skorozvon.amocrm.ru/leads/detail/${id}`, total, status: "issued" }),
  });
}
const created_missing = await call("/api/proposals", {
  method: "POST",
  body: JSON.stringify({ company: "CRM-test Сделки нет в CRM", proposalType: "skorozvon", dealUrl: "https://skorozvon.amocrm.ru/leads/detail/555999", total: 100, status: "issued" }),
});
ok("КП на несуществующую сделку принято", created_missing.status === 201);

const synced2 = await call("/api/proposals/sync-deals", { method: "POST", body: JSON.stringify({}) });
ok("несколько сделок за один обмен", synced2.body?.updated === 3 && synced2.body?.missing === 1, JSON.stringify(synced2.body));

const stats = (await call("/api/stats?company=CRM-test")).body.totals;
ok("конверсия по четырём сделкам", stats.paidDeals === 1 && stats.conversionPercent === 25);
ok("сравниваются суммы одних и тех же оплаченных сделок", stats.paidAmount === 25000 && stats.paidProposalAmount === 26100);
const list2 = await call("/api/proposals?limit=20");
const byCompany = (part) => (list2.body?.rows || []).find((r) => r.company.includes(part))?.deal;
ok("этап «в работе» не считается оплатой", byCompany("555002")?.outcome === "in_work", JSON.stringify(byCompany("555002")));
ok("провальный этап — отказ", byCompany("555003")?.outcome === "refused", JSON.stringify(byCompany("555003")));
ok("сделки нет — причина в строке", (byCompany("Сделки нет") || {}).error === "сделка не найдена в amoCRM", JSON.stringify(byCompany("Сделки нет")));

// вебхук: без секрета дверь закрыта, с секретом — обновление конкретной сделки
const hookNoSecret = await call("/api/webhooks/amocrm", { method: "POST", body: JSON.stringify({ type: "lead", entity_id: 555001 }) });
ok("вебхук без секрета не принимается", hookNoSecret.status === 503, String(hookNoSecret.status));

const beforeHook = seen.length;
const hookResponse = await fetch(`${app}/api/webhooks/amocrm`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-kp-webhook-secret": "wh-test-secret" },
  body: JSON.stringify({ type: "lead", entity_id: 555002 }),
});
const hookBody = await hookResponse.json().catch(() => null);
ok("вебхук принят", hookResponse.status === 200, String(hookResponse.status));
ok("событие заставило сходить в CRM за сделкой", seen.length > beforeHook && hookBody?.updated === 1, JSON.stringify(hookBody));

const hookUnknown = await fetch(`${app}/api/webhooks/amocrm`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-kp-webhook-secret": "wh-test-secret" },
  body: JSON.stringify({ type: "contact", entity_id: 777 }),
});
ok("чужое событие игнорируется, но не злит CRM", hookUnknown.status === 200 && (await hookUnknown.json()).ignored === true);

// выключенный модуль: ни одного запроса в CRM и честный ответ «недоступно»
const before = seen.length;
mkdirSync(`${DIR}/off`, { recursive: true });
const off = spawn("node", ["dist/main.js"], {
  cwd: new URL("..", import.meta.url).pathname,
  // KP_AMOCRM_ENABLED=0 явно: рядом лежит .env с включённым модулем (для отладки), а dotenv
  // существующих переменных не перекрывает — так экземпляр гарантированно выключен
  env: {
    ...process.env,
    KP_AMOCRM_ENABLED: "0",
    KP_DB_PATH: `${DIR}/off/kp.sqlite`,
    PORT: String(OFF_PORT),
    KP_AMOCRM_BASE_URL: `http://127.0.0.1:${CRM_PORT}`,
    KP_AMOCRM_ACCESS_TOKEN: "test-token",
  },
  stdio: ["ignore", "ignore", "inherit"],
});
const offBase = `http://127.0.0.1:${OFF_PORT}`;
for (let i = 0; i < 60; i++) {
  const healthy = await fetch(`${offBase}/api/health`).then((r) => r.ok).catch(() => false);
  if (healthy) break;
  await new Promise((resolve) => setTimeout(resolve, 500));
}
const offAccess = readFileSync(`${DIR}/off/INITIAL_ACCESS.txt`, "utf8");
const offPassword = offAccess.match(/^admin@skorozvon\.ru — (\S+)$/m)[1];
const offLogin = await fetch(`${offBase}/api/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: "admin@skorozvon.ru", password: offPassword }),
});
const offCookie = (offLogin.headers.getSetCookie()[0] || "").split(";")[0];
await fetch(`${offBase}/api/password`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: offCookie },
  body: JSON.stringify({ current: offPassword, next: "Off-Test-2026" }),
});
const offRelogin = await fetch(`${offBase}/api/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: "admin@skorozvon.ru", password: "Off-Test-2026" }),
});
const offJar = (offRelogin.headers.getSetCookie()[0] || "").split(";")[0];
const offStatus = await fetch(`${offBase}/api/amocrm/status`, { headers: { Cookie: offJar } }).then((r) => r.json());
ok("без знамени ENABLED модуль слепой", offStatus.enabled === false, JSON.stringify(offStatus));
const offSync = await fetch(`${offBase}/api/amocrm/sync`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: offJar },
  body: JSON.stringify({ dealIds: ["555001"] }),
});
ok("выключенный модуль ничего не делает", (await offSync.json()).updated === 0);
off.kill("SIGTERM");
await new Promise((resolve) => setTimeout(resolve, 500));
ok("выключенный модуль не сходил в CRM ни разу", seen.length === before, `новых запросов: ${seen.length - before}`);

ok("запросы уходили только в подставной CRM", seen.every((r) => r.path.startsWith("/api/v4/")), String(seen.length));
const journal = await call("/api/audit?limit=50");
ok("журнал пополнился записью об обмене", (journal.body?.rows || []).some((e) => e.action === "amocrm.sync_visible"), JSON.stringify((journal.body?.rows || []).slice(0, 3).map((e) => e.action)));

writeFileSync(`${DIR}/requests.json`, JSON.stringify(seen, null, 2));
stop();
await new Promise((resolve) => setTimeout(resolve, 300));

console.log(`\nпройдено: ${passed}, провалено: ${fails.length}`);
for (const f of fails) console.log(`  FAIL ${f}`);
process.exit(fails.length ? 1 : 0);
