import { afterEach, describe, expect, it, vi } from "vitest";
import JournalView from "./JournalView.vue";
import { Blank, mountView, reply, stubFetch } from "../api/spec-support";

const journalRoutes = () => [
  { path: "/", component: JournalView },
  { path: "/x", component: Blank },
];

const auditRow = (over: Record<string, unknown> = {}) => ({
  id: 1,
  userId: 1,
  actorEmail: "admin@corp.ru",
  action: "proposal.create",
  payload: null,
  ip: "1.2.3.4",
  createdAt: "2026-01-01T10:00:00.000Z",
  ...over,
});

describe("JournalView — журнал действий", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Сервер вернул строки — таблица показывает автора и IP", async () => {
    stubFetch(() => reply(200, { rows: [auditRow()], total: 1, limit: 50, offset: 0 }));
    const { wrapper } = await mountView(JournalView, journalRoutes());
    await vi.waitFor(() => expect(wrapper.text()).toContain("admin@corp.ru"));
    expect(wrapper.text()).toContain("1.2.3.4");
  });

  it("Пустой ответ — состояние «нет записей»", async () => {
    stubFetch(() => reply(200, { rows: [], total: 0, limit: 50, offset: 0 }));
    const { wrapper } = await mountView(JournalView, journalRoutes());
    await vi.waitFor(() => expect(wrapper.text()).toContain("нет записей"));
  });

  it("Ошибка сервера — инлайн role=alert с текстом сервера", async () => {
    stubFetch(() => reply(500, { error: "Журнал недоступен" }));
    const { wrapper } = await mountView(JournalView, journalRoutes());
    await vi.waitFor(() => expect(wrapper.find("[role=alert]").exists()).toBe(true));
    expect(wrapper.find("[role=alert]").text()).toContain("Журнал недоступен");
  });
});
