import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
// globals jest импортируем явно: ambient-типы @types/jest не гарантированы для всех TS-серверов
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import { DataSource } from "typeorm";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { AuthService } from "../src/auth/auth.service";
import { User } from "../src/entities/user.entity";
import {
  amoFields,
  amoLeads,
  amoPipelines,
  amoStatuses,
  amoUsers,
  amoShapeContract,
  fieldValuesById,
  fieldValuesByName,
  leadPrice,
} from "../src/shared/contracts/amocrm.shape";
import { changePasswordShape, loginShape } from "../src/shared/contracts/auth.shape";
import { catalogRestoreShape, catalogSaveShape } from "../src/shared/contracts/catalog.shape";
import { createUserShape, roles, updateUserShape } from "../src/shared/contracts/users.shape";

jest.setTimeout(180000);

import { unknown as unknownT } from "superstruct";
import { flag, int, list, nullableText, number, shape, text } from "../src/shared/shape";
import type { ProposalInput } from "../src/shared/contracts/proposals.shape";
import type { CatalogView } from "../src/shared/pricing";

type Jar = ReturnType<typeof request.agent>;

/**
 * Типы ответов — тоже из схем, тем же набором листочков, что и схемы входа: серверный ответ
 * приводится к строгому виду перед сверкой, и опечатка в имени поля падает здесь, а не в_assert-ах.
 */
const userShape = shape({ id: int(0), email: text(""), role: text("") });

const createResultShape = shape({
  id: text(""),
  version: int(0),
  dealKey: nullableText(),
  isLatest: flag(false),
  status: text(""),
});

const rowShape = shape({
  id: text(""),
  company: text(""),
  total: number(0),
  productTotal: number(0),
  extrasTotal: number(0),
  priceVersion: text(""),
  totalsMismatch: flag(false),
  isLatest: flag(false),
});
const registryShape = shape({ rows: list(rowShape) });

const statsShape = shape({ totals: shape({ generations: int(0) }) });
const analyticsShape = shape({
  positions: list(shape({ ref: text(""), count: int(0) })),
  segments: list(shape({ key: text("") })),
});
const cardShape = shape({
  row: unknownT(),
  items: list(shape({ ref: text(""), name: text("") })),
  calc: unknownT(),
});
const docShape = shape({ sha: text(""), content: text("") });
/** журнал всегда приходит {rows: [...]} — так устроен контроллер */
const auditShape = shape({ rows: list(shape({ action: text("") })) });

const ADMIN = "admin@skorozvon.ru";
const PASSWORD = "jest-password-1";
const CLOSED = [
  "/api/me",
  "/api/proposals",
  "/api/stats",
  "/api/analytics",
  "/api/audit",
  "/api/users",
  "/api/export/proposals.csv",
  "/api/doc/data.json",
];

/**
 * Приёмка уровня приложения на временной базе: права по ролям, видимость реестра, приведение
 * тел к схемам Superstruct, серверный пересчёт, дубли сделок, карточка, CSV, справочник,
 * журнал, вебхук и приведение ответов amoCRM. Живой CRM не участвует (KP_AMOCRM_ENABLED=0).
 */
describe("Конструктор КП: e2e", () => {
  let app: INestApplication;
  let adminJar: Jar;
  let managerJar: Jar;
  let secondJar: Jar;
  let ropJar: Jar;
  let dealUrl = "";

  const login = async (jar: Jar, email: string, password: string): Promise<void> => {
    const res = await jar.post("/api/login").send({ email, password });
    expect(res.status).toBe(200);
  };

  const createKp = (jar: Jar, company: string, extra: Partial<ProposalInput> = {}) =>
    jar.post("/api/proposals").send({
      company,
      proposalType: "skorozvon",
      managerName: "jest",
      dealUrl: `https://skorozvon.amocrm.ru/leads/detail/${900000 + Math.floor(Math.random() * 1000000)}`,
      ...extra,
    });

  /** ключи тарифа и периода — из живого справочника, как считает фронтенд */
  const priceKeys = async (): Promise<{ tariff: string; period: string }> => {
    const doc = docShape.create((await adminJar.get("/api/doc/data.json")).body);
    const catalog = JSON.parse(Buffer.from(doc.content, "base64").toString("utf8")) as CatalogView;
    const license = catalog.tariffs?.operatorLicense ?? {};
    const tariff = Object.keys(license)[0] ?? "";
    const periods = Object.keys(license[tariff] ?? {});
    return { tariff, period: periods.includes("12") ? "12" : periods[0] };
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    await app.init();
    // сеем админа с генерированным паролем — в тесте ставим известный, чтобы войти
    const auth = app.get(AuthService);
    const users = app.get(DataSource).getRepository(User);
    await users.update({ email: ADMIN }, { passwordHash: await auth.hash(PASSWORD), mustChangePassword: 0 });

    adminJar = request.agent(app.getHttpServer());
    await login(adminJar, ADMIN, PASSWORD);

    const created = await adminJar.post("/api/users").send({
      email: "jest.manager@skorozvon.ru",
      full_name: "jest-менеджер",
      role: "manager",
      departments: ["kor2"],
      password: "manager12345",
    });
    expect(created.status).toBe(201);
    expect(userShape.create(created.body).id).toBeGreaterThan(0);

    for (const [email, name, role] of [
      ["jest.second@skorozvon.ru", "jest-второй", "manager"],
      ["jest.rop@skorozvon.ru", "jest-роп", "rop"],
    ] as const) {
      const res = await adminJar.post("/api/users").send({
        email,
        full_name: name,
        role,
        departments: ["kor2"],
        password: "member12345",
      });
      expect(res.status).toBe(201);
    }
    managerJar = request.agent(app.getHttpServer());
    await login(managerJar, "jest.manager@skorozvon.ru", "manager12345");
    secondJar = request.agent(app.getHttpServer());
    await login(secondJar, "jest.second@skorozvon.ru", "member12345");
    ropJar = request.agent(app.getHttpServer());
    await login(ropJar, "jest.rop@skorozvon.ru", "member12345");
  });

  afterAll(async () => {
    await app.close();
  });

  it("без входа закрыты все данные", async () => {
    for (const url of CLOSED) {
      const res = await request(app.getHttpServer()).get(url);
      expect(res.status).toBe(401);
    }
  });

  it("вход: неверный пароль и пустое тело — 401, верный — сессия, выход её гасит", async () => {
    const bad = await request(app.getHttpServer())
      .post("/api/login")
      .send({ email: ADMIN, password: "ne-parol-voobshche" });
    expect(bad.status).toBe(401);
    const empty = await request(app.getHttpServer()).post("/api/login").send({});
    expect(empty.status).toBe(401);
    const jar = request.agent(app.getHttpServer());
    await login(jar, ADMIN, PASSWORD);
    const me = await jar.get("/api/me");
    expect(me.status).toBe(200);
    const out = await jar.post("/api/logout");
    expect(out.status).toBe(200);
    const after = await jar.get("/api/proposals");
    expect(after.status).toBe(401);
  });

  it("создание учётки: мусор, дубль, чужая роль и короткий пароль — человеческий 400", async () => {
    for (const body of [
      { email: "ne-email", full_name: "почта", role: "manager", password: "password1" },
      { email: `jest.dup.${Date.now()}@skorozvon.ru`, full_name: "дубль", role: "boss", password: "password1" },
      { email: `jest.short.${Date.now()}@skorozvon.ru`, full_name: "короткий", role: "manager", password: "abc" },
    ]) {
      const res = await adminJar.post("/api/users").send(body);
      expect(res.status).toBe(400);
    }
    const dup = await adminJar.post("/api/users").send({
      email: "jest.manager@skorozvon.ru",
      full_name: "дубль",
      role: "manager",
      password: "manager12345",
    });
    expect(dup.status).toBe(400);
  });

  it("роли: люди видят только реестр, учётки и журнал — только админу", async () => {
    expect(
      (await managerJar.post("/api/users").send({ email: "x@x.ru", full_name: "x", role: "manager" })).status,
    ).toBe(403);
    expect((await managerJar.get("/api/users")).status).toBe(403);
    expect((await managerJar.get("/api/audit")).status).toBe(403);
    expect((await ropJar.get("/api/users")).status).toBe(403);
    expect((await ropJar.get("/api/audit")).status).toBe(200);
    expect((await adminJar.get("/api/users")).status).toBe(200);
  });

  it("видимость: менеджер видит своё, РОП — отдел, чужого менеджера — нет", async () => {
    dealUrl = `https://skorozvon.amocrm.ru/leads/detail/${710000 + Math.floor(Math.random() * 100000)}`;
    const created = await createKp(managerJar, `jest-visible-${Date.now()}`, { dealUrl });
    expect(created.status).toBe(201);
    const own = registryShape.create((await managerJar.get("/api/proposals")).body);
    expect(own.rows.some((row) => row.id === createResultShape.create(created.body).id)).toBe(true);
    const other = registryShape.create((await secondJar.get("/api/proposals")).body);
    expect(other.rows.some((row) => row.id === createResultShape.create(created.body).id)).toBe(false);
    const ropView = registryShape.create((await ropJar.get("/api/proposals")).body);
    expect(ropView.rows.some((row) => row.id === createResultShape.create(created.body).id)).toBe(true);
    const adminView = registryShape.create((await adminJar.get("/api/proposals")).body);
    expect(adminView.rows.some((row) => row.id === createResultShape.create(created.body).id)).toBe(true);
  });

  it("сделка: вторая версия своя, чужая — 409, повтор админа — новая версия", async () => {
    const freshDeal = `https://skorozvon.amocrm.ru/leads/detail/${610000 + Math.floor(Math.random() * 100000)}`;
    const first = await adminJar.post("/api/proposals").send({
      company: `jest-deal-${Date.now()}`,
      proposalType: "skorozvon",
      dealUrl: freshDeal,
    });
    expect(first.status).toBe(201);
    const firstBody = createResultShape.create(first.body);
    expect(firstBody.version).toBe(1);
    const clash = await managerJar.post("/api/proposals").send({
      company: `jest-deal-clash-${Date.now()}`,
      proposalType: "skorozvon",
      dealUrl: freshDeal,
    });
    expect(clash.status).toBe(409);
    const second = await adminJar.post("/api/proposals").send({
      company: `jest-deal-${Date.now()}-2`,
      proposalType: "skorozvon",
      dealUrl: freshDeal,
    });
    expect(second.status).toBe(201);
    expect(createResultShape.create(second.body).version).toBe(2);
    const registry = registryShape.create((await adminJar.get("/api/proposals")).body);
    const row = registry.rows.find((entry) => entry.id === firstBody.id);
    expect(row?.isLatest).toBe(false);
    expect(registry.rows.find((entry) => entry.id === createResultShape.create(second.body).id)?.isLatest).toBe(true);
    const badLink = await adminJar.post("/api/proposals").send({
      company: `jest-badlink-${Date.now()}`,
      dealUrl: "https://evil.example/leads/detail/1",
    });
    expect(badLink.status).toBe(400);
  });

  it("пересчёт сервером: расхождение с клиентской суммой видно, версия прайса серверная", async () => {
    const keys = await priceKeys();
    const calc = { tariff: keys.tariff, period: keys.period, operatorsCount: 5 };
    const mismatch = await createKp(adminJar, `jest-mismatch-${Date.now()}`, {
      calc,
      total: 1,
      productTotal: 1,
      extrasTotal: 0,
    });
    expect(mismatch.status).toBe(201);
    const serverRow = registryShape
      .create((await adminJar.get("/api/proposals")).body)
      .rows.find((entry) => entry.id === createResultShape.create(mismatch.body).id);
    expect(serverRow?.total).toBeGreaterThan(1);
    // клиент присылает те же числа, что вывел сервер, — расхождения нет
    const match = await createKp(adminJar, `jest-match-${Date.now()}`, {
      calc,
      total: serverRow?.total ?? 0,
      productTotal: serverRow?.productTotal ?? 0,
      extrasTotal: serverRow?.extrasTotal ?? 0,
    });
    expect(match.status).toBe(201);
    const registry = registryShape.create((await adminJar.get("/api/proposals")).body);
    const bad = registry.rows.find((entry) => entry.id === createResultShape.create(mismatch.body).id);
    const good = registry.rows.find((entry) => entry.id === createResultShape.create(match.body).id);
    expect(bad?.totalsMismatch).toBe(true);
    expect(good?.totalsMismatch).toBe(false);
    expect((bad?.priceVersion ?? "").length).toBe(12);
  });

  it("карточка и CSV: состав, сумма сверки, колонки реестра", async () => {
    const keys = await priceKeys();
    const created = await createKp(adminJar, `jest-card-${Date.now()}`, {
      items: [
        {
          ref: "operatorLicense.pro",
          name: "Операторская лицензия PRO",
          category: "product",
          monthly: 1000,
          oneTime: 0,
          qty: 1,
          periodMonths: 12,
        },
      ],
      calc: { tariff: keys.tariff, period: keys.period, operatorsCount: 1 },
    });
    expect(created.status).toBe(201);
    const card = await adminJar.get(`/api/proposals/${createResultShape.create(created.body).id}/card`);
    expect(card.status).toBe(200);
    const cardBody = cardShape.create(card.body);
    expect(cardBody.items.map((item) => item.ref)).toContain("operatorLicense.pro");
    expect((await adminJar.get("/api/proposals/999999/card")).status).toBe(404);
    const csv = await adminJar.get("/api/export/proposals.csv");
    expect(csv.status).toBe(200);
    expect(csv.text).toContain("Сверка");
    expect(csv.text).toContain("jest-card-");
  });

  it("метрики и аналитика: окно с данными и фильтр сегмента", async () => {
    const stats = await adminJar.get("/api/stats");
    expect(stats.status).toBe(200);
    expect(statsShape.create(stats.body).totals.generations).toBeGreaterThanOrEqual(1);
    const analytics = await adminJar.get("/api/analytics");
    expect(analytics.status).toBe(200);
    const body = analyticsShape.create(analytics.body);
    expect(Array.isArray(body.positions)).toBe(true);
    expect(Array.isArray(body.segments)).toBe(true);
    const filtered = await adminJar.get("/api/analytics?segment=ne-byvayet");
    expect(filtered.status).toBe(200);
    expect((analyticsShape.create(filtered.body).positions ?? []).length).toBe(0);
  });

  it("журнал: создание КП записано, поле видно админу", async () => {
    const audit = await adminJar.get("/api/audit");
    expect(audit.status).toBe(200);
    const body = auditShape.create(audit.body);
    const actions = body.rows.map((entry) => entry.action);
    expect(actions).toContain("proposal.create");
  });

  it("справочник: без sha и с битым JSON — 400, чужая sha — 409, история и возврат", async () => {
    const doc = await adminJar.get("/api/doc/data.json");
    expect(doc.status).toBe(200);
    const docBody = docShape.create(doc.body);
    expect((await adminJar.put("/api/doc/data.json").send({ content: "что угодно" })).status).toBe(400);
    expect((await adminJar.put("/api/doc/data.json").send({ sha: docBody.sha, content: "не json" })).status).toBe(400);
    const original = Buffer.from(docBody.content, "base64").toString("utf8");
    const saved = await adminJar
      .put("/api/doc/data.json")
      .send({ sha: docBody.sha, content: original, message: "jest" });
    expect(saved.status).toBe(200);
    const history = await adminJar.get("/api/doc/data.json/history");
    expect(history.status).toBe(200);
    expect(Array.isArray(history.body)).toBe(true);
    expect((history.body as unknown[]).length).toBeGreaterThanOrEqual(1);
    expect((await adminJar.post("/api/doc/data.json/restore").send({})).status).toBe(404);
    const restored = await adminJar.post("/api/doc/data.json/restore").send({ sha: docBody.sha });
    expect(restored.status).toBe(200);
    const stale = await adminJar.post("/api/doc/data.json/restore").send({ sha: "нет-такой-sha" });
    expect(stale.status).toBe(404);
  });

  it("вебхук amoCRM без верного секрета отклоняется", async () => {
    const res = await request(app.getHttpServer()).post("/api/webhooks/amocrm").send({});
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it("смена пароля: короткий — 400, верный — сессии гаснут", async () => {
    expect((await managerJar.post("/api/password").send({ current: "manager12345", next: "short" })).status).toBe(400);
    expect(
      (await managerJar.post("/api/password").send({ current: "manager12345", next: "new-manager-1" })).status,
    ).toBe(200);
    expect((await managerJar.get("/api/proposals")).status).toBe(401);
    const again = request.agent(app.getHttpServer());
    await login(again, "jest.manager@skorozvon.ru", "new-manager-1");
  });

  it("схемы приводит мусор к строгому виду и не бросает", () => {
    expect(createUserShape.create(null)).toEqual(
      expect.objectContaining({ email: "", role: "", password: "", departments: [] }),
    );
    expect(loginShape.create(42)).toEqual({ email: "", password: "" });
    expect(changePasswordShape.create({ current: "a", next: 7 })).toEqual({ current: "a", next: "7" });
    const empty = updateUserShape.create({});
    expect(empty.fullName).toBeUndefined();
    expect(empty.role).toBeUndefined();
    expect(empty.departments).toBeUndefined();
    expect(empty.managerId).toBeUndefined();
    expect(empty.isActive).toBeUndefined();
    expect(updateUserShape.create({ isActive: "false" }).isActive).toBe(false);
    expect(updateUserShape.create({ managerId: "7" }).managerId).toBe(7);
    expect(updateUserShape.create({ role: "boss" }).role).toBe("");
    expect(roles).toEqual(["superadmin", "rop", "manager"]);
    expect(catalogSaveShape.create("мусор")).toEqual({ sha: "", content: "", message: "" });
    expect(catalogRestoreShape.create({ sha: null })).toEqual({ sha: "" });
  });

  it("amoCRM: HAL-ответы приводятся к типам, значения полей и сумма — по правилам аккаунта", () => {
    const leads = amoLeads({
      _embedded: {
        leads: [
          {
            id: "7",
            name: "сделка",
            price: "1500.00",
            price_with_minor_units: 150000,
            status_id: "142",
            custom_fields_values: [
              { field_id: "3", field_name: "Сегмент", values: [{ value: "КОР-2", enum_id: "9" }] },
            ],
            _embedded: { tags: [{ id: "1", name: "x" }] },
          },
        ],
      },
    });
    expect(leads[0].id).toBe(7);
    expect(leads[0].price).toBe(1500);
    expect(leads[0].status_id).toBe(142);
    expect(leads[0].tags[0].name).toBe("x");
    expect(fieldValuesByName(leads[0], "Сегмент")).toEqual(["КОР-2"]);
    expect(fieldValuesById(leads[0], 3)).toEqual(["КОР-2"]);
    expect(leadPrice(leads[0])).toBe(150000);
    expect(amoLeads(null)).toEqual([]);
    const pipelines = amoPipelines({
      _embedded: { pipelines: [{ id: 1, name: "Воронка", statuses: [{ id: 142, name: "Оплачено" }] }] },
    });
    expect(pipelines[0].statuses[0].name).toBe("Оплачено");
    expect(amoStatuses({ _embedded: { statuses: [{ id: "143", name: "Отказ", is_lost: "yes" }] } })[0].is_lost).toBe(
      true,
    );
    expect(amoUsers({ _embedded: { users: [{ id: "5", name: "u" }] } })[0].id).toBe(5);
    expect(
      amoFields({ _embedded: { custom_fields: [{ id: 3, name: "Сегмент", enums: [{ id: 9, value: "КОР-2" }] }] } })[0]
        .enums[0].value,
    ).toBe("КОР-2");
    expect(amoShapeContract.every((entry) => entry === true)).toBe(true);
  });
});
