import { afterEach, describe, expect, it, vi } from "vitest";
import { object } from "superstruct";
import { int, text } from "@shared/shape";
import { okShape } from "@shared/contracts/session.shape";
import { KpApiError, request, searchQuery, setUnauthorizedHandler } from "./core";
import { reply, stubFetch } from "./spec-support";

const sampleShape = object({ id: int(), name: text("") });

describe("searchQuery", () => {
  it("пропускает пустое и undefined, остальное кодирует", () => {
    expect(searchQuery({ page: 1, skip: undefined, empty: "", q: "a b" })).toBe("?page=1&q=a+b");
  });

  it("без параметров — пустая строка, а не «?»", () => {
    expect(searchQuery({})).toBe("");
  });
});

describe("request", () => {
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it("приводит тело успешного ответа схемой", async () => {
    stubFetch(() => reply(200, { id: "7", name: "x" }));
    expect(await request("/x", sampleShape)).toEqual({ id: 7, name: "x" });
  });

  it("отказ сервера — человеческий текст из {error}", async () => {
    stubFetch(() => reply(400, { error: "Укажите компанию" }));
    await expect(request("/x", sampleShape)).rejects.toMatchObject({ status: 400, message: "Укажите компанию" });
  });

  it("{message} читается наравне с {error}", async () => {
    stubFetch(() => reply(422, { message: "Пароль короче восьми" }));
    await expect(request("/x", sampleShape)).rejects.toMatchObject({ status: 422, message: "Пароль короче восьми" });
  });

  it("5xx без тела — своя формулировка, без внутренностей", async () => {
    stubFetch(
      () => ({ ok: false, status: 502, json: async () => Promise.reject(new Error("html")) }) as unknown as Response,
    );
    await expect(request("/x", sampleShape)).rejects.toMatchObject({
      status: 502,
      message: "Ошибка сервера, попробуйте позже",
    });
  });

  it("обрыв сети — статус 0 и своя формулировка", async () => {
    stubFetch(() => Promise.reject(new TypeError("fetch failed")));
    await expect(request("/x", sampleShape)).rejects.toMatchObject({
      status: 0,
      message: "Сервер недоступен: проверьте сеть",
    });
  });

  it("401 зовёт хук неавторизованных", async () => {
    let called = 0;
    setUnauthorizedHandler(() => {
      called += 1;
    });
    stubFetch(() => reply(401, { error: "нужен вход" }));
    await expect(request("/x", sampleShape)).rejects.toBeInstanceOf(KpApiError);
    expect(called).toBe(1);
  });

  it("тело запроса уходит JSON с content-type", async () => {
    let init: RequestInit | undefined;
    stubFetch((_path, passed) => {
      init = passed;
      return reply(200, { ok: true });
    });
    await request("/x", okShape, { method: "POST", body: "{}" });
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });
});
