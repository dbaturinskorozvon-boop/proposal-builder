import type { Infer } from "superstruct";
import { flag, list, maybe, maybeNumber, nullableText, oneOf, shape, text } from "../../shape/shape";

export const roles = ["superadmin", "rop", "manager"];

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
