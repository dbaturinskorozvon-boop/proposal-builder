import {
  createdUserShape,
  issuedPasswordShape,
  unlockShape,
  usersListShape,
  type CreatedUser,
  type IssuedPassword,
  type UsersList,
} from "@shared/contracts/users.shape";
import { userShape, type SessionUserJson } from "@shared/contracts/session.shape";
import { request } from "../core";

/** Роль из общей таблицы: клиент не выдумывает новых ролей. */
export type UserRole = "superadmin" | "rop" | "manager";

/** Черновик учётки: пароль необязателен — сервер сгенерирует и покажет один раз. */
export type CreateUserDraft = {
  email: string;
  fullName?: string | null;
  role: UserRole;
  departments?: string[];
  password?: string;
};

/** Точечное обновление: переданы только изменённые поля, сервер применит их по одному. */
export type UpdateUserPatch = {
  fullName?: string | null;
  role?: UserRole;
  departments?: string[];
  managerId?: number | null;
  isActive?: boolean;
};

/**
 * Учётки: список, создание, точечное обновление, сброс пароля и разблокировка.
 * Пароль выдаётся сервером и показывается один раз — клиент его не хранит.
 */
export const listUsers = (): Promise<UsersList> => request("/api/users", usersListShape);

export const createUser = (input: CreateUserDraft): Promise<CreatedUser> =>
  request("/api/users", createdUserShape, { method: "POST", body: JSON.stringify(input) });

export const updateUser = (id: number, patch: UpdateUserPatch): Promise<SessionUserJson> =>
  request(`/api/users/${id}`, userShape, { method: "PATCH", body: JSON.stringify(patch) });

export const resetPassword = (id: number, password?: string): Promise<IssuedPassword> =>
  request(`/api/users/${id}/password`, issuedPasswordShape, {
    method: "POST",
    body: JSON.stringify(password ? { password } : {}),
  });

export const unlockUser = (id: number): Promise<{ ok: boolean }> =>
  request(`/api/users/${id}/unlock`, unlockShape, { method: "POST" });
