import { afterEach, describe, expect, it, vi } from "vitest";
import ReportView from "./ReportView.vue";
import { Blank, mountView, reply, stubFetch } from "../api/spec-support";

const reportRoutes = () => [
  { path: "/", component: ReportView },
  { path: "/x", component: Blank },
];

/** Минимальная валидная строка реестра: обязательные text/flag/number/int поля заполнены. */
const proposalRow = (over: Record<string, unknown> = {}) => ({
  id: "prop-1",
  createdAt: "2026-01-01T10:00:00.000Z",
  dayLocal: "2026-01-01",
  status: "issued",
  managerId: 1,
  managerName: "Иванов И.",
  departmentKey: "kor2",
  managerDepartments: [],
  ropSnapshot: [],
  company: "ООО Тест",
  proposalType: null,
  dealUrl: "https://skorozvon.amocrm.ru/leads/detail/12345",
  dealId: 12345,
  dealKey: "deal:12345",
  version: 2,
  isLatest: true,
  productTotal: 15000,
  extrasTotal: 3000,
  total: 18000,
  addonsCount: 1,
  discountAmount: 0,
  priceVersion: "pricesha123",
  composition: null,
  clientTotals: null,
  totalsMismatch: false,
  source: null,
  ip: "1.2.3.4",
  userId: 1,
  deal: null,
  ...over,
});

/** Пустой, но схема-валидный справочник: decodeCatalog должен пройти без исключения. */
const catalogDoc = {
  content: btoa(
    JSON.stringify({
      managers: [],
      sharedContacts: {},
      clientProblems: {},
      specialOffers: [],
      tariffs: {},
      features: {},
      discoveryProducts: [],
      bonuses: [],
      clientLogos: {},
      directions: [],
    }),
  ),
  sha: "pricesha123",
  updatedAt: null,
};

describe("ReportView — реестр КП", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Сервер вернул КП — таблица показывает менеджера, компанию и статус", async () => {
    stubFetch((path) => {
      if (path.startsWith("/api/proposals"))
        return reply(200, { rows: [proposalRow()], total: 1, role: "manager", limit: 50, offset: 0 });
      return reply(200, catalogDoc);
    });
    const { wrapper } = await mountView(ReportView, reportRoutes());
    await vi.waitFor(() => expect(wrapper.text()).toContain("Иванов И."));
    expect(wrapper.text()).toContain("ООО Тест");
    expect(wrapper.text()).toContain("Выдано");
  });

  it("Пустой реестр — состояние «нет записей»", async () => {
    stubFetch((path) => {
      if (path.startsWith("/api/proposals"))
        return reply(200, { rows: [], total: 0, role: "manager", limit: 50, offset: 0 });
      return reply(200, catalogDoc);
    });
    const { wrapper } = await mountView(ReportView, reportRoutes());
    await vi.waitFor(() => expect(wrapper.text()).toContain("нет записей"));
  });

  it("Ошибка сервера — инлайн role=alert", async () => {
    stubFetch((path) => {
      if (path.startsWith("/api/proposals")) return reply(500, { error: "Реестр недоступен" });
      return reply(200, catalogDoc);
    });
    const { wrapper } = await mountView(ReportView, reportRoutes());
    await vi.waitFor(() => expect(wrapper.find("[role=alert]").exists()).toBe(true));
  });
});
