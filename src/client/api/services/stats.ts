import { statsShape, type StatsResponse } from "@models/proposals.model";
import { request, searchQuery } from "../core";

/** Окно отчёта и обзора: from/to в формате YYYY-MM-DD, пустое окно = вся история (решает сервер). */
export type StatsWindow = { from?: string; to?: string };

export const getStats = (window: StatsWindow = {}): Promise<StatsResponse> =>
  request(`/api/stats${searchQuery(window)}`, statsShape);
