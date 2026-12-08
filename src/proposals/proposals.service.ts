import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { In, Repository } from "typeorm";
import { Proposal } from "../entities/proposal.entity";
import { ProposalItem } from "../entities/proposal-item.entity";
import { User } from "../entities/user.entity";
import { SessionUser } from "../common/access";
import { toProposalJson } from "../common/serialize";
import { dayLocal, dealKeyOf, nowIso, parseJsonArray } from "../common/utils";
import { dateTime } from "../common/format";
import { numberOr, textOrNull } from "../shared/shape";
import { applyScope } from "./scope";
import { dealSnapshot, type DealSnapshot, type ProposalInput } from "../shared/contracts/proposals.shape";
import { AuditService } from "../audit/audit.service";
import { CatalogService } from "../catalog/catalog.service";
import { DEAL_LINK_ERROR, parseDealLink } from "./deal-link";
import { AmocrmService } from "../amocrm/amocrm.service";
import { DealSync } from "../entities/deal-sync.entity";
import { normalizeItems } from "./items";
import { recalcTotals, type CalcInput, type CatalogView, type RecalcTotals } from "../shared/pricing";

/** тип КП -> направление. Совпадает с DIRECTIONS в admin.js; если придёт неизвестный — пишем как есть. */
const TYPE_TO_DEPARTMENT: Record<string, string> = {
  skorozvon: "kor2",
  discovery: "discovery",
  active: "active",
  service: "service",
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
    @InjectRepository(ProposalItem) private readonly items: Repository<ProposalItem>,
    @InjectRepository(User) private readonly users: Repository<User>,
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
    const company = textOrNull(dto.company, 300);
    if (!company) throw new BadRequestException("Укажите компанию");

    const link = parseDealLink(dto.dealUrl);
    if (!link) throw new BadRequestException(DEAL_LINK_ERROR);
    const dealUrl = link.url;
    const dealId = link.dealId; // номер берём из ссылки, а не из поля: иначе им закрывали дубль

    const type = textOrNull(dto.proposalType, 40);
    const createdAt = textOrNull(dto.createdAt, 40) || nowIso();

    let managerId = dto.managerId === undefined || dto.managerId === null ? null : String(dto.managerId).slice(0, 40);
    let managerName = textOrNull(dto.managerName, 200);
    if (user.role === "manager") {
      // учётка менеджера привязана к строке справочника — ей и пишем; имя оставляем справочное,
      // только если в форме выбран тот же менеджер
      const bound = user.managerId === null || user.managerId === undefined ? null : String(user.managerId);
      const choseOwnRow = bound !== null && managerId === bound;
      managerId = bound;
      managerName = choseOwnRow && managerName ? managerName : user.fullName;
    }
    // имя автора нужно и в сообщении о чужом дубле (ТЗ 3.3): без него там «менеджер без имени»
    if (!managerName && user.fullName) managerName = textOrNull(user.fullName, 200);
    const managerDepartments =
      user.role === "manager"
        ? JSON.stringify((user.departments || []).map(String))
        : Array.isArray(dto.managerDepartments)
          ? JSON.stringify(dto.managerDepartments.map(String))
          : null;

    // состав КП: строки, из которых оно сложилось (ТЗ 3.4, 3.6). Из них сервер выводит число
    // допов и текст состава; если форма прислала своё — приоритет у формы.
    const items = normalizeItems(dto.items);
    const composition =
      dto.composition === null || dto.composition === undefined
        ? items
          ? items.map((item) => item.name)
          : null
        : dto.composition;

    // серверный пересчёт по актуальному прайсу (ТЗ 3.4): суммы в реестре становятся серверными,
    // клиентские числа сохраняются для сверки. Версия прайса фиксируется сервером, а не берётся из формы.
    const catalog = await this.catalog.current();
    let serverTotals: RecalcTotals | null = null;
    if (dto.calc && typeof dto.calc === "object") {
      try {
        serverTotals = recalcTotals(JSON.parse(catalog.body) as CatalogView, dto.calc as CalcInput);
      } catch {
        // справочник битый: не блокируем КП, оставляем числа клиента
        serverTotals = null;
      }
    }

    const row = new Proposal();
    row.id = textOrNull(dto.id, 80) || randomUUID();
    if (!Number.isFinite(Date.parse(createdAt))) throw new BadRequestException("Некорректная дата КП");
    row.createdAt = createdAt;
    row.dayLocal = dayLocal(new Date(createdAt));
    row.status = (dto.status === "draft" ? "draft" : "issued") as Proposal["status"];
    row.managerId = managerId;
    row.managerName = managerName;
    row.departmentKey = textOrNull(dto.departmentKey, 40) || (type ? TYPE_TO_DEPARTMENT[type] || null : null);
    row.managerDepartments = managerDepartments;
    row.ropSnapshot = await this.ropSnapshotFor(
      row.departmentKey,
      managerDepartments ? parseJsonArray(managerDepartments) : [],
    );
    row.company = company;
    row.proposalType = type;
    row.dealUrl = dealUrl;
    row.dealId = dealId;
    row.dealKey = dealKeyOf({ dealId, company });
    row.productTotal = serverTotals ? serverTotals.productTotal : numberOr(dto.productTotal);
    row.extrasTotal = serverTotals ? serverTotals.extrasTotal : numberOr(dto.extrasTotal);
    row.total = serverTotals ? serverTotals.total : numberOr(dto.total);
    row.clientTotals = serverTotals
      ? JSON.stringify({
          productTotal: numberOr(dto.productTotal),
          extrasTotal: numberOr(dto.extrasTotal),
          total: numberOr(dto.total),
        })
      : null;
    row.addonsCount = dto.addonsCount ?? (items ? items.filter((item) => item.category === "addon").length : null);
    row.discountAmount = numberOr(dto.discountAmount);
    row.priceVersion = catalog.sha.slice(0, 12);
    row.composition = composition === null ? null : JSON.stringify(composition);
    row.itemsJson = items ? JSON.stringify(items) : null;
    row.calcJson = dto.calc && typeof dto.calc === "object" ? JSON.stringify(dto.calc) : null;
    row.source = textOrNull(dto.source, 40) || (user.role === "manager" ? "builder" : "admin");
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
      const existing = await manager.getRepository(Proposal).findOneBy({ id: row.id });
      if (existing) throw new ConflictException("КП с таким идентификатором уже записано");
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
      await manager.getRepository(Proposal).insert(row);
      // состав — отдельными строками: пересчёт по прайсу, рейтинг позиций и повторное открытие
      // формы работают по индексам, а не разбором JSON (ТЗ 3.4)
      if (items) {
        await manager.getRepository(ProposalItem).insert(
          items.map((item) => ({
            proposalId: row.id,
            ref: item.ref,
            name: item.name,
            category: item.category,
            monthly: item.monthly,
            oneTime: item.oneTime,
            qty: item.qty,
            periodMonths: item.periodMonths,
            createdAt: row.createdAt,
          })),
        );
      }
    });

    await this.audit.write(
      user,
      "proposal.create",
      { id: row.id, company, version: row.versionNumber, dealKey: row.dealKey },
      ip,
    );
    return { id: row.id, version: row.versionNumber, dealKey: row.dealKey, isLatest: true, status: row.status };
  }

  /**
   * Снимок РОПа на момент создания (ТЗ 3.4): кто вёл отдел, когда КП было выставлено. Команда
   * меняется, а запись хранит ту, что действовала; у старых строк снимка нет.
   */
  private async ropSnapshotFor(departmentKey: string | null, managerDepartments: string[]): Promise<string | null> {
    const keys = new Set(managerDepartments.filter(Boolean));
    if (departmentKey) keys.add(departmentKey);
    if (!keys.size) return null;
    const rops = await this.users.find({ where: { role: "rop", isActive: 1 } });
    const covering = rops
      .filter((rop) => parseJsonArray(rop.departments).some((key) => keys.has(key)))
      .map((rop) => ({ id: rop.id, fullName: rop.fullName }));
    return covering.length ? JSON.stringify(covering) : null;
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
    const total = await this.builder(user, query).getCount();
    // к каждой строке прикладываем то, что знаем о сделке из amoCRM: этап, сумму, ответственного
    const snapshots = await this.amocrm.snapshotsFor(
      rows.map((row) => (row.dealId === null ? null : String(row.dealId))),
    );
    return {
      rows: rows.map((row) => ({ ...toProposalJson(row), deal: dealSnapshotJson(row, snapshots) })),
      role: user.role,
      limit,
      offset,
      total,
    };
  }

  /**
   * Генерации по дням для спарклайна обзора: дни локальные (Тюмень), нули не пропускаем —
   * линия тренда должна показывать и провалы, иначе «плато» выглядит как поломка.
   */
  private dailyGenerations(rows: Proposal[], query: Record<string, unknown>): { date: string; count: number }[] {
    const to = textOrNull(query.to, 40) || dayLocal();
    const fallbackFrom = dayLocal(new Date(Date.parse(to + "T00:00:00Z") - 29 * 86400000));
    const from = textOrNull(query.from, 40) || fallbackFrom;
    const counts = new Map<string, number>();
    for (const row of rows) {
      const day = dayLocal(new Date(row.createdAt));
      counts.set(day, (counts.get(day) || 0) + 1);
    }
    const start = Date.parse(from + "T00:00:00Z");
    const end = Date.parse(to + "T00:00:00Z");
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return [];
    const out: { date: string; count: number }[] = [];
    for (let ms = start; ms <= end && out.length < 120; ms += 86400000) {
      const date = dayLocal(new Date(ms));
      out.push({ date, count: counts.get(date) || 0 });
    }
    return out;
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
  async csvRows(user: SessionUser, query: Record<string, unknown>, ip: string | null): Promise<Proposal[]> {
    const rows = await this.allWindow(user, query);
    await this.audit.write(user, "proposal.export_csv", { count: rows.length }, ip);
    return rows;
  }

  private allWindow(user: SessionUser, query: Record<string, unknown>): Promise<Proposal[]> {
    return this.builder(user, query).getMany();
  }

  /**
   * Карточка КП для кнопки «Открыть» (ТЗ 3.6): строка с тем же скоупом, что и реестр, состав
   * строками и снимок расчёта. Чужую карточку прямым запросом не получить: скоуп тот же.
   */
  async card(user: SessionUser, id: string) {
    const row = await this.builder(user, { id }).take(1).getOne();
    if (!row) throw new NotFoundException("КП не найдено");
    const snapshots = await this.amocrm.snapshotsFor(row.dealId === null ? [] : [String(row.dealId)]);
    let calc: unknown = null;
    try {
      calc = row.calcJson ? JSON.parse(row.calcJson) : null;
    } catch {
      calc = null;
    }
    // состав — объекты из itemsJson; parseJsonArray тут не годится: он приводит всё к строкам
    let items: unknown[] = [];
    try {
      const parsed: unknown = JSON.parse(row.itemsJson || "[]");
      items = Array.isArray(parsed) ? parsed : [];
    } catch {
      items = [];
    }
    return {
      row: { ...toProposalJson(row), deal: dealSnapshotJson(row, snapshots) },
      items,
      calc,
    };
  }

  /**
   * Аналитика этапа 2 (ТЗ 4): рейтинг позиций и срезы по сегментам сделки. Население то же, что
   * у дашборда — последние выставленные версии сделок; исход и сегмент берутся из deal_sync.
   * Фильтр segment сужает только рейтинг позиций: список сегментов нужен для самого фильтра.
   */
  async analytics(user: SessionUser, query: Record<string, unknown>) {
    const rows = await this.allWindow(user, query);
    const issued = new Map<string, Proposal>();
    for (const row of rows) {
      if (row.status !== "issued") continue;
      const key = row.dealKey || `p:${row.id}`;
      const previous = issued.get(key);
      if (!previous || previous.versionNumber < row.versionNumber) issued.set(key, row);
    }
    const latest = [...issued.values()];
    const byId = new Map(latest.map((row) => [row.id, row]));
    const snapshots = await this.amocrm.snapshotsFor(latest.map((row) => String(row.dealId)));
    const snapshotOf = (row: Proposal) => (row.dealId === null ? undefined : snapshots.get(String(row.dealId)));
    const segmentOf = (row: Proposal): string => snapshotOf(row)?.segment || "не указан";
    const paidOf = (row: Proposal): boolean => snapshotOf(row)?.outcome === "paid";
    const segmentFilter = typeof query.segment === "string" && query.segment ? query.segment : null;

    const allItems = latest.length
      ? await this.items.find({ where: { proposalId: In(latest.map((row) => row.id)) } })
      : [];
    const itemsByRow = new Map<string, ProposalItem[]>();
    for (const item of allItems) {
      if (!itemsByRow.has(item.proposalId)) itemsByRow.set(item.proposalId, []);
      itemsByRow.get(item.proposalId)!.push(item);
    }
    const itemWeight = (item: ProposalItem): number => item.monthly * item.periodMonths + item.oneTime;

    // рейтинг позиций: во скольких КП встречается позиция и сколько из этих сделок дошли до оплаты
    const positions = new Map<string, { ref: string; name: string; count: number; paidCount: number; sum: number }>();
    for (const item of allItems) {
      const row = byId.get(item.proposalId);
      if (!row) continue;
      const segment = segmentOf(row);
      if (segmentFilter && segment !== segmentFilter) continue;
      const key = item.ref || `name:${item.name}`;
      if (!positions.has(key)) positions.set(key, { ref: key, name: item.name, count: 0, paidCount: 0, sum: 0 });
      const bucket = positions.get(key)!;
      bucket.count += 1;
      if (paidOf(row)) bucket.paidCount += 1;
      bucket.sum += itemWeight(item);
    }
    const positionRows = [...positions.values()]
      .map((bucket) => ({
        ...bucket,
        paidShare: bucket.count ? Math.round((1000 * bucket.paidCount) / bucket.count) / 10 : 0,
        sum: Math.round(bucket.sum),
      }))
      .sort((a, b) => b.count - a.count || b.sum - a.sum)
      .slice(0, 50);

    // срезы по сегментам: сделки, оплаты, конверсия, суммы КП и сделки, доля допов
    const segments = new Map<
      string,
      { key: string; deals: number; paid: number; sumKp: number; sumDeal: number; product: number; addon: number }
    >();
    for (const row of latest) {
      const snapshot = snapshotOf(row);
      const key = snapshot?.segment || "не указан";
      if (!segments.has(key)) segments.set(key, { key, deals: 0, paid: 0, sumKp: 0, sumDeal: 0, product: 0, addon: 0 });
      const bucket = segments.get(key)!;
      bucket.deals += 1;
      bucket.sumKp += row.total || 0;
      if (snapshot?.outcome === "paid") {
        bucket.paid += 1;
        bucket.sumDeal += snapshot.price || 0;
      }
      for (const item of itemsByRow.get(row.id) || []) {
        if (item.category === "addon") bucket.addon += itemWeight(item);
        else bucket.product += itemWeight(item);
      }
    }
    const segmentRows = [...segments.values()]
      .map((bucket) => ({
        ...bucket,
        conversion: bucket.deals ? Math.round((1000 * bucket.paid) / bucket.deals) / 10 : 0,
        avgCheck: bucket.deals ? Math.round(bucket.sumKp / bucket.deals) : 0,
        addonShare: bucket.sumKp ? Math.round((100 * bucket.addon) / bucket.sumKp) : 0,
        sumKp: Math.round(bucket.sumKp),
        sumDeal: Math.round(bucket.sumDeal),
      }))
      .sort((a, b) => b.deals - a.deals);

    return {
      positions: positionRows,
      segments: segmentRows,
      window: { from: query.from ?? null, to: query.to ?? null },
    };
  }

  /**
   * Метрики считаются по тем же строкам, что видит человек, и из тех же чисел, что лежат в реестре:
   * суммы — по последним выставленным версиям, генерации — по всем строкам окна.
   */
  async stats(user: SessionUser, query: Record<string, unknown>) {
    const rows = await this.allWindow(user, query);
    const issued = new Map<string, Proposal>();
    for (const row of rows) {
      if (row.status !== "issued") continue;
      const key = row.dealKey || `p:${row.id}`;
      const previous = issued.get(key);
      if (!previous || previous.versionNumber < row.versionNumber) issued.set(key, row);
    }
    const latestIssued = [...issued.values()];
    const deals = new Set(rows.filter((row) => row.status === "issued").map((row) => row.dealKey || `p:${row.id}`));
    const sum = (list: Proposal[], pick: (row: Proposal) => number) =>
      list.reduce((acc, row) => acc + (pick(row) || 0), 0);
    const round = (value: number) => Math.round(value * 100) / 100;

    const snapshots = await this.amocrm.snapshotsFor(latestIssued.map((row) => String(row.dealId)));
    const paid = latestIssued.filter((row) => snapshots.get(String(row.dealId))?.outcome === "paid");
    const paidAmount = sum(paid, (row) => snapshots.get(String(row.dealId))!.price);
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
      daily: this.dailyGenerations(rows, query),
      totals: {
        dealsIssued: deals.size,
        paidDeals: paid.length,
        paidAmount: round(paidAmount),
        paidProposalAmount: round(sum(paid, (row) => row.total)),
        conversionPercent: deals.size ? round((100 * paid.length) / deals.size) : 0,
        generations: rows.length,
        sumTotal: round(sumTotal),
        sumProduct: round(sum(latestIssued, (row) => row.productTotal)),
        sumExtras: round(sum(latestIssued, (row) => row.extrasTotal)),
        addonsCount: sum(latestIssued, (row) => row.addonsCount || 0),
        discountedDeals: latestIssued.filter((row) => (row.discountAmount || 0) > 0).length,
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
