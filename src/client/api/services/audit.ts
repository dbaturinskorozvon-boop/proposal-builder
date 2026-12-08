import { auditListShape, type AuditList } from "@shared/contracts/audit.shape";
import { request, searchQuery } from "../core";

/** Фильтры журнала: действие, actor и окно дат; пагинация серверная. */
export type AuditQuery = {
  action?: string;
  actor?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
};

export const listAudit = (params: AuditQuery = {}): Promise<AuditList> =>
  request(`/api/audit${searchQuery(params)}`, auditListShape);
