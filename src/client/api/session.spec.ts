import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSession, loadSession, session } from "./session";
import { changePassword, login } from "./services/auth";
import { reply, stubFetch, userJson } from "./spec-support";

describe("сессия приложения", () => {
  afterEach(() => {
    session.user = null;
    session.loading = false;
    session.checked = false;
    vi.unstubAllGlobals();
  });

  it("loadSession ставит учётку и помечает вкладку проверенной", async () => {
    stubFetch((path) => (path === "/api/me" ? reply(200, userJson({ email: "a@b.ru" })) : reply(404, {})));
    const user = await loadSession();
    expect(user?.email).toBe("a@b.ru");
    expect(session.checked).toBe(true);
    expect(session.loading).toBe(false);
  });

  it("401 — пустая сессия, но checked: иначе гард зациклится на me()", async () => {
    stubFetch(() => reply(401, { error: "нужен вход" }));
    expect(await loadSession()).toBeNull();
    expect(session.checked).toBe(true);
  });

  it("clearSession гасит учётку", () => {
    session.user = userJson();
    clearSession();
    expect(session.user).toBeNull();
  });
});

describe("сервисы входа", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("login шлёт приведённое тело и возвращает учётку из схемы", async () => {
    let body: unknown;
    let method: string | undefined;
    stubFetch((_path, init) => {
      body = JSON.parse(String(init?.body));
      method = init?.method;
      return reply(200, userJson({ role: "rop" }));
    });
    const user = await login("a@b.ru", "pw");
    expect(method).toBe("POST");
    expect(body).toEqual({ email: "a@b.ru", password: "pw" });
    expect(user.role).toBe("rop");
  });

  it("changePassword шлёт current/next", async () => {
    let body: unknown;
    stubFetch((_path, init) => {
      body = JSON.parse(String(init?.body));
      return reply(200, { ok: true });
    });
    await changePassword("старый", "новый");
    expect(body).toEqual({ current: "старый", next: "новый" });
  });

  it("отказ входа — KpApiError с текстом сервера", async () => {
    stubFetch(() => reply(401, { error: "Неверная почта или пароль" }));
    await expect(login("a@b.ru", "pw")).rejects.toMatchObject({ message: "Неверная почта или пароль" });
  });
});
