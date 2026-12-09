import type { Infer } from "superstruct";
import { flag, int, list, maybeNumber, nullableText, oneOf, shape, text } from "../shared/shape";
import { roles } from "./roles.model";

/**
 * Ответ сервера о учётке: плоский JSON `/api/me` и `/api/login` (toUserJson на сервере).
 * Фронту тип берётся из этой схемы — рукописный интерфейс тут был бы второй правдой.
 */
export const userShape = shape({
  id: int(),
  email: text(),
  fullName: nullableText(),
  role: oneOf(roles, "manager"),
  departments: list(text()),
  managerId: maybeNumber(),
  isActive: flag(),
  mustChangePassword: flag(),
  lockedUntil: nullableText(),
  lastLoginAt: nullableText(),
  createdAt: text(),
  updatedAt: nullableText(),
});
export type SessionUserJson = Infer<typeof userShape>;

/** Тело успешного действия без данных: { ok: true }. */
export const okShape = shape({ ok: flag() });
export type OkResponse = Infer<typeof okShape>;
