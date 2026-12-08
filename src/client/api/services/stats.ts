import { statsShape, type StatsResponse } from "@shared/contracts/proposals.shape";
import { request } from "../core";

/** Окно отчёта и обзора: from/to в формате YYYY-MM-DD, пустое окно = вся история (решает сервер). */
export type StatsWindow = { from?: string; to?: string };

const windowQuery = (window: StatsWindow): string => {
  const params = new URLSearchParams();
  if (window.from) params.set("from", window.from);
  if (window.to) params.set("to", window.to);
  const query = params.toString();
  return query ? `?${query}` : "";
};

export const getStats = (window: StatsWindow = {}): Promise<StatsResponse> =>
  request(`/api/stats${windowQuery(window)}`, statsShape);
