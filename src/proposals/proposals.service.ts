import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { Repository } from "typeorm";
import { Proposal } from "../entities/proposal.entity";
import { SessionUser } from "../common/access";
import { toProposalJson } from "../common/serialize";
import { dayLocal, dealKeyOf, nowIso } from "../common/utils";
import { dateTime } from "../common/format";
import { applyScope } from "./scope";
import { dealSnapshot, type DealSnapshot, type ProposalInput } from "./dto/proposal.shape";
import { AuditService } from "../audit/audit.service";
import { CatalogService } from "../catalog/catalog.service";
import { DEAL_LINK_ERROR, parseDealLink } from "./deal-link";
import { AmocrmService } from "../amocrm/amocrm.service";
import { DealSync } from "../entities/deal-sync.entity";

/** тип КП -> направление. Совпадает с DIRECTIONS в admin.js; если придёт неизвестный — пишем как есть. */
const TYPE_TO_DEPARTMENT: Record<string, string> = {
  skorozvon: "kor2",
  discovery: "discovery",
  active: "active",
  service: "service",
};

const toNumber = (value: unknown, fallback = 0): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const text = (value: unknown, max: number): string | null => {
  const trimmed = String(value === null || value === undefined ? "" : value).trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

/**
 * Кто выставил строку: менеджер, если он вписан, иначе учётка. По этому признаку и решаем,
 * чужое КП по сделке или своё: администратор, который выставил КП за менеджера, — не соперник.
 */
const authorOf = (row: Proposal): string =>
  row.managerId ?? (row.userId === null || row.userId === undefined ? "неизвестно" : `учётка ${row.userId}`);

@Injectable()
export class ProposalsService {
  constructor(
    @InjectRepository(Proposal) private readonly proposals: Repository<Proposal>,
    private readonly audit: AuditService,
    private readonly catalog: CatalogService,
    private readonly amocrm: AmocrmService,
  ) {}

  /**
   * Одна генерация = одна строка. Повтор для той же сделки — новая версия: предыдущие остаются
   * (ТЗ 3.5), последней становится свежая.
   *
   * Два поля берёт не из формы, а из сессии: автор (менеджер не может приписать КП другому)
   * и его направления. Ссылка на сделку обязательна — без неё реестр не понимает, одна это
   * сделка или две (ТЗ 3.3).
   */
  async create(dto: ProposalInput, user: SessionUser, ip: string | null) {
    const company = text(dto.company, 300);
    if (!company) throw new BadRequestException("Укажите компанию");

    const link = parseDealLink(dto.dealUrl);
    if (!link) throw new BadRequestException(DEAL_LINK_ERROR);
    const dealUrl = link.url;
    const dealId = link.dealId; // номер берём из ссылки, а не из поля: иначе им закрывали дубль

    const type = text(dto.proposalType, 40);
    const createdAt = text(dto.createdAt, 40) || nowIso();

    let managerId = dto.managerId === undefined || dto.managerId === null ? null : String(dto.managerId).slice(0, 40);
    let managerName = text(dto.managerName, 200);
    if (user.role === "manager") {
      // учётка менеджера привязана к строке справочника — ей и пишем; имя оставляем справочное,
      // только если в форме выбран тот же менеджер
      const bound = user.managerId === null || user.managerId === undefined ? null : String(user.managerId);
      const choseOwnRow = bound !== null && managerId === bound;
      managerId = bound;
      managerName = choseOwnRow && managerName ? managerName : user.fullName;
    }
    const managerDepartments =
      user.role === "manager"
        ? JSON.stringify((user.departments || []).map(String))
        : Array.isArray(dto.managerDepartments)
          ? JSON.stringify(dto.managerDepartments.map(String))
          : null;

    const row = new Proposal();
    row.id = text(dto.id, 80) || randomUUID();
    row.createdAt = createdAt;
    row.dayLocal = dayLocal(new Date(createdAt));
    row.status = (dto.status === "draft" ? "draft" : "issued") as Proposal["status"];
    row.managerId = managerId;
    row.managerName = managerName;
    row.departmentKey = text(dto.departmentKey, 40) || (type ? TYPE_TO_DEPARTMENT[type] || null : null);
    row.managerDepartments = managerDepartments;
    row.company = company;
    row.proposalType = type;
    row.dealUrl = dealUrl;
    row.dealId = dealId;
    row.dealKey = dealKeyOf({ dealId, company });
    row.productTotal = toNumber(dto.productTotal);
    row.extrasTotal = toNumber(dto.extrasTotal);
    row.total = toNumber(dto.total);
    row.addonsCount = dto.addonsCount;
    row.discountAmount = toNumber(dto.discountAmount);
    row.priceVersion = text(dto.priceVersion, 64) || (await this.catalog.current()).sha.slice(0, 12);
    row.composition = dto.composition === null ? null : JSON.stringify(dto.composition);
    row.itemsJson = dto.items === null ? null : JSON.stringify(dto.items);
    row.source = text(dto.source, 40) || (user.role === "manager" ? "builder" : "admin");
    row.ip = ip;
    row.userId = user.id ?? null;

    // дубль (ТЗ 3.3): по этой сделке уже есть КП другого автора. Повтор своего КП — это новая
    // версия, а чужое перекрывать нельзя: суммы по сделке должны принадлежать одному человеку.
    const clash = (await this.proposals.find({ where: { dealId } })).find((item) => authorOf(item) !== authorOf(row));
    if (clash) {
      if (user.role !== "superadmin" || dto.allowDuplicate !== true) {
        throw new ConflictException(
          `По этой сделке КП уже выставил ${clash.managerName || "менеджер без имени"} ` +
            `${dateTime(clash.createdAt)} (компания ${clash.company}). ` +
            `Повторная генерация станет новой версией; выставить вопреки может только администратор.`,
        );
      }
      await this.audit.write(
        user,
        "proposal.duplicate_allowed",
        { dealId, existed: clash.id, existedAuthor: clash.managerName, company },
        ip,
      );
    }

    await this.proposals.manager.transaction(async (manager) => {
      if (row.dealKey) {
        const previous = await manager.getRepository(Proposal).find({ where: { dealKey: row.dealKey } });
        row.versionNumber = previous.reduce((max, item) => Math.max(max, item.versionNumber), 0) + 1;
        if (previous.length) {
          await manager.getRepository(Proposal).update({ dealKey: row.dealKey }, { isLatest: 0 });
        }
      } else {
        row.versionNumber = 1;
      }
      row.isLatest = 1;
      await manager.getRepository(Proposal).save(row);
    });

    await this.audit.write(
      user,
      "proposal.create",
      { id: row.id, company, version: row.versionNumber, dealKey: row.dealKey },
      ip,
    );
    return { id: row.id, version: row.versionNumber, dealKey: row.dealKey, isLatest: true, status: row.status };
  }

  private builder(user: SessionUser, query: Record<string, unknown>) {
    const builder = this.proposals.createQueryBuilder("p");
    applyScope(builder, user, query);
    return builder.orderBy("p.createdAt", "DESC").addOrderBy("p.id", "DESC");
  }

  /** реестр: фильтрация, пагинация мягкая (лимит сверху, без номера страницы — экран прокруткой) */
  async list(user: SessionUser, query: Record<string, unknown>) {
    const limit = Math.min(Math.max(Number(query.limit) || 500, 1), 5000);
    const offset = Math.max(Number(query.offset) || 0, 0);
    const rows = await this.builder(user, query).take(limit).skip(offset).getMany();
    // к каждой строке прикладываем то, что знаем о сделке из amoCRM: этап, сумму, ответственного
    const snapshots = await this.amocrm.snapshotsFor(
      rows.map((row) => (row.dealId === null ? null : String(row.dealId))),
    );
    return {
      rows: rows.map((row) => ({ ...toProposalJson(row), deal: dealSnapshotJson(row, snapshots) })),
      role: user.role,
      limit,
      offset,
    };
  }

  /**
   * Кнопка «обновить сделки из amoCRM» для видимых человеку строк: берём dealId его реестра
   * и просим CRM только их — чужие сделки через эту дверь не обновить.
   */
  async syncDeals(user: SessionUser, query: Record<string, unknown>, ip: string | null) {
    const rows = await this.allWindow(user, query);
    const ids = [
      ...new Set(rows.map((row) => row.dealId).filter((id): id is number => id !== null && id !== undefined)),
    ];
    const result = await this.amocrm.sync(ids);
    await this.audit.write(user, "amocrm.sync_visible", { deals: ids.length, ...result }, ip);
    return { ...result, deals: ids.length };
  }

  /** все записи окна без лимита: для CSV и для метрик (иначе «сумма отчёта ≠ сумме строк») */
  csvRows(user: SessionUser, query: Record<string, unknown>): Promise<Proposal[]> {
    return this.allWindow(user, query);
  }

  private allWindow(user: SessionUser, query: Record<string, unknown>): Promise<Proposal[]> {
    return this.builder(user, query).take(50000).getMany();
  }

  /**
   * Метрики считаются по тем же строкам, что видит человек, и из тех же чисел, что лежат в реестре:
   * суммы — по последним выставленным версиям, генерации — по всем строкам окна.
   */
  async stats(user: SessionUser, query: Record<string, unknown>) {
    const rows = await this.allWindow(user, query);
    const latestIssued = rows.filter((row) => row.isLatest === 1 && row.status === "issued");
    const deals = new Set(rows.filter((row) => row.status === "issued").map((row) => row.dealKey || `p:${row.id}`));
    const sum = (list: Proposal[], pick: (row: Proposal) => number) =>
      list.reduce((acc, row) => acc + (pick(row) || 0), 0);
    const round = (value: number) => Math.round(value * 100) / 100;

    const sumTotal = sum(latestIssued, (row) => row.total);
    const byManager = new Map<
      string,
      {
        key: string;
        generations: number;
        deals: Set<string>;
        sumTotal: number;
        sumProduct: number;
        sumExtras: number;
        discountSum: number;
      }
    >();
    const bump = (key: string) => {
      if (!byManager.has(key)) {
        byManager.set(key, {
          key,
          generations: 0,
          deals: new Set(),
          sumTotal: 0,
          sumProduct: 0,
          sumExtras: 0,
          discountSum: 0,
        });
      }
      return byManager.get(key)!;
    };
    for (const row of rows) {
      const bucket = bump(row.managerName || "без имени");
      bucket.generations += 1;
    }
    for (const row of latestIssued) {
      const bucket = bump(row.managerName || "без имени");
      bucket.sumTotal += row.total;
      bucket.sumProduct += row.productTotal;
      bucket.sumExtras += row.extrasTotal;
      bucket.discountSum += row.discountAmount || 0;
      bucket.deals.add(row.dealKey || `p:${row.id}`);
    }

    const byDepartment = new Map<
      string,
      { key: string; name: string; generations: number; sumTotal: number; deals: Set<string> }
    >();
    const bumpDept = (key: string) => {
      if (!byDepartment.has(key))
        byDepartment.set(key, { key, name: key, generations: 0, sumTotal: 0, deals: new Set() });
      return byDepartment.get(key)!;
    };
    for (const row of rows) bumpDept(row.departmentKey || "не указано").generations += 1;
    for (const row of latestIssued) {
      const bucket = bumpDept(row.departmentKey || "не указано");
      bucket.sumTotal += row.total;
      bucket.deals.add(row.dealKey || `p:${row.id}`);
    }

    return {
      totals: {
        dealsIssued: deals.size,
        generations: rows.length,
        sumTotal: round(sumTotal),
        sumProduct: round(sum(latestIssued, (row) => row.productTotal)),
        sumExtras: round(sum(latestIssued, (row) => row.extrasTotal)),
        discountSum: round(sum(latestIssued, (row) => row.discountAmount || 0)),
        avgCheck: deals.size ? Math.round(sumTotal / deals.size) : 0,
        addonsShare: sumTotal ? round(sum(latestIssued, (row) => row.extrasTotal) / sumTotal) : 0,
      },
      byManager: [...byManager.values()]
        .map(({ deals: keys, ...bucket }) => ({
          ...bucket,
          deals: keys.size,
          sumTotal: round(bucket.sumTotal),
          sumProduct: round(bucket.sumProduct),
          sumExtras: round(bucket.sumExtras),
          discountSum: round(bucket.discountSum),
        }))
        .sort((a, b) => b.sumTotal - a.sumTotal),
      byDepartment: [...byDepartment.values()]
        .map((bucket) => ({
          key: bucket.key,
          name: bucket.name,
          generations: bucket.generations,
          deals: bucket.deals.size,
          sumTotal: round(bucket.sumTotal),
        }))
        .sort((a, b) => b.sumTotal - a.sumTotal),
      window: { from: query.from ?? null, to: query.to ?? null },
    };
  }
}

/**
 * Снимок сделки для строки реестра. Своих сумм из CRM мы не показываем там, где их не просили:
 * только этап, исход, сумму и ответственного — этого хватает, чтобы увидеть «КП отправлено, счёт оплачен».
 */
function dealSnapshotJson(row: Proposal, snapshots: Map<string, DealSync>): DealSnapshot | null {
  const snapshot = row.dealId === null ? undefined : snapshots.get(String(row.dealId));
  if (!snapshot) return null;
  // выход тоже проходит через схему: фронт видит контракт, а не то, как лёг столбец в базе
  return dealSnapshot.create({
    stage: snapshot.stageName,
    pipeline: snapshot.pipelineName,
    outcome: snapshot.outcome,
    price: snapshot.price,
    responsible: snapshot.responsibleName,
    sector: snapshot.sector,
    segment: snapshot.segment,
    source: snapshot.source,
    tags: snapshot.tags,
    syncedAt: snapshot.syncedAt,
    error: snapshot.error,
    diff: snapshot.price ? Math.round((snapshot.price - row.total) * 100) / 100 : null,
  });
}
