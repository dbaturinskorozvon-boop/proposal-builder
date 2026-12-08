import { proposalsListShape, type ProposalsList } from "@shared/contracts/proposals.shape";
import { request, searchQuery } from "../core";

/** Фильтры реестра и отчёта: окно, менеджер и пагинация живут на сервере. */
export type ProposalsQuery = {
  from?: string;
  to?: string;
  manager?: string;
  limit?: number;
  offset?: number;
};

export const listProposals = (params: ProposalsQuery = {}): Promise<ProposalsList> =>
  request(`/api/proposals${searchQuery(params)}`, proposalsListShape);

/** Ссылка выгрузки CSV: скачивает браузер, сессия уходит cookie'й. */
export const exportCsvHref = (params: ProposalsQuery = {}): string => `/api/export/proposals.csv${searchQuery(params)}`;
