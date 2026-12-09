/**
 * Приёмка API конструктора КП — раздел 3 ТЗ (права, реестр, метрики, справочник, журнал).
 *
 * Идёт против поднятого kp-api на ОТДЕЛЬНОЙ тестовой базе, боевую не трогает:
 *
 *     cd ../tests && ./run-instance.sh && ./acceptance.sh
 *
 * или вручную (первичный пароль читается из файла доступов экземпляра):
 *
 *     BASE=http://127.0.0.1:18082 ACCESS_FILE=/tmp/kp-accept/INITIAL_ACCESS.txt npm run test:acceptance
 *
 * Выход 0 — все проверки пройдены. Расчёты конструктора (`app.js`) этот тест не меняет.
 * Проверки копят результат и печатают построчно: первая же неудача не должна обрывать прогон,
 * иначе половины картины не увидеть.
 */
import { readFileSync } from "fs";

const BASE = process.env.BASE || "http://127.0.0.1:18082";
const ADMIN = process.env.ADMIN_EMAIL || "admin@skorozvon.ru";
const ACCESS_FILE = process.env.ACCESS_FILE || "/tmp/kp-accept/INITIAL_ACCESS.txt";
const MANAGER_ID = process.env.MANAGER_ID || "5";
const ROP_EMAIL = "rop.discovery@skorozvon.ru"; // учётка из сида, пароль известный из старого кода
const ROP_PASSWORD = "rop12345";

const pad = (n: number) => String(n).padStart(2, "0");
const today = new Date();
const STAMP = `${pad(today.getHours())}${pad(today.getMinutes())}${pad(today.getSeconds())}`;
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const FRM = `${today.getFullYear()}-01-01`;
const tomorrow = new Date(today.getTime() + 86400000);
const TO = iso(tomorrow);
const WINDOW = `from=${FRM}&to=${TO}`;

const adminPassword = (): string => {
  const line = readFileSync(ACCESS_FILE, "utf8")
    .split("\n")
    .find((l) => l.startsWith(ADMIN));
  if (!line) throw new Error(`нет строки ${ADMIN} в ${ACCESS_FILE}`);
  return line.split("—").pop()!.trim();
};

type Jar = Record<string, string>;
type Reply = { status: number; body: Buffer; headers: Headers };

let passed = 0;
let failed = 0;
const failures: string[] = [];

/** jar — cookie-хранилище сессии; пустой объект без ключей — запрос без входа */
async function call(method: string, path: string, payload?: unknown, jar?: Jar): Promise<Reply> {
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: string | undefined;
  if (payload !== undefined) {
    body = JSON.stringify(payload);
    headers["Content-Type"] = "application/json";
  }
  if (jar && Object.keys(jar).length)
    headers.Cookie = Object.entries(jar)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");

  let response: Response;
  try {
    response = await fetch(BASE + path, { method, headers, body });
  } catch {
    return { status: 0, body: Buffer.alloc(0), headers: new Headers() };
  }
  if (jar) {
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      if (value) jar[name] = value;
      else delete jar[name];
    }
  }
  return { status: response.status, body: Buffer.from(await response.arrayBuffer()), headers: response.headers };
}

async function jsonCall<T = any>(
  method: string,
  path: string,
  payload?: unknown,
  jar?: Jar,
): Promise<{ status: number; json: T | null; raw: Buffer }> {
  const reply = await call(method, path, payload, jar);
  let parsed: T | null = null;
  try {
    parsed = JSON.parse(reply.body.toString("utf8")) as T;
  } catch {
    parsed = null;
  }
  return { status: reply.status, json: parsed, raw: reply.body };
}

function check(name: string, expected: unknown, actual: unknown): void {
  if (JSON.stringify(expected) === JSON.stringify(actual)) {
    passed += 1;
    console.log(`ok   ${name}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`FAIL ${name}: ожидали ${JSON.stringify(expected)}, получили ${JSON.stringify(actual)}`);
  }
}

/** проверка кода ответа; возвращает разобранный JSON, чтобы дальше сравнивать содержимое */
async function statusIs<T = any>(
  name: string,
  expected: number,
  method: string,
  path: string,
  payload?: unknown,
  jar?: Jar,
): Promise<T | null> {
  const { status, json } = await jsonCall<T>(method, path, payload, jar);
  check(name, expected, status);
  return json;
}

const note = (text: string) => console.log(`     · ${text}`);
const cents = (value: number) => Math.round(value * 100) / 100;
const text = (buffer: Buffer) => buffer.toString("utf8").replace(/^\uFEFF/, "");

console.log(`=== приёмка ${BASE} ===`);

async function main(): Promise<void> {
  const ADMIN_PASS = process.env.ADMIN_PASS || adminPassword();

  console.log("\n--- вход и анонимный доступ ---");
  await statusIs("реестр без входа закрыт", 401, "GET", "/api/proposals");
  await statusIs("список пользователей без входа", 401, "GET", "/api/users");
  await statusIs("журнал без входа", 401, "GET", "/api/audit");
  await statusIs("метрики без входа", 401, "GET", `/api/stats?${WINDOW}`);
  await statusIs("CSV без входа", 401, "GET", `/api/export/proposals.csv?${WINDOW}`);
  await statusIs("data.json через API без входа", 401, "GET", "/api/doc/data.json");
  await statusIs("несуществующий маршрут", 404, "DELETE", "/api/users");
  await statusIs("неверный пароль", 401, "POST", "/api/login", { email: ADMIN, password: "ne-parol-voobshche" }, {});

  const admin: Jar = {};
  await statusIs("вход суперадмина", 200, "POST", "/api/login", { email: ADMIN, password: ADMIN_PASS }, admin);
  const meFirst = await statusIs<any>("/me после входа", 200, "GET", "/api/me", undefined, admin);
  check("выпущенный пароль требует смены", true, !!meFirst?.mustChangePassword);
  check("до смены пароля в реестр не пускает", 423, (await call("GET", "/api/proposals", undefined, admin)).status);

  const ADMIN_NEW = `Acc-${STAMP}-admin`;
  await statusIs(
    "смена выпущенного пароля",
    200,
    "POST",
    "/api/password",
    { current: ADMIN_PASS, next: ADMIN_NEW },
    admin,
  );
  for (const key of Object.keys(admin)) delete admin[key];
  await statusIs(
    "выпущенный пароль больше не подходит",
    401,
    "POST",
    "/api/login",
    { email: ADMIN, password: ADMIN_PASS },
    {},
  );
  await statusIs("вход со своим паролем", 200, "POST", "/api/login", { email: ADMIN, password: ADMIN_NEW }, admin);
  const meAfter = await statusIs<any>("/me после смены", 200, "GET", "/api/me", undefined, admin);
  check("роль из /api/me", "superadmin", meAfter?.role);
  check("требования смены больше нет", false, !!meAfter?.mustChangePassword);

  console.log("\n--- учётки: создание, пароль, деактивация, блокировка (ТЗ 3.2) ---");
  const usersList = await statusIs<any>("список пользователей", 200, "GET", "/api/users", undefined, admin);
  const usersBefore = usersList.rows.length;
  const emailMgr = `tester.${STAMP}@skorozvon.ru`;
  const passwordMgr = "Tester-2026-pass";
  const created = await statusIs<any>(
    "создание менеджера",
    201,
    "POST",
    "/api/users",
    {
      email: emailMgr,
      full_name: "Тест Приёмка",
      role: "manager",
      password: passwordMgr,
      managerId: MANAGER_ID,
    },
    admin,
  );
  const managerIdNew = created?.id;
  await statusIs(
    "второй раз тот же email",
    400,
    "POST",
    "/api/users",
    { email: emailMgr, full_name: "дубль", role: "manager", password: passwordMgr },
    admin,
  );
  await statusIs(
    "пароль короче 8 символов",
    400,
    "POST",
    "/api/users",
    { email: `short.${STAMP}@skorozvon.ru`, full_name: "короткий", role: "manager", password: "abc" },
    admin,
  );
  await statusIs(
    "непохожий email",
    400,
    "POST",
    "/api/users",
    { email: "ne-email", full_name: "почта", role: "manager", password: passwordMgr },
    admin,
  );

  const manager: Jar = {};
  await statusIs(
    "вход созданного менеджера",
    200,
    "POST",
    "/api/login",
    { email: emailMgr, password: passwordMgr },
    manager,
  );
  await statusIs("менеджер: свой список пользователей", 403, "GET", "/api/users", undefined, manager);
  await statusIs("менеджер: журнал", 403, "GET", "/api/audit", undefined, manager);
  await statusIs(
    "менеджер: создать пользователя",
    403,
    "POST",
    "/api/users",
    { email: "hos@skorozvon.ru", full_name: "х", role: "manager", password: passwordMgr },
    manager,
  );
  await statusIs(
    "менеджер: сохранить справочник",
    403,
    "PUT",
    "/api/doc/data.json",
    { sha: "x", content: "e30=" },
    manager,
  );
  await statusIs("менеджер: дать себе пароль", 403, "POST", `/api/users/${managerIdNew}/password`, {}, manager);
  await statusIs("менеджер: метрики со своими цифрами", 200, "GET", `/api/stats?${WINDOW}`, undefined, manager);
  await statusIs("смену пароля видит только суперадмин", 403, "POST", "/api/users/1/password", {}, manager);

  const rop: Jar = {};
  await statusIs("вход РОПа", 200, "POST", "/api/login", { email: ROP_EMAIL, password: ROP_PASSWORD }, rop);
  const ROP_NEW = `Acc-${STAMP}-rop`;
  await statusIs(
    "РОП меняет пароль из старого кода",
    200,
    "POST",
    "/api/password",
    { current: ROP_PASSWORD, next: ROP_NEW },
    rop,
  );
  for (const key of Object.keys(rop)) delete rop[key];
  await statusIs("вход РОПа со своим паролем", 200, "POST", "/api/login", { email: ROP_EMAIL, password: ROP_NEW }, rop);
  await statusIs("РОПу чужие пользователи не видны", 403, "GET", "/api/users", undefined, rop);

  console.log("\n--- каждая генерация КП попадает в реестр, повтор = версия (ТЗ 3.5) ---");
  const company = `ООО Приёмка ${STAMP}`;
  // номер сделки выводим из штампа прогона: прошлые прогоны не должны создавать видимость дубля
  const dealUrl = `https://skorozvon.amocrm.ru/leads/detail/9${STAMP.replace(/[^0-9]/g, "")}`;
  /** ссылка на сделку обязательна (ТЗ 3.3): без неё конструктор КП не отдаёт */
  const proposal = (extra: Record<string, unknown> = {}) => ({
    company,
    managerId: MANAGER_ID,
    managerName: "Тест Приёмка",
    proposalType: "skorozvon",
    dealUrl,
    productTotal: 100000,
    extrasTotal: 25000,
    total: 122500,
    discountAmount: 2500,
    ...extra,
  });

  const first = await statusIs<any>(
    "менеджер записал КП",
    201,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-1` }),
    manager,
  );
  const second = await statusIs<any>(
    "та же сделка второй раз",
    201,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-2`, total: 115000, productTotal: 90000, extrasTotal: 30000 }),
    manager,
  );
  check("версия второй записи", 2, second?.version);
  await statusIs(
    "КП с другой сделкой записано",
    201,
    "POST",
    "/api/proposals",
    proposal({
      id: `acc-${STAMP}-3`,
      company: `ООО Сделка ${STAMP}`,
      dealUrl: "https://skorozvon.amocrm.ru/leads/detail/987654",
    }),
    manager,
  );
  const byDeal = await statusIs<any>(
    "запись видна фильтру по сделке",
    200,
    "GET",
    "/api/proposals?dealId=987654",
    undefined,
    admin,
  );
  check("ссылка распознана, id сделки сохранён", "987654", String(byDeal.rows[0].dealId));
  const family = (
    await statusIs<any>(
      "поиск по компании",
      200,
      "GET",
      `/api/proposals?company=${encodeURIComponent(company)}`,
      undefined,
      admin,
    )
  ).rows;
  check("в реестре обе версии компании", 2, family.length);
  check("последняя ровно одна", 1, family.filter((r: any) => r.isLatest).length);
  check("последняя — вторая", second?.id, family.find((r: any) => r.isLatest)?.id);
  check("старая версия помечена не последней", false, family.find((r: any) => r.id === first?.id)?.isLatest);
  const single = (await statusIs<any>("запись по её id", 200, "GET", `/api/proposals?id=${first.id}`, undefined, admin))
    .rows;
  check("фильтр по id отдаёт одну запись", 1, single.length);
  check(
    "фильтр по несуществующему id — пусто",
    0,
    (await statusIs<any>("несуществующий id", 200, "GET", "/api/proposals?id=net-takogo", undefined, admin)).rows
      .length,
  );
  await statusIs(
    "пустая компания отклонена",
    400,
    "POST",
    "/api/proposals",
    proposal({ company: "", id: `acc-${STAMP}-empty` }),
    manager,
  );

  console.log("\n--- ссылка на сделку обязательна, чужой дубль закрыт (ТЗ 3.3) ---");
  await statusIs(
    "без ссылки на сделку КП не записывается",
    400,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-nolink`, dealUrl: undefined }),
    manager,
  );
  await statusIs(
    "ссылка чужого домена отклонена",
    400,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-badhost`, dealUrl: "https://example.com/leads/detail/987654" }),
    manager,
  );
  await statusIs(
    "ссылка без номера сделки отклонена",
    400,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-noid`, dealUrl: "https://skorozvon.amocrm.ru/leads" }),
    manager,
  );
  await statusIs("без входа в реестр нельзя", 401, "POST", "/api/proposals", proposal({ id: `acc-${STAMP}-anon` }), {});

  // сделка, по которой КП уже выставил другой менеджер: второй автор её не перекроет
  const takenDeal = "https://skorozvon.amocrm.ru/leads/detail/777001";
  await statusIs(
    "КП по свободной сделке записан",
    201,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-taken`, managerId: "9002", managerName: "Другой менеджер", dealUrl: takenDeal }),
    admin,
  );
  await statusIs(
    "чужую сделку менеджер перекрыть не может",
    409,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-clash`, dealUrl: takenDeal }),
    manager,
  );
  await statusIs(
    "менеджер не обходит дубль флагом",
    409,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-clash2`, dealUrl: takenDeal, allowDuplicate: true }),
    manager,
  );
  const overridden = await statusIs<any>(
    "администратор выставить вопреки может",
    201,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-override`, dealUrl: takenDeal, allowDuplicate: true }),
    admin,
  );
  check("обход записан второй версией той же сделки", 2, overridden?.version);

  // автор строки — сессия, а не то, что приехало в теле: менеджер не припишет КП другому
  const forged = await statusIs<any>(
    "менеджер записан по своей учётке",
    201,
    "POST",
    "/api/proposals",
    proposal({
      id: `acc-${STAMP}-forged`,
      managerId: "9002",
      managerName: "Чужая фамилия",
      dealUrl: `https://skorozvon.amocrm.ru/leads/detail/888001`,
    }),
    manager,
  );
  const forgedRow = (
    await statusIs<any>("запись видна в реестре", 200, "GET", `/api/proposals?id=${forged.id}`, undefined, admin)
  ).rows[0];
  check("автором стал сам менеджер", MANAGER_ID, String(forgedRow.managerId));
  check("фамилия взята из учётки", "Тест Приёмка", forgedRow.managerName);
  check("направления записаны со слов учётки", true, Array.isArray(forgedRow.managerDepartments));
  check("версия прайса записана", true, Boolean(forgedRow.priceVersion));
  await statusIs(
    "черновик сохраняется",
    201,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-4`, status: "draft" }),
    manager,
  );

  console.log("\n--- состав КП и снимок РОПа (ТЗ 3.4, 3.6) ---");
  const withItems = await statusIs<any>(
    "КП с составом записано",
    201,
    "POST",
    "/api/proposals",
    proposal({
      id: `acc-${STAMP}-items`,
      items: [
        {
          ref: "operatorLicense.pro",
          name: "Лицензия «Профессиональный» × 3 оператора (3 мес)",
          category: "product",
          monthly: 8700,
          oneTime: 0,
          qty: 3,
          periodMonths: 3,
        },
        {
          ref: "telephony.md_basic",
          name: "Модуль дозвона: базовый",
          category: "product",
          monthly: 3500,
          oneTime: 0,
          qty: 1,
          periodMonths: 3,
        },
        {
          ref: "feature.auto_redial",
          name: "Автоперезвон по пропущенным",
          category: "addon",
          monthly: 1000,
          oneTime: 0,
          qty: 1,
          periodMonths: 3,
        },
      ],
    }),
    manager,
  );
  const itemsRow = (
    await statusIs<any>(
      "строка с составом в реестре",
      200,
      "GET",
      `/api/proposals?id=${withItems.id}`,
      undefined,
      admin,
    )
  ).rows[0];
  check("число допов выведено из состава", 1, itemsRow.addonsCount);
  check(
    "состав — имена позиций",
    ["Лицензия «Профессиональный» × 3 оператора (3 мес)", "Модуль дозвона: базовый", "Автоперезвон по пропущенным"],
    itemsRow.composition,
  );
  check("снимок РОПа отдела на момент создания", ["РОП КОР-2"], itemsRow.ropSnapshot);
  check("ссылка на сделку в строке реестра", true, Boolean(itemsRow.dealUrl));
  const junkItems = await statusIs<any>(
    "мусор в составе не ломает запись",
    201,
    "POST",
    "/api/proposals",
    proposal({ id: `acc-${STAMP}-junkitems`, items: "состав" }),
    manager,
  );
  const junkRow = (
    await statusIs<any>("строка с мусором в реестре", 200, "GET", `/api/proposals?id=${junkItems.id}`, undefined, admin)
  ).rows[0];
  check("состав не выдуман", null, junkRow.composition);
  check("допы не выдуманы", null, junkRow.addonsCount);

  console.log("\n--- серверный пересчёт сумм по прайсу (ТЗ 3.4) ---");
  const priceDoc = await statusIs<any>("справочник для пересчёта", 200, "GET", "/api/doc/data.json", undefined, admin);
  const priceCatalog = JSON.parse(Buffer.from(priceDoc.content, "base64").toString("utf8"));
  const tariffKey = Object.keys(priceCatalog.tariffs.operatorLicense)[0];
  const periods = Object.keys(priceCatalog.tariffs.operatorLicense[tariffKey]);
  const periodKey = periods.includes("12") ? "12" : periods[0];
  const licensePrice = priceCatalog.tariffs.operatorLicense[tariffKey][periodKey];
  const months = periodKey === "daily" ? 30 : parseInt(periodKey, 10) || 1;
  const expected = Math.round(5 * licensePrice * months * 100) / 100;
  const recalc = await statusIs<any>(
    "КП с расчётом записано",
    201,
    "POST",
    "/api/proposals",
    proposal({
      id: `acc-${STAMP}-recalc`,
      productTotal: 1,
      extrasTotal: 2,
      total: 3,
      calc: { tariff: tariffKey, period: periodKey, operatorsCount: 5 },
    }),
    manager,
  );
  const recalcRow = (
    await statusIs<any>("строка пересчитанного КП", 200, "GET", `/api/proposals?id=${recalc.id}`, undefined, admin)
  ).rows[0];
  check("итог серверный, а не клиентский", expected, recalcRow.total);
  check("клиентские суммы сохранены для сверки", 3, recalcRow.clientTotals.total);
  check("расхождение помечено", true, recalcRow.totalsMismatch);
  const recalcOk = await statusIs<any>(
    "КП с верными суммами записано",
    201,
    "POST",
    "/api/proposals",
    proposal({
      id: `acc-${STAMP}-recalc-ok`,
      productTotal: expected,
      extrasTotal: 0,
      total: expected,
      calc: { tariff: tariffKey, period: periodKey, operatorsCount: 5 },
    }),
    manager,
  );
  const recalcOkRow = (
    await statusIs<any>(
      "строка КП со совпавшими суммами",
      200,
      "GET",
      `/api/proposals?id=${recalcOk.id}`,
      undefined,
      admin,
    )
  ).rows[0];
  check("совпадение не помечено как расхождение", false, recalcOkRow.totalsMismatch);
  const cardResp = await statusIs<any>("карточка КП", 200, "GET", `/api/proposals/${recalc.id}/card`, undefined, admin);
  check("карточка отдаёт снимок расчёта", tariffKey, cardResp.calc?.tariff);
  check("карточка отдаёт состав списком", Array.isArray(cardResp.items), true);
  await statusIs(
    "карточка несуществующего КП — 404",
    404,
    "GET",
    `/api/proposals/acc-${STAMP}-no-such/card`,
    undefined,
    admin,
  );
  await statusIs<any>(
    "КП с составом для аналитики",
    201,
    "POST",
    "/api/proposals",
    proposal({
      id: `acc-${STAMP}-analytics`,
      dealUrl: "https://skorozvon.amocrm.ru/leads/detail/990001",
      items: [
        {
          ref: "operatorLicense.pro",
          name: "Лицензия «Профессиональный»",
          category: "product",
          monthly: 1000,
          oneTime: 0,
          qty: 1,
          periodMonths: 12,
        },
      ],
    }),
    manager,
  );
  const analyticsResp = await statusIs<any>("аналитика этапа 2", 200, "GET", "/api/analytics", undefined, admin);
  check(
    "позиция состава в рейтинге",
    true,
    analyticsResp.positions.some((p: any) => p.ref === "operatorLicense.pro"),
  );
  check(
    "сделка без CRM в сегменте «не указан»",
    true,
    analyticsResp.segments.some((s: any) => s.key === "не указан"),
  );

  // ТЗ 3.8: тестовый набор ≥30 КП по отделам и менеджерам — дашборд сверяется с ручным подсчётом по нему
  const bulkTypes = ["skorozvon", "discovery", "active", "service"];
  for (let i = 0; i < 15; i++) {
    await statusIs<any>(
      `генерация ${i + 1} тестового набора`,
      201,
      "POST",
      "/api/proposals",
      proposal({
        id: `acc-${STAMP}-bulk-${i}`,
        dealUrl: `https://skorozvon.amocrm.ru/leads/detail/9${STAMP.replace(/[^0-9]/g, "")}7${i}`,
        proposalType: bulkTypes[i % bulkTypes.length],
        managerName: i % 2 ? "Второй менеджер" : "Тест Приёмка",
        productTotal: 1000 * (i + 1),
        extrasTotal: 100 * i,
        total: 1000 * (i + 1) + 100 * i,
      }),
      admin,
    );
  }
  console.log("\n--- видимость: менеджер — только свои, РОП — свой отдел (ТЗ 3.8) ---");
  const mine = (
    await statusIs<any>("менеджер читает реестр", 200, "GET", "/api/proposals?limit=2000", undefined, manager)
  ).rows;
  check("чужих записей у менеджера нет", 0, mine.filter((r: any) => String(r.managerId) !== String(MANAGER_ID)).length);
  note(`своих записей у менеджера: ${mine.length}`);
  const alls = (
    await statusIs<any>("суперадмин читает реестр", 200, "GET", `/api/proposals?${WINDOW}&limit=5000`, undefined, admin)
  ).rows;
  check("у суперадмина записей больше", true, alls.length > mine.length);
  note(`всего записей в окне: ${alls.length}`);
  const ropRows = (await statusIs<any>("РОП читает реестр", 200, "GET", "/api/proposals?limit=5000", undefined, rop))
    .rows;
  check(
    "РОП видит только свой отдел",
    0,
    ropRows.filter((r: any) => r.departmentKey !== "discovery" && r.departmentKey !== null).length,
  );
  note(`записей в отделе «Дискавери»: ${ropRows.length}`);
  await statusIs(
    "фильтр по направлению не расширяет права менеджера",
    200,
    "GET",
    "/api/proposals?department=kor2",
    undefined,
    manager,
  );
  check(
    "и у менеджера в этой выборке только свои",
    0,
    (
      await statusIs<any>(
        "менеджер с фильтром по направлению",
        200,
        "GET",
        "/api/proposals?department=kor2",
        undefined,
        manager,
      )
    ).rows.filter((r: any) => String(r.managerId) !== String(MANAGER_ID)).length,
  );

  console.log("\n--- метрики против ручного счёта по реестру (ТЗ 3.8) ---");
  const stats = await statusIs<any>("метрики суперадмина", 200, "GET", `/api/stats?${WINDOW}`, undefined, admin);
  check("тестовый набор для приёмки ≥30 КП", true, stats.totals.generations >= 30);
  const dayInRange = (r: any) => FRM <= r.dayLocal && r.dayLocal <= TO;
  const windowRows = alls.filter(dayInRange);
  const lastIssuedInWindow = (rows: any[]) =>
    rows.filter(
      (r) =>
        r.status === "issued" &&
        !rows.some((other) => other.status === "issued" && other.dealKey === r.dealKey && other.version > r.version),
    );
  const latestIssued = lastIssuedInWindow(windowRows);
  const dealKeys = windowRows.filter((r: any) => r.status === "issued").map((r: any) => r.dealKey || `p:${r.id}`);
  const deals = new Set(dealKeys).size;
  const sumOf = (rows: any[], field: string) => cents(rows.reduce((acc, r) => acc + (r[field] || 0), 0));

  check("КП выставлено = уникальных сделок в реестре", deals, stats.totals.dealsIssued);
  check("всего генераций = строк реестра", windowRows.length, stats.totals.generations);
  check("сумма КП = ручной сумме последних выставленных", sumOf(latestIssued, "total"), cents(stats.totals.sumTotal));
  check("сумма продуктов = ручной счёт", sumOf(latestIssued, "productTotal"), cents(stats.totals.sumProduct));
  check("сумма допов = ручной счёт", sumOf(latestIssued, "extrasTotal"), cents(stats.totals.sumExtras));
  check(
    "средний чек = сумма / сделки",
    deals ? Math.round(sumOf(latestIssued, "total") / deals) : 0,
    stats.totals.avgCheck,
  );
  check("скидки = ручной счёт", sumOf(latestIssued, "discountAmount"), cents(stats.totals.discountSum));
  check(
    "разбивка по менеджерам в сумме = итог",
    sumOf(latestIssued, "total"),
    cents(stats.byManager.reduce((a: number, b: any) => a + b.sumTotal, 0)),
  );
  check(
    "разбивка по отделам в сумме = итог",
    sumOf(latestIssued, "total"),
    cents(stats.byDepartment.reduce((a: number, b: any) => a + b.sumTotal, 0)),
  );

  const manualByManager: Record<string, number> = {};
  for (const r of latestIssued) manualByManager[r.managerName] = cents((manualByManager[r.managerName] || 0) + r.total);
  const reportByManager: Record<string, number> = {};
  for (const b of stats.byManager) reportByManager[b.key] = cents(b.sumTotal);
  check(
    "разбивка по менеджерам = ручной счёт",
    true,
    Object.entries(manualByManager).every(([key, value]) => Math.abs((reportByManager[key] || 0) - value) < 0.01),
  );

  const mgrStats = await statusIs<any>("метрики менеджера", 200, "GET", `/api/stats?${WINDOW}`, undefined, manager);
  const mineWindow = lastIssuedInWindow(mine.filter(dayInRange));
  check("цифры менеджера = сумме его записей", sumOf(mineWindow, "total"), cents(mgrStats.totals.sumTotal));
  check(
    "в разбивке менеджера только его генерации",
    mine.filter(dayInRange).length,
    mgrStats.byManager.reduce((a: number, b: any) => a + b.generations, 0),
  );

  const oneDay = await statusIs<any>(
    "метрики за один день",
    200,
    "GET",
    `/api/stats?from=${iso(today)}&to=${iso(today)}`,
    undefined,
    admin,
  );
  check("день — это подмножество года", true, oneDay.totals.generations <= stats.totals.generations);

  console.log("\n--- CSV: Excel открывает без танцев (ТЗ 3.6) ---");
  const csv = await call("GET", `/api/export/proposals.csv?${WINDOW}`, undefined, admin);
  check("экспорт доступен", 200, csv.status);
  check("BOM для Excel", "efbbbf", csv.body.subarray(0, 3).toString("hex"));
  const lines = text(csv.body)
    .split(/\r?\n/)
    .filter((l) => l.length);
  check("разделитель «;»", true, lines[0].includes(";"));
  check("кириллица в заголовке", true, lines[0].includes("Менеджер") && lines[0].includes("Итого"));
  check(
    "статус, состав и РОП в заголовке CSV",
    true,
    lines[0].includes("Статус") && lines[0].includes("Состав") && lines[0].includes("РОП"),
  );
  check("строк = записи + заголовок", windowRows.length + 1, lines.length);
  const csvManager = await call("GET", `/api/export/proposals.csv?${WINDOW}`, undefined, manager);
  check("CSV менеджера доступен", 200, csvManager.status);
  check(
    "в CSV менеджера только его записи",
    mine.filter(dayInRange).length + 1,
    text(csvManager.body)
      .split(/\r?\n/)
      .filter((l) => l.length).length,
  );

  console.log("\n--- справочник: версионность, запрет затирания, откат (ТЗ 3.4) ---");
  const doc = await statusIs<any>("справочник читается по API", 200, "GET", "/api/doc/data.json", undefined, admin);
  const original = Buffer.from(doc.content, "base64").toString("utf8");
  const catalog = JSON.parse(original);
  const marker = " (приёмка)";
  catalog.bonuses[0].title += marker;
  const b64 = (value: unknown) =>
    Buffer.from(typeof value === "string" ? value : JSON.stringify(value), "utf8").toString("base64");
  await statusIs(
    "сохранение по актуальному sha",
    200,
    "PUT",
    "/api/doc/data.json",
    {
      sha: doc.sha,
      message: "приёмка: правка бонуса",
      content: b64(catalog),
    },
    admin,
  );
  const savedDoc = await statusIs<any>(
    "справочник после правки читается",
    200,
    "GET",
    "/api/doc/data.json",
    undefined,
    admin,
  );
  check(
    "правка бонуса видна в справочнике",
    true,
    Buffer.from(savedDoc.content, "base64").toString("utf8").includes(marker),
  );
  await statusIs(
    "устаревший sha не затирает правку коллеги",
    409,
    "PUT",
    "/api/doc/data.json",
    { sha: doc.sha, content: b64("{}") },
    admin,
  );
  await statusIs("сохранение без sha запрещено", 400, "PUT", "/api/doc/data.json", { content: b64("{}") }, admin);
  const fresh = (await statusIs<any>("перечитать справочник", 200, "GET", "/api/doc/data.json", undefined, admin)).sha;

  const putBroken = async (name: string, rawBody: unknown) => {
    await statusIs(name, 400, "PUT", "/api/doc/data.json", { sha: fresh, content: b64(rawBody) }, admin);
  };
  await putBroken("пустой справочник отклонён", "{}");
  const incomplete = JSON.parse(original);
  delete incomplete.tariffs;
  await putBroken("справочник без тарифов отклонён", incomplete);
  const nomgr = JSON.parse(original);
  nomgr.managers = [];
  await putBroken("без менеджеров отклонён", nomgr);
  await putBroken("битый JSON отклонён", '{"managers": ');

  const history = await statusIs<any[]>("история доступна", 200, "GET", "/api/doc/data.json/history", undefined, admin);
  check("история версий есть", true, Array.isArray(history));
  check("в истории минимум две версии", true, (history?.length ?? 0) >= 2);
  await statusIs("откат на прежнюю версию", 200, "POST", "/api/doc/data.json/restore", { sha: doc.sha }, admin);
  const restored = await statusIs<any>("справочник снова читается", 200, "GET", "/api/doc/data.json", undefined, admin);
  check(
    "тестовой правки после отката нет",
    false,
    Buffer.from(restored.content, "base64").toString("utf8").includes(marker),
  );
  check("содержимое равно исходному", original, Buffer.from(restored.content, "base64").toString("utf8"));
  await statusIs("история — только суперадмину", 403, "GET", "/api/doc/data.json/history", undefined, manager);
  await statusIs("откат — только суперадмину", 403, "POST", "/api/doc/data.json/restore", { sha: doc.sha }, manager);

  console.log("\n--- ограничение попыток входа и разблокировка (ТЗ 3.2) ---");
  const emailLock = `locked.${STAMP}@skorozvon.ru`;
  await statusIs(
    "создание учётки для блокировки",
    201,
    "POST",
    "/api/users",
    {
      email: emailLock,
      full_name: "Тест Блокировка",
      role: "manager",
      password: "Locked-2026-pass",
      managerId: "9002",
    },
    admin,
  );
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await statusIs("неверный пароль", 401, "POST", "/api/login", { email: emailLock, password: "wrong" }, {});
  }
  await statusIs(
    "шестая попытка, даже верная, отклонена",
    429,
    "POST",
    "/api/login",
    { email: emailLock, password: "Locked-2026-pass" },
    {},
  );
  const lockedList = await statusIs<any>("пользователи", 200, "GET", "/api/users", undefined, admin);
  const lockedUser = lockedList.rows.find((u: any) => u.email === emailLock);
  check("в списке видно блокировку", true, !!lockedUser?.lockedUntil);
  await statusIs("суперадмин снимает блокировку", 200, "POST", `/api/users/${lockedUser.id}/unlock`, {}, admin);
  await statusIs(
    "после разблокировки вход проходит",
    200,
    "POST",
    "/api/login",
    { email: emailLock, password: "Locked-2026-pass" },
    {},
  );

  console.log("\n--- сброс пароля и деактивация ---");
  const issued = (await statusIs<any>("сброс пароля", 200, "POST", `/api/users/${managerIdNew}/password`, {}, admin))
    ?.password;
  check("новый пароль выдан одним разом", true, !!issued && issued.length >= 10);
  await statusIs(
    "старый пароль больше не подходит",
    401,
    "POST",
    "/api/login",
    { email: emailMgr, password: passwordMgr },
    {},
  );
  const freshJar: Jar = {};
  await statusIs(
    "вход со сброшенным паролем",
    200,
    "POST",
    "/api/login",
    { email: emailMgr, password: issued },
    freshJar,
  );
  check(
    "требование сменить пароль выставлено",
    true,
    !!(await statusIs<any>("менеджер вошёл", 200, "GET", "/api/me", undefined, freshJar)).mustChangePassword,
  );
  const recordsOfManager = async (label: string) =>
    (await statusIs<any>(label, 200, "GET", "/api/proposals?limit=5000", undefined, admin)).rows.filter(
      (r: any) => String(r.managerId) === String(MANAGER_ID),
    ).length;
  const recordsBefore = await recordsOfManager("реестр");
  await statusIs("деактивация", 200, "PATCH", `/api/users/${managerIdNew}`, { isActive: false }, admin);
  await statusIs("сессия деактивированного закрыта", 401, "GET", "/api/me", undefined, freshJar);
  await statusIs("деактивированный не входит", 401, "POST", "/api/login", { email: emailMgr, password: issued }, {});
  const recordsAfter = await recordsOfManager("реестр снова");
  check("его записи в реестре сохранились", recordsBefore, recordsAfter);

  console.log("\n--- журнал действий: все действия на месте (ТЗ 3.7) ---");
  const audit = (await statusIs<any>("журнал доступен", 200, "GET", "/api/audit?limit=500", undefined, admin)).rows;
  const actions = new Set(audit.map((r: any) => r.action));
  for (const action of [
    "login",
    "login.failed",
    "user.create",
    "user.update",
    "user.password.reset",
    "user.unlock",
    "document.save",
    "document.restore",
  ]) {
    check(`в журнале есть ${action}`, true, actions.has(action));
  }
  check(
    "у записей есть кто и откуда",
    true,
    audit.slice(0, 20).every((r: any) => r.actorEmail && r.ip),
  );
  check(
    "журнал сортирован от новых к старым",
    true,
    JSON.stringify(audit.map((r: any) => r.id)) ===
      JSON.stringify([...audit.map((r: any) => r.id)].sort((a, b) => b - a)),
  );

  console.log("\n--- выход ---");
  await statusIs("выход", 200, "POST", "/api/logout", {}, rop);
  await statusIs("после выхода API закрыт", 401, "GET", "/api/me", undefined, rop);
  const usersEnd = (await statusIs<any>("список", 200, "GET", "/api/users", undefined, admin)).rows;
  check("число пользователей вернулось к исходному плюс тестовые", true, usersEnd.length === usersBefore + 2);

  console.log(`\nпройдено: ${passed}, провалено: ${failed}` + (failures.length ? ` — ${failures.join("; ")}` : ""));
  process.exit(failed ? 1 : 0);
}

void main().catch((error) => {
  console.log(`\nприёмка прервалась: ${(error as Error).message}`);
  console.log(`пройдено: ${passed}, провалено: ${failed}`);
  process.exit(1);
});
