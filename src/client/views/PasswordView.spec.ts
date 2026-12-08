import { afterEach, describe, expect, it, vi } from "vitest";
import PasswordView from "./PasswordView.vue";
import { session } from "../api/session";
import { Blank, mountView, reply, stubFetch, userJson } from "../api/spec-support";

const passwordRoutes = () => [
  { path: "/password", component: PasswordView },
  { path: "/login", component: Blank },
];

describe("принудительная смена пароля", () => {
  afterEach(() => {
    session.user = null;
    vi.unstubAllGlobals();
  });

  it("отказ сервера — инлайн-ошибка role=alert", async () => {
    stubFetch(() => reply(400, { error: "Текущий пароль неверен" }));
    const { wrapper } = await mountView(PasswordView, passwordRoutes());
    const inputs = wrapper.findAll("input");
    await inputs[0].setValue("старый");
    await inputs[1].setValue("новый");
    await wrapper.find("form").trigger("submit");
    await vi.waitFor(() => expect(wrapper.find("[role=alert]").exists()).toBe(true));
    expect(wrapper.find("[role=alert]").text()).toBe("Текущий пароль неверен");
  });

  it("успех — тост, сессия погашена и человек на входе", async () => {
    stubFetch(() => reply(200, { ok: true }));
    session.user = userJson({ mustChangePassword: true });
    const { wrapper, router } = await mountView(PasswordView, passwordRoutes());
    const inputs = wrapper.findAll("input");
    await inputs[0].setValue("старый");
    await inputs[1].setValue("новый");
    await wrapper.find("form").trigger("submit");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/login"));
    expect(session.user).toBeNull();
    expect(wrapper.text()).toContain("Пароль изменён, войдите заново");
  });
});
