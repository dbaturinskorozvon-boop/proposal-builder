import type { Infer } from "superstruct";
import { int, list, maybeNumber, nullableText, shape, text } from "../shared/shape";

/**
 * Строка журнала и огибающая /api/audit: фильтры (action, actor, from, to) и пагинация
 * живут на сервере, клиент получает готовые rows + total.
 */
export const auditRowShape = shape({
  id: int(),
  userId: maybeNumber(),
  actorEmail: text(),
  action: text(),
  payload: nullableText(),
  ip: nullableText(),
  createdAt: text(),
});
export type AuditRow = Infer<typeof auditRowShape>;

export const auditListShape = shape({
  rows: list(auditRowShape),
  total: int(),
  limit: int(),
  offset: int(),
});
export type AuditList = Infer<typeof auditListShape>;
