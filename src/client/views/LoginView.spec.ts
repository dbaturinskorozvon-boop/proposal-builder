import { afterEach, describe, expect, it, vi } from "vitest";
import LoginView from "./LoginView.vue";
import { session } from "../api/session";
import { Blank, mountView, reply, stubFetch, userJson } from "../api/spec-support";

const loginRoutes = () => [
  { path: "/", component: LoginView },
  { path: "/admin/dashboard", component: Blank },
  { path: "/here", component: Blank },
];

describe("форма входа", () => {
  afterEach(() => {
    session.user = null;
    vi.unstubAllGlobals();
  });

  it("отказ сервера — инлайн-ошибка role=alert, сессия пуста, диалогов нет", async () => {
    stubFetch(() => reply(401, { error: "Неверная почта или пароль" }));
    const { wrapper } = await mountView(LoginView, loginRoutes());
    const inputs = wrapper.findAll("input");
    await inputs[0].setValue("a@b.ru");
    await inputs[1].setValue("pw");
    await wrapper.find("form").trigger("submit");
    await vi.waitFor(() => expect(wrapper.find("[role=alert]").exists()).toBe(true));
    expect(wrapper.find("[role=alert]").text()).toBe("Неверная почта или пароль");
    expect(session.user).toBeNull();
  });

  it("успех с адресом возврата — переход на него и учётка в сессии", async () => {
    stubFetch((_path, init) => (init?.method === "POST" ? reply(200, userJson({ email: "a@b.ru" })) : reply(404, {})));
    const { wrapper, router } = await mountView(LoginView, loginRoutes(), { next: "/here" });
    await wrapper.findAll("input")[0].setValue("a@b.ru");
    await wrapper.findAll("input")[1].setValue("pw");
    await wrapper.find("form").trigger("submit");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/here"));
    expect(session.user?.email).toBe("a@b.ru");
  });
});
