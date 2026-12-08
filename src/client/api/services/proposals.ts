import { array, Infer, unknown } from "superstruct";
import { shape } from "@shared/shape";
import {
  proposalInput,
  proposalRowShape,
  proposalsListShape,
  type ProposalRow,
  type ProposalsList,
} from "@shared/contracts/proposals.shape";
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

/**
 * Запись КП из конструктора: тело приводится схемой proposalInput до отправки, ответ — строка
 * реестра с серверными итогами и клиентскими суммами для сверки. Дубль чужой сделки — 409.
 */
export const createProposal = (input: unknown): Promise<ProposalRow> =>
  request("/api/proposals", proposalRowShape, { method: "POST", body: JSON.stringify(proposalInput.create(input)) });

/** Карточка сохранённого КП: строка реестра со снимком сделки, состав и снимок расчёта. */
export const cardShape = shape({ row: proposalRowShape, items: array(unknown()), calc: unknown() });
export type ProposalCard = Infer<typeof cardShape>;

export const getCard = (id: string): Promise<ProposalCard> =>
  request(`/api/proposals/${encodeURIComponent(id)}/card`, cardShape);
