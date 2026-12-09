import type { Infer } from "superstruct";
import { union } from "superstruct";
import { flag, list, maybe, maybeNumber, nullableText, oneOf, shape, text } from "../shared/shape";
import { userShape } from "./session.model";
import { roles } from "./roles.model";

export { roles };

/**
 * Тело создания учётки. Схема приводит любое тело к виду (email вместо числа — строка,
 * null — объект с дефолтами); уникальность email, длина пароля и допустимость роли
 * проверяет сервис — там один человеческий 400 на отказ.
 */
export const createUserShape = shape({
  email: text(""),
  fullName: nullableText(),
  /** админка и старые скрипты шлют full_name — принимаем оба написания */
  full_name: nullableText(),
  role: oneOf(roles, ""),
  departments: list(text("")),
  managerId: maybeNumber(),
  /** без пароля выдадим сгенерированный, его покажут один раз */
  password: text(""),
});
export type CreateUserInput = Infer<typeof createUserShape>;

/**
 * Обновление: отсутствие поля остаётся undefined — сервис применяет только переданное.
 * Поэтому поля обёрнуты в optional(): без него дефолт схемы («false», «») затирал бы учётку.
 */
export const updateUserShape = shape({
  fullName: maybe(nullableText()),
  role: maybe(oneOf(roles, "")),
  departments: maybe(list(text(""))),
  managerId: maybe(maybeNumber()),
  isActive: maybe(flag()),
});
export type UpdateUserInput = Infer<typeof updateUserShape>;

export const resetPasswordShape = shape({
  /** без пароля выдадим сгенерированный, его покажут один раз */
  password: text(""),
});
export type ResetPasswordInput = Infer<typeof resetPasswordShape>;

/**
 * Ответы разделов «Пользователи»: список учёток, выданный пароль (однократно) и факт разблокировки.
 * Пароль приходит только когда сервер его сгенерировал или принял явный — иначе поля нет.
 */
export const usersListShape = shape({ rows: list(userShape) });
export type UsersList = Infer<typeof usersListShape>;

export const issuedPasswordShape = shape({ password: text(), generated: flag() });
export type IssuedPassword = Infer<typeof issuedPasswordShape>;

/** Создание: сервер возвращает учётку, а при сгенерированном пароле — ещё и его. */
export const createdUserShape = union([userShape, issuedPasswordShape]);
export type CreatedUser = Infer<typeof createdUserShape>;

export const unlockShape = shape({ ok: flag() });
