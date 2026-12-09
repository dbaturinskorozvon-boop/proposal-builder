import { afterEach, describe, expect, it, vi } from "vitest";
import UsersView from "./UsersView.vue";
import { Blank, mountView, reply, stubFetch, userJson } from "../api/spec-support";

const usersRoutes = () => [
  { path: "/", component: UsersView },
  { path: "/x", component: Blank },
];

describe("UsersView — список учёток", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Сервер вернул учётки — таблица показывает email и имя", async () => {
    stubFetch(() => reply(200, { rows: [userJson({ email: "admin@corp.ru", fullName: "Админ Продаж" })] }));
    const { wrapper } = await mountView(UsersView, usersRoutes());
    await vi.waitFor(() => expect(wrapper.text()).toContain("admin@corp.ru"));
    expect(wrapper.text()).toContain("Админ Продаж");
  });

  it("Список загружен — индикатор загрузки исчез", async () => {
    stubFetch(() => reply(200, { rows: [userJson()] }));
    const { wrapper } = await mountView(UsersView, usersRoutes());
    await vi.waitFor(() => expect(wrapper.text()).not.toContain("Загружаем учётки"));
  });

  it("Ошибка сервера — инлайн role=alert", async () => {
    stubFetch(() => reply(500, { error: "Список недоступен" }));
    const { wrapper } = await mountView(UsersView, usersRoutes());
    await vi.waitFor(() => expect(wrapper.find("[role=alert]").exists()).toBe(true));
  });
});
