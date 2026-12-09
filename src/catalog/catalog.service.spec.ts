import { describe, expect, it, vi } from "vitest";
import { CatalogService } from "./catalog.service";
import { sha256 } from "../common/utils";

type Ctor = ConstructorParameters<typeof CatalogService>;
type SaveUser = Parameters<CatalogService["save"]>[3];

/** Сервис с подставными репозиториями и журналом: нас интересует только логика sha. */
function makeCatalogService() {
  const docs = { findOne: vi.fn(), save: vi.fn().mockResolvedValue(undefined) };
  const history = {
    findOne: vi.fn().mockResolvedValue(null),
    insert: vi.fn().mockResolvedValue(undefined),
    find: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  const audit = { write: vi.fn().mockResolvedValue(undefined) };
  const svc = new CatalogService(
    docs as unknown as Ctor[0],
    history as unknown as Ctor[1],
    audit as unknown as Ctor[2],
  );
  return { svc, docs, history, audit };
}

/** Минимальный валидный справочник: все обязательные разделы на месте, managers непустой. */
const validCatalog = () => ({
  managers: [{ id: "m1" }],
  features: [],
  specialOffers: [],
  bonuses: [],
  clientProblems: [],
  discoveryProducts: [],
  sharedContacts: {},
  clientLogos: {},
  tariffs: { base: {} },
});

const user = { email: "admin@skorozvon.ru" } as unknown as SaveUser;

describe("CatalogService.save — sha-защита справочника", () => {
  it("без sha → BadRequest, к базе не обращается", async () => {
    const { svc, docs } = makeCatalogService();
    await expect(svc.save(JSON.stringify(validCatalog()), "", "правка", user, null)).rejects.toThrow("Нужен sha");
    expect(docs.findOne).not.toHaveBeenCalled();
  });

  it("sha не совпал с сохранённым → Conflict (правку коллеги нельзя затереть)", async () => {
    const { svc, docs } = makeCatalogService();
    docs.findOne.mockResolvedValue({ sha: "stored-sha", body: "{}", updatedAt: "t", updatedBy: "u" });
    await expect(svc.save(JSON.stringify(validCatalog()), "other-sha", "m", user, null)).rejects.toThrow(
      "Документ изменился параллельно",
    );
    expect(docs.save).not.toHaveBeenCalled();
  });

  it("sha совпал → сохранение проходит, отдаётся новый sha, пишется аудит", async () => {
    const { svc, docs, audit } = makeCatalogService();
    docs.findOne.mockResolvedValue({ sha: "abc123", body: "старое", updatedAt: "t", updatedBy: "u" });
    const content = JSON.stringify(validCatalog());
    const result = await svc.save(content, "abc123", "правка", user, "1.2.3.4");
    expect(result.sha).toBe(sha256(content));
    expect(docs.save).toHaveBeenCalled();
    expect(audit.write).toHaveBeenCalled();
  });

  it("битый справочник (нет раздела) при верном sha → BadRequest «Сохранение отклонено»", async () => {
    const { svc, docs } = makeCatalogService();
    docs.findOne.mockResolvedValue(null); // первая запись: сверять sha не с чем
    await expect(svc.save(JSON.stringify({ managers: [] }), "x", "m", user, null)).rejects.toThrow(
      "Сохранение отклонено",
    );
    expect(docs.save).not.toHaveBeenCalled();
  });

  it("пустое содержимое → BadRequest ещё до sha-сверки", async () => {
    const { svc } = makeCatalogService();
    await expect(svc.save("", "abc", "m", user, null)).rejects.toThrow("Пустой запрос");
  });
});
