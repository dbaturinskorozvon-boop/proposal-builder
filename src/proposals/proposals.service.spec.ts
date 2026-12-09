import { describe, expect, it, vi } from "vitest";
import { ProposalsService } from "./proposals.service";

type Ctor = ConstructorParameters<typeof ProposalsService>;
type CreateDto = Parameters<ProposalsService["create"]>[0];
type CreateUser = Parameters<ProposalsService["create"]>[1];

const VALID_DEAL = "https://skorozvon.amocrm.ru/leads/detail/12345";

/**
 * ProposalsService с подставными репозиториями. Нас интересуют только два правила create():
 * дубль по сделке ( authorOf сверяет автора ) и версионирование ( versionNumber = max+1 ).
 * Остальные зависимости (items/amocrm/users/catalog) — заглушки, в этих путях не используются.
 */
function makeProposalsService(
  opts: { clash?: Array<Record<string, unknown>>; previous?: Array<{ versionNumber: number }> } = {},
) {
  const clashFind = vi.fn().mockResolvedValue(opts.clash ?? []);
  const repoMock = {
    findOneBy: vi.fn().mockResolvedValue(null),
    find: vi.fn().mockResolvedValue(opts.previous ?? []),
    update: vi.fn().mockResolvedValue(undefined),
    insert: vi.fn().mockResolvedValue(undefined),
  };
  const mockManager = { getRepository: vi.fn(() => repoMock) };
  const txFn = vi.fn(async (cb: (m: unknown) => Promise<unknown>) => cb(mockManager));
  const proposals = { find: clashFind, manager: { transaction: txFn } };
  const users = { find: vi.fn().mockResolvedValue([]) };
  const audit = { write: vi.fn().mockResolvedValue(undefined) };
  const catalog = { current: vi.fn().mockResolvedValue({ body: "{}", sha: "pricesha123456789" }) };
  const svc = new ProposalsService(
    proposals as unknown as Ctor[0],
    {} as unknown as Ctor[1],
    users as unknown as Ctor[2],
    audit as unknown as Ctor[3],
    catalog as unknown as Ctor[4],
    {} as unknown as Ctor[5],
  );
  return { svc, clashFind, repoMock, audit, txFn };
}

const dto = (over: Record<string, unknown> = {}) =>
  ({ company: "ООО Тест", dealUrl: VALID_DEAL, status: "issued", ...over }) as unknown as CreateDto;

const managerUser = {
  role: "manager",
  id: 5,
  managerId: null,
  departments: [],
  fullName: null,
} as unknown as CreateUser;

const otherAuthorDeal = [
  { managerId: "mgr-x", userId: 9, managerName: "Иванов", createdAt: "2026-01-01T00:00:00.000Z", company: "Другая" },
];

describe("ProposalsService.create — дубль-логика по сделке (ТЗ 3.3)", () => {
  it("Чужое КП по сделке, пользователь не суперадмин → Conflict с именем автора", async () => {
    const { svc } = makeProposalsService({ clash: otherAuthorDeal });
    await expect(svc.create(dto(), managerUser, null)).rejects.toThrow("По этой сделке КП уже выставил Иванов");
  });

  it("Суперадмин с allowDuplicate → аудит proposal.duplicate_allowed и запись проходит", async () => {
    const { svc, audit, repoMock } = makeProposalsService({ clash: otherAuthorDeal });
    const superadmin = {
      role: "superadmin",
      id: 1,
      managerId: null,
      departments: [],
      fullName: null,
    } as unknown as CreateUser;
    const result = await svc.create(dto({ allowDuplicate: true }), superadmin, "1.2.3.4");
    expect(audit.write.mock.calls.map((c) => c[1])).toContain("proposal.duplicate_allowed");
    expect(repoMock.insert).toHaveBeenCalled();
    expect(result.isLatest).toBe(true);
  });

  it("Дубля нет → транзакция запущена, строка вставлена", async () => {
    const { svc, txFn, repoMock } = makeProposalsService({ clash: [] });
    await svc.create(dto(), managerUser, null);
    expect(txFn).toHaveBeenCalled();
    expect(repoMock.insert).toHaveBeenCalled();
  });
});

describe("ProposalsService.create — версионирование КП (ТЗ 3.5)", () => {
  it("Две прошлые версии → новая версия 3, прошлые помечены isLatest=0", async () => {
    const { svc, repoMock } = makeProposalsService({
      clash: [],
      previous: [{ versionNumber: 1 }, { versionNumber: 2 }],
    });
    const result = await svc.create(dto(), managerUser, null);
    expect(result.version).toBe(3);
    expect(repoMock.update).toHaveBeenCalledWith({ dealKey: "deal:12345" }, { isLatest: 0 });
  });

  it("Прошлых версий нет → версия 1, update не вызывается", async () => {
    const { svc, repoMock } = makeProposalsService({ clash: [], previous: [] });
    const result = await svc.create(dto(), managerUser, null);
    expect(result.version).toBe(1);
    expect(repoMock.update).not.toHaveBeenCalled();
  });

  it("КП с таким id уже есть → Conflict «уже записано»", async () => {
    const { svc, repoMock } = makeProposalsService({ clash: [] });
    repoMock.findOneBy.mockResolvedValue({ id: "dup" });
    await expect(svc.create(dto({ id: "dup" }), managerUser, null)).rejects.toThrow(
      "КП с таким идентификатором уже записано",
    );
  });
});
