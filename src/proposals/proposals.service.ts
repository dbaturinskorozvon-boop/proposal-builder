import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { Repository } from "typeorm";
import { Proposal } from "../entities/proposal.entity";
import { SessionUser } from "../common/access";
import { toProposalJson } from "../common/serialize";
import { dayLocal, dealKeyOf, nowIso } from "../common/utils";
import { applyScope } from "./scope";
import { CreateProposalDto } from "./dto/proposal.dto";
import { AuditService } from "../audit/audit.service";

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

/** числовой id сделки из ссылки amoCRM: /leads/detail/123, /lead/card/123, ?lead_id=123 */
export function dealIdFromUrl(url: string | null): number | null {
  if (!url) return null;
  const patterns = [
    /\/leads?\/detail\/(\d+)/i,
    /\/leads?\/card\/(\d+)/i,
    /(?:lead_id|id)=(\d+)/i,
    /\/(\d{6,})(?:\D|$)/,
  ];
  for (const pattern of patterns) {
    const found = url.match(pattern);
    if (found) return Number(found[1]);
  }
  return null;
}

@Injectable()
export class ProposalsService {
  constructor(
    @InjectRepository(Proposal) private readonly proposals: Repository<Proposal>,
    private readonly audit: AuditService,
  ) {}

  /**
   * Одна генерация = одна строка. Повтор для той же сделки или той же компании — новая версия:
   * previous версии остаются (ТЗ 3.5), последней становится свежая.
   */
  async create(dto: CreateProposalDto, user: SessionUser | null, ip: string | null) {
    const company = text(dto.company, 300);
    if (!company) throw new BadRequestException("Укажите компанию");

    const dealUrl = text(dto.dealUrl, 500);
    const dealId =
      dto.dealId !== undefined && dto.dealId !== null && String(dto.dealId) !== ""
        ? Number(dto.dealId) || null
        : dealIdFromUrl(dealUrl);
    const type = text(dto.proposalType, 40);
    const createdAt = text(dto.createdAt, 40) || nowIso();
    const managerDepartments = Array.isArray(dto.managerDepartments)
      ? JSON.stringify(dto.managerDepartments.map(String))
      : null;

    const row = new Proposal();
    row.id = text(dto.id, 80) || randomUUID();
    row.createdAt = createdAt;
    row.dayLocal = dayLocal(new Date(createdAt));
    row.status = (dto.status === "draft" ? "draft" : "issued") as Proposal["status"];
    row.managerId = dto.managerId === undefined || dto.managerId === null ? null : String(dto.managerId).slice(0, 40);
    row.managerName = text(dto.managerName, 200);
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
    row.addonsCount =
      dto.addonsCount === undefined || dto.addonsCount === null || dto.addonsCount === ""
        ? null
        : toNumber(dto.addonsCount);
    row.discountAmount = toNumber(dto.discountAmount);
    row.priceVersion = text(dto.priceVersion, 64);
    row.composition = dto.composition === undefined ? null : JSON.stringify(dto.composition ?? null);
    row.itemsJson = dto.items === undefined ? null : JSON.stringify(dto.items ?? null);
    row.source = text(dto.source, 40) || (user ? "admin" : "builder-anonymous");
    row.ip = ip;
    row.userId = user?.id ?? null;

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

    if (user) {
      await this.audit.write(
        user,
        "proposal.create",
        { id: row.id, company, version: row.versionNumber, dealKey: row.dealKey },
        ip,
      );
    }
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
    return { rows: rows.map(toProposalJson), role: user.role, limit, offset };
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
