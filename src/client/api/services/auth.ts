import { changePasswordShape, loginShape, type LoginInput } from "@shared/contracts/auth.shape";
import { okShape, userShape, type OkResponse, type SessionUserJson } from "@shared/contracts/session.shape";
import { request } from "../core";

/**
 * Сервис входа и сессии. Тела уходят через схему входа (приведение до отправки —
 * поля никогда не «undefined посреди JSON»), ответы приводятся схемой ответа.
 */
export const login = async (email: string, password: string): Promise<SessionUserJson> => {
  const input: LoginInput = loginShape.create({ email, password });
  return request("/api/login", userShape, { method: "POST", body: JSON.stringify(input) });
};

export const me = (): Promise<SessionUserJson> => request("/api/me", userShape);

export const logout = async (): Promise<OkResponse> => request("/api/logout", okShape, { method: "POST" });

export const changePassword = async (current: string, next: string): Promise<OkResponse> => {
  const input = changePasswordShape.create({ current, next });
  return request("/api/password", okShape, { method: "POST", body: JSON.stringify(input) });
};
