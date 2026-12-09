import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "./index";
import { setUnauthorizedHandler } from "../api/core";
import { session } from "../api/session";
import { reply, stubFetch, userJson } from "../api/spec-support";

/**
 * Гард сессии и ролей на живом роутере приложения: /api/me подменён, session сбрасывается,
 * переходы выполняются настоящим router.push — гард, ленивые чанки и redirect-цели как в бою.
 * 401-хук здесь выключен: он гасил бы навигацию теста гонкой replace("/login"); его поведение
 * проверено в core.spec.
 */
const setMe = (user: unknown | null): void => {
  stubFetch((path) => (path === "/api/me" && user ? reply(200, user) : reply(401, { error: "нужен вход" })));
};

describe("гард роутера", () => {
  beforeEach(() => setUnauthorizedHandler(null));
  afterEach(() => {
    session.user = null;
    session.checked = false;
    vi.unstubAllGlobals();
  });

  it("аноним на раздел — вход с адресом возврата", async () => {
    setMe(null);
    await router.push("/admin/dashboard");
    expect(router.currentRoute.value.path).toBe("/login");
    expect(router.currentRoute.value.query.next).toBe("/admin/dashboard");
  });

  it("суперадмин на свой раздел — пускает", async () => {
    setMe(userJson({ role: "superadmin" }));
    await router.push("/admin/managers");
    expect(router.currentRoute.value.path).toBe("/admin/managers");
  });

  it("менеджер на чужой раздел — обзор с пометкой denied", async () => {
    setMe(userJson({ role: "manager" }));
    await router.push("/admin/users");
    expect(router.currentRoute.value.path).toBe("/admin/dashboard");
    expect(router.currentRoute.value.query.denied).toBe("/admin/users");
  });

  it("выданный пароль — сразу страница смены, раздел не показать", async () => {
    setMe(userJson({ mustChangePassword: true }));
    await router.push("/admin/dashboard");
    expect(router.currentRoute.value.path).toBe("/password");
  });

  it("вошедшему /login — обзор вместо формы", async () => {
    setMe(userJson());
    await router.push("/login");
    expect(router.currentRoute.value.path).toBe("/admin/dashboard");
  });
});
