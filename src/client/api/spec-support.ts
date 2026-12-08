import { mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter, type RouteRecordRaw } from "vue-router";
import { vi } from "vitest";
import type { Component } from "vue";
import type { SessionUserJson } from "@shared/contracts/session.shape";

/**
 * Подставки для спек: учётка с дефолтами, ответ fetch и подмена глобального fetch.
 * Один дом у этих помощников — копии в разных спектах разъехались бы молча.
 */

/** Пустой соседний маршрут: видам нужны заглушки вместо реальных разделов */
export const Blank = { template: "<div/>" };

/** Монтирует вид под тестом на memory-роутере: маршруты и query — аргументы вызова */
export const mountView = async (
  view: Component,
  routes: RouteRecordRaw[],
  query: Record<string, string> = {},
): Promise<{ wrapper: ReturnType<typeof mount>; router: ReturnType<typeof createRouter> }> => {
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push({ path: routes[0]?.path ?? "/", query });
  await router.isReady();
  return { wrapper: mount(view, { global: { plugins: [router] } }), router };
};

export const userJson = (overrides: Partial<SessionUserJson> = {}): SessionUserJson => ({
  id: 1,
  email: "user@skorozvon.ru",
  fullName: null,
  role: "manager",
  departments: [],
  managerId: null,
  isActive: true,
  mustChangePassword: false,
  lockedUntil: null,
  lastLoginAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: null,
  ...overrides,
});

/** Ответ, совместимый с Response там, где request читает ok/status/json. */
export const reply = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

export const stubFetch = (handler: (path: string, init?: RequestInit) => Promise<Response> | Response): void => {
  vi.stubGlobal("fetch", handler);
};
