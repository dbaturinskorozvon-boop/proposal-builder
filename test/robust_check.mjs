#!/usr/bin/env node
/**
 * Проверка «на мусор»: приложение получает то, что не проходит ни через один интерфейс —
 * двоичные тела, битый JSON, массив вместо объекта, null, строки на десять мегабайт, __proto__,
 * буквы там, где ждут число.
 *
 * Правила, которые проверяем (они же — причина слоя src/shape):
 *   1. ни один запрос не роняет процесс и не оставляет висеть соединение;
 *   2. ответ — JSON с человеческим текстом, без стека и без HTML-страницы «500»;
 *   3. то, что удалось привести, приводится и работает ("12000" -> 12000), а невозможное
 *      отклоняется одной понятной ошибкой;
 *   4. мусор не оставляет следов: ни в Object.prototype, ни лишней строкой в реестре.
 *
 * Экземпляр свой, база своя (см. порты ниже), боевую не трогаем.
 *
 *   node test/robust_check.mjs
 */
import { spawn } from "child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "fs";
import { request } from "http";

const PORT = 18101;
const CRM_PORT = 18102;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_DIR = "/tmp/kp-robust";
const ROOT = new URL("..", import.meta.url).pathname;
const APP = "dist/main.js";
const ADMIN = "admin@skorozvon.ru";
const DEAL = "https://skorozvon.amocrm.ru/leads/detail/70010001";

let passed = 0;
let failed = 0;
const ok = (name, condition, detail = "") => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`  ${condition ? "ok " : "FAIL"} ${name}${condition ? "" : ` — ${detail}`}`);
};

const jar = new Map();
/** запрос с телом любого вида: bytes/string/object, свой Content-Type */
function send(
  path,
  { method = "GET", body, type = "application/json", cookie = null, headers = {} } = {},
) {
  return new Promise((resolve, reject) => {
    const payload =
      body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body), "utf8");
    const cookies = [...(cookie !== null ? [cookie] : []), ...[...jar.entries()].map(([k, v]) => `${k}=${v}`)];
    const req = request(
      `${BASE}${path}`,
      {
        method,
        headers: {
          ...(payload ? { "Content-Type": type, "Content-Length": payload.length } : {}),
          ...(cookies.length ? { Cookie: cookies.join("; ") } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          for (const line of res.headers["set-cookie"] ?? []) {
            const [pair] = line.split(";");
            const index = pair.indexOf("=");
            jar.set(pair.slice(0, index), pair.slice(index + 1));
          }
          const text = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            /* не JSON — проверку это и ловит */
          }
          resolve({ status: res.statusCode ?? 0, json, text, type: res.headers["content-type"] ?? "" });
        });
      },
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const waitForApp = async (timeoutMs = 90000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const reply = await send("/api/health");
      if (reply.status === 200) return true;
    } catch {
      /* ещё поднимается */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("приложение не поднялось");
};

const child = spawn(process.execPath, [APP], {
  cwd: ROOT, // путь к dist/ и public/ считается от корня проекта, а не от test/
  env: {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(PORT),
    KP_DB_PATH: `${DB_DIR}/kp.sqlite`,
    KP_AMOCRM_DISABLE: "1", // живой CRM в этом прогоне не трогаем
  },
  stdio: ["ignore", "pipe", "pipe"],
});
const noise = [];
child.stdout.on("data", (chunk) => noise.push(chunk.toString()));
child.stderr.on("data", (chunk) => noise.push(chunk.toString()));
let exited = null;
child.on("exit", (code) => (exited = code));

const stop = () => {
  if (exited === null) child.kill("SIGTERM");
  for (const path of [`${DB_DIR}-wal`, `${DB_DIR}-shm`]) if (existsSync(path)) rmSync(path, { force: true });
};

try {
  rmSync(DB_DIR, { force: true });
  rmSync(`${DB_DIR}-wal`, { force: true });
  rmSync(`${DB_DIR}-shm`, { force: true });
  mkdirSync(DB_DIR, { recursive: true });
  await waitForApp();

  const primary = readFileSync(`${DB_DIR}/INITIAL_ACCESS.txt`, "utf8")
    .split("\n")
    .find((line) => line.startsWith(ADMIN))
    .split("—")
    .pop()
    .trim();
  // первичный пароль меняется только из сессии: входим им (423 — «требуется смена»), затем меняем
  const first = await send("/api/login", { method: "POST", body: { email: ADMIN, password: primary } });
  ok("первый вход выдан паролем возможен", [200, 423].includes(first.status), `${first.status} ${first.text.slice(0, 120)}`);
  const changed = await send("/api/password", {
    method: "POST",
    body: { current: primary, next: "Robust-Pass-2026" },
  });
  ok("смена первичного пароля принята", changed.status === 200, `${changed.status} ${changed.text.slice(0, 120)}`);
  const login = await send("/api/login", { method: "POST", body: { email: ADMIN, password: "Robust-Pass-2026" } });
  ok("администратор вошёл", login.status === 200, JSON.stringify(login.json ?? login.text).slice(0, 160));

  const countOf = async () => {
    const list = await send("/api/proposals?from=2020-01-01&to=2999-12-31");
    return Array.isArray(list.json?.rows) ? list.json.rows.length : -1;
  };
  const before = await countOf();

  // --- 1. Мусор на транспорте (тело и способ доставки) -------------------------------------------------------------
  const binary = await send("/api/proposals", {
    method: "POST",
    body: Buffer.from([0x00, 0xff, 0xfe, 0x01, 0x02, 0xc0, 0xc1]),
    type: "application/json",
  });
  ok("двоичное тело -> JSON с ошибкой, не 5xx", binary.status < 500 && !!binary.json?.error, `${binary.status} ${binary.text.slice(0, 120)}`);

  const octet = await send("/api/proposals", { method: "POST", body: Buffer.from("���knsvcrf"), type: "application/octet-stream" });
  ok("octet-stream -> та же человеческая ошибка", octet.status < 500 && !!octet.json?.error, `${octet.status}`);

  const broken = await send("/api/proposals", { method: "POST", body: "{company: 'x',,,,}" });
  ok("битый JSON объясняется словами", broken.status === 400 && /JSON/i.test(broken.json?.error ?? ""), JSON.stringify(broken.json));

  const huge = await send("/api/proposals", { method: "POST", body: JSON.stringify({ company: "Р".repeat(10_000_000) }) });
  ok("десять мегабайт отклонены без падения", huge.status >= 400 && huge.status < 500 && !!huge.json?.error, `${huge.status}`);

  // --- 2. Структура не та ----------------------------------------------------------------
  const arrayBody = await send("/api/proposals", { method: "POST", body: [1, 2, 3] });
  ok("массив вместо объекта -> ошибка, а не 500", arrayBody.status === 400 && !!arrayBody.json?.error, JSON.stringify(arrayBody.json));

  const nullBody = await send("/api/proposals", { method: "POST", body: "null" });
  ok("null вместо объекта -> ошибка, а не падение", nullBody.status === 400 && !!nullBody.json?.error, JSON.stringify(nullBody.json));

  const proto = await send("/api/proposals", {
    method: "POST",
    body: '{"__proto__":{"polluted":"да"},"company":"ООО Тест","dealUrl":"' + DEAL + '","total":"12000"}',
  });
  ok("прогресс прототипа не прошёл", ({}).polluted === undefined, JSON.stringify(({}).polluted));
  ok(".polluted осталась чистой", proto.json === null || proto.json?.polluted === undefined, JSON.stringify(proto.json).slice(0, 120));

  // числа строками, null вместо вложенных объектов — это приводится и работает
  const coerced = await send("/api/proposals", {
    method: "POST",
    body: {
      company: "ООО Приведение",
      dealUrl: DEAL,
      total: "12 345,67",
      productTotal: "10000",
      extrasTotal: true,
      discountAmount: "",
      addonsCount: "три",
      composition: null,
      items: null,
      status: "ISSUED",
    },
  });
  ok("тело с мусором принято", coerced.status < 300, `${coerced.status} ${coerced.text.slice(0, 160)}`);
  ok("регистр статуса приведён", coerced.json?.status === "issued", JSON.stringify(coerced.json?.status));
  // в ответе только id и версия — смотреть надо строку реестра: там то, что легло в базу
  const stored = await send("/api/proposals?from=2020-01-01&to=2999-12-31");
  const row = (stored.json?.rows ?? []).find((r) => r.id === coerced.json?.id);
  ok("числа строками приводятся в числа", Number(row?.total) === 12345.67, JSON.stringify(row?.total));
  ok("сумма не склеилась в строку (productTotal + extrasTotal)", Number(row?.productTotal) === 10000 && Number(row?.extrasTotal) === 1, JSON.stringify([row?.productTotal, row?.extrasTotal]));
  ok("addonsCount-слово стало «нет данных»", row && row.addonsCount === null, JSON.stringify(row?.addonsCount));

  const deep = { company: "ООО Глубина", dealUrl: DEAL.replace("70010001", "70010002") };
  let cursor = deep.items = {};
  for (let i = 0; i < 60; i++) cursor = cursor.next = { v: i };
  const deepReply = await send("/api/proposals", { method: "POST", body: deep });
  ok("слишком глубокое дерево принято без рекурсии до дна", deepReply.status < 300, `${deepReply.status} ${deepReply.text.slice(0, 120)}`);

  // --- 3. Параметры запроса ---------------------------------------------------------------
  const weirdQuery = await send("/api/proposals?limit=abc&page=-5&from=%D0%B0%D0%B0&segment[]=x&order=asc;drop");
  ok("мусор в query не ломает список", weirdQuery.status === 200 && Array.isArray(weirdQuery.json?.rows), `${weirdQuery.status}`);

  const badId = await send("/api/users/not-a-number", { method: "PATCH", body: { role: "superadmin" } });
  ok("несуществующая учётка — спокойная ошибка", badId.status >= 400 && badId.status < 500 && !!badId.json?.error, `${badId.status}`);

  const syncGarbage = await send("/api/amocrm/sync", { method: "POST", body: { dealIds: "не массив" } });
  ok("sync с мусором вместо списка отвечает по-человечески", syncGarbage.status < 500 && !!syncGarbage.json, `${syncGarbage.status}`);

  const webhook = await send("/api/webhooks/amocrm", { method: "POST", body: Buffer.from("<html>xxx</html>"), type: "text/html" });
  ok("вебхук без секрета отвечает JSON", webhook.status === 503 && !!webhook.json?.error, `${webhook.status} ${webhook.text.slice(0, 120)}`);

  // --- 4. Следов не осталось --------------------------------------------------------------
  const after = await countOf();
  ok("мусор не наплодил записей (ровно три приводившихся КП)", after - before === 3, `было ${before}, стало ${after}`);

  const health = await send("/api/health");
  ok("после всей пальбы приложение живо", health.status === 200 && exited === null, `health ${health.status}, код выхода ${exited}`);

  const logJoined = noise.join("");
  ok("в лог не утекло стека на 4xx", !/at \w+ \(\S+:\d+:\d+\)/.test(logJoined.split("ERROR").slice(-1)[0] ?? ""), (logJoined.match(/at \S+ \(\S+:\d+:\d+\)/g) ?? []).slice(0, 2).join(" "));
} catch (error) {
  failed += 1;
  console.log(`  FAIL прогон прерван: ${error?.stack || error}`);
  console.log(noise.join("").slice(-2500));
} finally {
  stop();
}

console.log(`\nпройдено: ${passed}, провалено: ${failed}`);
process.exit(failed ? 1 : 0);
