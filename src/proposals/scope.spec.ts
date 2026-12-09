import { describe, expect, it, vi } from "vitest";
import { applyScope } from "./scope";

// Мокаем Brackets из typeorm: он единственный рантайм-импорт в scope.ts (SelectQueryBuilder,
// Proposal, SessionUser — типы, esbuild их срежет). Фиктируем where/orWhere внутри скобок.
vi.mock("typeorm", () => ({
  Brackets: class {
    clauses: Array<{ kind: "where" | "orWhere"; sql: string; params?: unknown }> = [];
    constructor(cb?: (qb: unknown) => void) {
      if (typeof cb === "function") {
        cb({
          where: (sql: string, params?: unknown) => this.clauses.push({ kind: "where", sql, params }),
          orWhere: (sql: string, params?: unknown) => this.clauses.push({ kind: "orWhere", sql, params }),
        });
      }
    }
  },
}));

type Qb = Parameters<typeof applyScope>[0];
type User = Parameters<typeof applyScope>[1];

type Call = { sql: unknown; params?: unknown };
type BracketsLike = { clauses: Array<{ kind: string; sql: string; params?: unknown }> };

/** Фейковый query builder: пишет каждый andWhere (строку или объект Brackets) + параметры. */
function makeQb() {
  const calls: Call[] = [];
  const qb = {
    calls,
    andWhere(sql: unknown, params?: unknown) {
      calls.push({ sql, params });
      return qb;
    },
  };
  return { qb: qb as unknown as Qb, calls };
}

const asBrackets = (call: Call): BracketsLike => call.sql as BracketsLike;

describe("applyScope — видимость записей по роли", () => {
  it("manager: сужает до своих строк (userId/managerId), параметры уходят в andWhere", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, { role: "manager", id: 5, managerId: "mgr1", departments: [] } as unknown as User, {});
    expect(calls).toHaveLength(1);
    expect(asBrackets(calls[0]).clauses.map((c) => [c.kind, c.sql])).toEqual([
      ["orWhere", "p.userId = :me"],
      ["orWhere", "p.managerId = :myManager"],
    ]);
    expect(calls[0].params).toEqual({ me: 5, myManager: "mgr1" });
  });

  it("manager без id/managerId → 1 = 0 (никто не видит чужого)", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, { role: "manager", id: null, managerId: null, departments: [] } as unknown as User, {});
    expect(calls[0].sql).toBe("1 = 0");
  });

  it("rop: свои отделы + себя", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, { role: "rop", id: 7, managerId: null, departments: ["kor2", "discovery"] } as unknown as User, {});
    expect(asBrackets(calls[0]).clauses).toEqual([
      { kind: "where", sql: "p.departmentKey IN (:...ropKeys)", params: { ropKeys: ["kor2", "discovery"] } },
      { kind: "orWhere", sql: "p.userId = :ropSelf", params: { ropSelf: 7 } },
    ]);
  });

  it("rop без отделов → только себя", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, { role: "rop", id: 7, managerId: null, departments: [] } as unknown as User, {});
    expect(calls[0].sql).toBe("p.userId = :ropSelf");
    expect(calls[0].params).toEqual({ ropSelf: 7 });
  });

  it("rop без id и отделов → 1 = 0", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, { role: "rop", id: null, managerId: null, departments: [] } as unknown as User, {});
    expect(calls[0].sql).toBe("1 = 0");
  });

  it("superadmin: ролью ничего не ограничивается", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, { role: "superadmin", id: 1, managerId: null, departments: [] } as unknown as User, {});
    expect(calls).toHaveLength(0);
  });
});

describe("applyScope — фильтры", () => {
  const admin = { role: "superadmin", id: 1, managerId: null, departments: [] } as unknown as User;

  it("корректные даты → dayLocal >= from и <= to", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, admin, { from: "2026-01-01", to: "2026-12-31" });
    expect(calls).toEqual([
      { sql: "p.dayLocal >= :from", params: { from: "2026-01-01" } },
      { sql: "p.dayLocal <= :to", params: { to: "2026-12-31" } },
    ]);
  });

  it("битая дата отбрасывается, валидная — применяется", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, admin, { from: "не дата", to: "2026-12-31" });
    expect(calls).toEqual([{ sql: "p.dayLocal <= :to", params: { to: "2026-12-31" } }]);
  });

  it("department / hasAddons / manager / dealId / id — порядок как в коде", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, admin, { department: "kor2", hasAddons: "yes", manager: "9", dealId: "123", id: "abc" });
    expect(calls.map((c) => [c.sql, c.params])).toEqual([
      ["p.departmentKey = :department", { department: "kor2" }],
      ["(p.addonsCount > 0 OR p.extrasTotal > 0)", undefined],
      ["p.managerId = :manager", { manager: "9" }],
      ["p.dealId = :dealId", { dealId: 123 }],
      ["p.id = :id", { id: "abc" }],
    ]);
  });

  it("company: трим, нижний регистр, LIKE %…%", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, admin, { company: "  Acme  " });
    expect(calls).toEqual([{ sql: "p.companyNorm LIKE :company", params: { company: "%acme%" } }]);
  });

  it("q: одна нормализованная колонка searchNorm, LIKE %…% в нижнем регистре", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, admin, { q: " Query " });
    expect(calls).toEqual([{ sql: "p.searchNorm LIKE :q", params: { q: "%query%" } }]);
  });

  it("пустые фильтры → ни одного условия", () => {
    const { qb, calls } = makeQb();
    applyScope(qb, admin, { company: "   ", q: "", department: "", dealId: "" });
    expect(calls).toHaveLength(0);
  });
});
