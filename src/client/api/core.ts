import type { Struct } from "superstruct";

/**
 * Ядро API-клиента: один fetch-путь для всех сервисов.
 *
 * Ошибки сервера приходят как {error} или {message} — читаем оба поля, как читал legacy api();
 * 5xx и сетевой обрыв получают свою человеческую формулировку и не выдают внутренностей.
 * Тело успешного ответа приводится схемой superstruct: тип ответа = Infer схемы, а не догадка.
 */
export class KpApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "KpApiError";
  }
}

/** Что делать при 401: роутер ставит сюда переход на страницу входа (гард сессии). */
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null): void => {
  onUnauthorized = handler;
};

/**
 * Query-строка для фильтров: undefined и пустые строки пропускаются, значения приводятся к
 * строкам. Один билдер на все сервисы, иначе копии разъедутся и фильтры перестанут совпадать.
 */
export const searchQuery = (params: Record<string, string | number | undefined>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

const errorMessage = (body: unknown, status: number): string => {
  if (body !== null && typeof body === "object") {
    const record = body as Record<string, unknown>;
    const raw = record.error ?? record.message;
    if (typeof raw === "string" && raw.trim()) return raw.trim();
  }
  return status >= 500 ? "Ошибка сервера, попробуйте позже" : "Запрос не выполнен";
};

export async function request<T>(path: string, schema: Struct<T, unknown>, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new KpApiError(0, "Сервер недоступен: проверьте сеть");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) onUnauthorized?.();
    throw new KpApiError(response.status, errorMessage(body, response.status));
  }
  return schema.create(body ?? {});
}
