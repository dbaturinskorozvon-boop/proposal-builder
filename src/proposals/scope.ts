import { Brackets, SelectQueryBuilder } from "typeorm";
import { Proposal } from "../entities/proposal.entity";
import { SessionUser } from "../common/access";

export interface Window {
  from?: string;
  to?: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dateValue = (value: unknown): string | undefined =>
  typeof value === "string" && DATE_RE.test(value) ? value : undefined;

/**
 * Видимость записей. Право задаёт роль, а не параметр запроса: фильтр department
 * сужает выборку, но не расширяет её (РОП не посмотрит чужой отдел строкой в URL).
 */
export function applyScope(
  query: SelectQueryBuilder<Proposal>,
  user: SessionUser,
  params: Window & Record<string, unknown>,
): void {
  if (user.role === "manager") {
    const mine: string[] = [];
    const mineParams: Record<string, unknown> = {};
    if (user.id) {
      mine.push("p.userId = :me");
      mineParams.me = user.id;
    }
    if (user.managerId) {
      mine.push("p.managerId = :myManager");
      mineParams.myManager = String(user.managerId);
    }
    query.andWhere(
      mine.length ? new Brackets((qb) => mine.forEach((clause) => qb.orWhere(clause))) : "1 = 0",
      mineParams,
    );
  } else if (user.role === "rop") {
    const keys = user.departments || [];
    if (keys.length) {
      query.andWhere(
        new Brackets((qb) => {
          qb.where("p.departmentKey IN (:...ropKeys)", { ropKeys: keys });
          if (user.id) qb.orWhere("p.userId = :ropSelf", { ropSelf: user.id });
        }),
      );
    } else if (user.id) {
      query.andWhere("p.userId = :ropSelf", { ropSelf: user.id });
    } else {
      query.andWhere("1 = 0");
    }
  }

  const from = dateValue(params.from);
  const to = dateValue(params.to);
  if (from) query.andWhere("p.dayLocal >= :from", { from });
  if (to) query.andWhere("p.dayLocal <= :to", { to });
  if (typeof params.department === "string" && params.department)
    query.andWhere("p.departmentKey = :department", { department: params.department });
  if (params.hasAddons === "yes") query.andWhere("(p.addonsCount > 0 OR p.extrasTotal > 0)");
  if (params.manager !== undefined && params.manager !== "")
    query.andWhere("p.managerId = :manager", {
      manager: String(params.manager),
    });
  if (typeof params.company === "string" && params.company.trim())
    query.andWhere("p.companyNorm LIKE :company", { company: `%${params.company.trim().toLowerCase()}%` });
  if (params.dealId !== undefined && params.dealId !== "")
    query.andWhere("p.dealId = :dealId", { dealId: Number(params.dealId) });
  if (typeof params.id === "string" && params.id) query.andWhere("p.id = :id", { id: params.id });
  if (params.q && typeof params.q === "string" && params.q.trim()) {
    const needle = `%${params.q.trim().toLowerCase()}%`;
    // одна нормализованная колонка вместо трёх lower(): lower() в SQLite не понимает кириллицу
    query.andWhere("p.searchNorm LIKE :q", { q: needle });
  }
}
