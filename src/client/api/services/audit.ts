import { auditListShape, type AuditList } from "@shared/contracts/audit.shape";
import { request } from "../core";

/** Фильтры журнала: действие, actor и окно дат; пагинация серверная. */
export type AuditQuery = {
  action?: string;
  actor?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
};

const query = (params: AuditQuery): string => {
  const search = new URLSearchParams();
  if (params.action) search.set("action", params.action);
  if (params.actor) search.set("actor", params.actor);
  if (params.from) search.set("from", params.from);
  if (params.to) search.set("to", params.to);
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  if (params.offset !== undefined) search.set("offset", String(params.offset));
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const listAudit = (params: AuditQuery = {}): Promise<AuditList> =>
  request(`/api/audit${query(params)}`, auditListShape);
