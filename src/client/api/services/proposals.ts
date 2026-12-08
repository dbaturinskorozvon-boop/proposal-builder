import { proposalsListShape, type ProposalsList } from "@shared/contracts/proposals.shape";
import { request } from "../core";

/** Фильтры реестра и отчёта: окно, менеджер и пагинация живут на сервере. */
export type ProposalsQuery = {
  from?: string;
  to?: string;
  manager?: string;
  limit?: number;
  offset?: number;
};

const query = (params: ProposalsQuery): string => {
  const search = new URLSearchParams();
  if (params.from) search.set("from", params.from);
  if (params.to) search.set("to", params.to);
  if (params.manager) search.set("manager", params.manager);
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  if (params.offset !== undefined) search.set("offset", String(params.offset));
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const listProposals = (params: ProposalsQuery = {}): Promise<ProposalsList> =>
  request(`/api/proposals${query(params)}`, proposalsListShape);

/** Ссылка выгрузки CSV: скачивает браузер, сессия уходит cookie'й. */
export const exportCsvHref = (params: ProposalsQuery = {}): string => `/api/export/proposals.csv${query(params)}`;
