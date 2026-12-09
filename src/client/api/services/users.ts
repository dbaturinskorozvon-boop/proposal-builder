import {
  createdUserShape,
  issuedPasswordShape,
  unlockShape,
  usersListShape,
  type CreatedUser,
  type CreateUserInput,
  type IssuedPassword,
  type UpdateUserInput,
  type UsersList,
} from "@models/users.model";
import { userShape, type SessionUserJson } from "@models/session.model";
import { request } from "../core";

/** Роль из общей таблицы: клиент не выдумывает новых ролей. */
import type { Role as UserRole } from "@models/roles.model";

export type { UserRole };

/**
 * Черновик учётки: часть тела создания — сервер доприведёт дефолты по createUserShape.
 * Тип выводится из схемы (Partial<Infer>), чтобы поля клиента не расходились с сервером.
 * Пароль необязателен — сервер сгенерирует и покажет один раз.
 */
export type CreateUserDraft = Partial<CreateUserInput>;

/**
 * Точечное обновление: переданы только изменённые поля, сервер применит их по одному.
 * Часть тела обновления из схемы (Partial<Infer<typeof updateUserShape>>) — поля не дублируем вручную.
 */
export type UpdateUserPatch = Partial<UpdateUserInput>;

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
