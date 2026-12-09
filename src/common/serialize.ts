import { AuditLog } from "../entities/audit-log.entity";
import { Proposal } from "../entities/proposal.entity";
import { User } from "../entities/user.entity";
import { parseJsonArray, snapshotNames } from "./utils";
import type { SessionUserJson } from "../models/session.model";

/** SQLite хранит флаги целыми, фронт ждёт true/false — приводим в одном месте. */
export const toBool = (value: number | null | undefined): boolean => Number(value) === 1;

export function toUserJson(user: User): SessionUserJson {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    departments: parseJsonArray(user.departments),
    managerId: user.managerId ?? null,
    isActive: toBool(user.isActive),
    mustChangePassword: toBool(user.mustChangePassword),
    lockedUntil: user.lockedUntil ?? null,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt ?? null,
  };
}

export function toProposalJson(row: Proposal) {
  let composition: unknown = null;
  try {
    composition = row.composition ? JSON.parse(row.composition) : null;
  } catch {
    composition = null;
  }
  // клиентские суммы из формы живут рядом с серверным пересчётом (ТЗ 3.4): расхождение видно,
  // но не теряется — старые записи без пересчёта его не имеют
  let clientTotals: { productTotal?: number; extrasTotal?: number; total?: number } | null = null;
  try {
    clientTotals = row.clientTotals ? JSON.parse(row.clientTotals) : null;
  } catch {
    clientTotals = null;
  }
  const totalsMismatch =
    clientTotals !== null &&
    (Math.abs((clientTotals.total ?? 0) - row.total) > 1 ||
      Math.abs((clientTotals.productTotal ?? 0) - row.productTotal) > 1 ||
      Math.abs((clientTotals.extrasTotal ?? 0) - row.extrasTotal) > 1);
  return {
    id: row.id,
    createdAt: row.createdAt,
    dayLocal: row.dayLocal,
    status: row.status,
    managerId: row.managerId,
    managerName: row.managerName,
    departmentKey: row.departmentKey,
    managerDepartments: parseJsonArray(row.managerDepartments),
    ropSnapshot: snapshotNames(row.ropSnapshot),
    company: row.company,
    proposalType: row.proposalType,
    dealUrl: row.dealUrl,
    dealId: row.dealId,
    dealKey: row.dealKey,
    version: row.versionNumber,
    isLatest: toBool(row.isLatest),
    productTotal: row.productTotal,
    extrasTotal: row.extrasTotal,
    total: row.total,
    addonsCount: row.addonsCount,
    discountAmount: row.discountAmount,
    priceVersion: row.priceVersion,
    composition,
    clientTotals,
    totalsMismatch,
    source: row.source,
    ip: row.ip,
    userId: row.userId,
  };
}

export function toAuditJson(row: AuditLog) {
  let payload: unknown = null;
  try {
    payload = row.payload ? JSON.parse(row.payload) : null;
  } catch {
    payload = row.payload;
  }
  return {
    id: row.id,
    userId: row.userId,
    actorEmail: row.actorEmail,
    action: row.action,
    payload,
    ip: row.ip,
    createdAt: row.createdAt,
  };
}

/** поля пользователя для /api/me: то же, что в списке, плюс роль крупным планом */
export const toMeJson = (user: User) => ({ ...toUserJson(user), role: user.role });
