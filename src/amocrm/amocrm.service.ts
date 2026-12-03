import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Cron, CronExpression } from "@nestjs/schedule";
import { In, MoreThan, Repository } from "typeorm";
import { DealSync } from "../entities/deal-sync.entity";
import { Proposal } from "../entities/proposal.entity";

type Stage = { name: string; won: boolean; lost: boolean };
type DealPayload = {
  id: number;
  price?: number;
  pipeline_id?: number;
  status_id?: number;
  responsible_user_id?: number;
  updated_at?: number;
  custom_fields_values?: { field_id: number; field_name: string; values: { value: unknown }[] }[];
  _embedded?: { tags?: { name: string }[] };
};

const chunk = <T>(list: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const num = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);

/**
 * Клиент amoCRM и синхронизация сделок. Нам нужна только одна вещь: чем живёт сделка, на которую
 * выставлено КП — этап, сумма, ответственный, теги и отрасль. Пишем в свою таблицу deal_sync,
 * в CRM не изменяем ничего (right-hand: чтение).
 *
 * Доступ берём из окружения: KP_AMOCRM_SUBDOMAIN + KP_AMOCRM_ACCESS_TOKEN. KP_AMOCRM_BASE_URL
 * подменяет адрес для проверок (живой CRM в тестах не трогаем), KP_AMOCRM_DISABLE=1 выключает
 * модуль совсем — так стоят проверки и любой инстанс без ключа.
 */
@Injectable()
export class AmocrmService {
  private readonly log = new Logger(AmocrmService.name);
  private readonly base = process.env.KP_AMOCRM_BASE_URL
    ? process.env.KP_AMOCRM_BASE_URL.replace(/\/$/, "")
    : process.env.KP_AMOCRM_SUBDOMAIN
      ? `https://${process.env.KP_AMOCRM_SUBDOMAIN}`
      : "";
  private readonly token = process.env.KP_AMOCRM_ACCESS_TOKEN || "";
  private readonly off = process.env.KP_AMOCRM_DISABLE === "1" || process.env.NODE_ENV === "test";

  /** воронки и люди кэшируются: их много, а меняются редко */
  private pipelineNames = new Map<number, string>();
  private stages = new Map<number, Map<number, Stage>>();
  private users = new Map<number, string>();
  private accountName: string | null = null;
  lastSyncAt: string | null = null;
  lastError: string | null = null;

  constructor(
    @InjectRepository(DealSync) private readonly snapshots: Repository<DealSync>,
    @InjectRepository(Proposal) private readonly proposals: Repository<Proposal>,
  ) {}

  /**
   * Живой CRM касаемся только по явному знамени KP_AMOCRM_ENABLED=1 (его ставит стек kp.yml).
   * Без него экземпляр слепой: проверки, локальный запуск и сервер без ключа не отправят ни
   * одного запроса в skorozvon.amocrm.ru — случайно同步ировать боевую CRM нельзя.
   */
  get enabled(): boolean {
    return process.env.KP_AMOCRM_ENABLED === "1" && !this.off && !!this.base && !!this.token;
  }

  /** что видит администратор в разделе интеграции */
  async status() {
    if (!this.enabled) {
      return {
        enabled: false,
        reason: this.off
          ? "выключен (KP_AMOCRM_DISABLE)"
          : "нет KP_AMOCRM_SUBDOMAIN или KP_AMOCRM_ACCESS_TOKEN в окружении",
        lastSyncAt: this.lastSyncAt,
        lastError: this.lastError,
      };
    }
    if (!this.accountName) {
      try {
        this.accountName = (await this.call("/api/v4/account")).name ?? "—";
      } catch (error) {
        this.lastError = String(error);
        return { enabled: true, base: this.base, account: null, error: this.lastError, lastSyncAt: this.lastSyncAt };
      }
    }
    return {
      enabled: true,
      base: this.base,
      account: this.accountName,
      lastSyncAt: this.lastSyncAt,
      lastError: this.lastError,
      synced: await this.snapshots.count(),
    };
  }

  private async call(path: string, query?: Record<string, string>): Promise<any> {
    if (!this.enabled) throw new Error("amoCRM недоступен: нет доступа в окружении");
    const url = new URL(this.base + path);
    for (const [key, value] of Object.entries(query || {})) url.searchParams.set(key, value);
    for (let attempt = 1; attempt <= 3; attempt++) {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${this.token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(20000),
      });
      if (response.status === 429 && attempt < 3) {
        // amoCRM сама говорит, сколько ждать; без заголовка паузу берём секунду
        await sleep(Number(response.headers.get("retry-after")) * 1000 || 1000);
        continue;
      }
      if (!response.ok) throw new Error(`amoCRM ${response.status} на ${path}`);
      return response.json();
    }
    throw new Error(`amoCRM отвечает 429 на ${path}`);
  }

  /** воронки по id (имена берём здесь же, чтобы в реестре показывать «Активные продажи…», а не число) */
  private async pipelines(): Promise<Map<number, string>> {
    if (this.pipelineNames.size) return this.pipelineNames;
    const body = await this.call("/api/v4/leads/pipelines");
    for (const p of body?._embedded?.pipelines ?? []) this.pipelineNames.set(p.id, p.name);
    return this.pipelineNames;
  }

  /** этапы воронки: по ним решаем, чем закончилась сделка. Отдельный запрос на воронку — так отдаёт API. */
  private async stagesOf(pipelineId: number): Promise<Map<number, Stage>> {
    const cached = this.stages.get(pipelineId);
    if (cached) return cached;
    const map = new Map<number, Stage>();
    try {
      const body = await this.call(`/api/v4/leads/pipelines/${pipelineId}/statuses`);
      for (const s of body?._embedded?.statuses ?? []) {
        map.set(s.id, { name: s.name, won: s.is_won === true || s.is_won === 1, lost: s.is_lost === 1 });
      }
    } catch (error) {
      this.log.warn(`не удалось получить этапы воронки ${pipelineId}: ${String(error)}`);
    }
    this.stages.set(pipelineId, map);
    return map;
  }

  /**
   * Люди аккаунта: id -> имя. Фильтра по id amoCRM на /api/v4/users не делает (проверено),
   * поэтому один раз берём всех постранично и держим в памяти: их десятки, а не тысячи.
   */
  private async loadUsers(): Promise<void> {
    if (this.users.size) return;
    for (let page = 1; page <= 20; page++) {
      const body = await this.call("/api/v4/users", { limit: "250", page: String(page) });
      const list = body?._embedded?.users ?? [];
      for (const u of list) {
        const name = [u.last_name, u.name].filter(Boolean).join(" ").trim() || u.email || String(u.id);
        this.users.set(u.id, name);
      }
      if (list.length < 250) break;
    }
  }

  private async userName(id?: number): Promise<string | null> {
    if (!id) return null;
    await this.loadUsers();
    return this.users.get(id) ?? null;
  }

  /** чем закончилась сделка: сначала по флагам этапа, если их не отдали — по названию */
  private static outcome(stage?: Stage): string {
    if (!stage) return "in_work";
    if (stage.won) return "paid";
    if (stage.lost) return "refused";
    const name = stage.name.toLowerCase();
    if (/оплач|успех|передано в сервис|продлено/.test(name)) return "paid";
    if (/отказ|провал|отток|неактуал/.test(name)) return "refused";
    return "in_work";
  }

  /** сделки пачками по 50: фильтр по списку id, теги просим сразу */
  private async fetchDeals(ids: string[]): Promise<Map<string, DealPayload>> {
    const found = new Map<string, DealPayload>();
    for (const part of chunk(ids, 50)) {
      const query: Record<string, string> = { with: "tags" };
      part.forEach((id, index) => (query[`filter[id][${index}]`] = id));
      const body = await this.call("/api/v4/leads", query);
      for (const deal of body?._embedded?.leads ?? []) found.set(String(deal.id), deal);
    }
    return found;
  }

  /**
   * Обновить снимки по списку сделок. Возвращаем, сколько обновилось и чего не нашли —
   * «сделки с таким номером нет» это обычное дело для опечатки в ссылке.
   */
  async sync(dealIds: (string | number)[]) {
    const ids = [...new Set(dealIds.map((id) => String(id)).filter(Boolean))];
    if (!this.enabled) return { enabled: false, updated: 0, missing: ids.length, reason: "нет доступа к amoCRM" };
    if (!ids.length) return { enabled: true, updated: 0, missing: 0 };

    try {
      const pipelines = await this.pipelines();
      const fetched = await this.fetchDeals(ids);
      await this.loadUsers();
      const syncedAt = new Date().toISOString();
      const rows: DealSync[] = [];

      for (const id of ids) {
        const deal = fetched.get(id);
        const row = new DealSync();
        row.dealId = id;
        row.syncedAt = syncedAt;
        if (!deal) {
          row.outcome = "unknown";
          row.error = "сделка не найдена в amoCRM";
          rows.push(row);
          continue;
        }
        row.pipelineId = num(deal.pipeline_id);
        row.pipelineName = row.pipelineId !== null ? (pipelines.get(row.pipelineId) ?? null) : null;
        row.stageId = num(deal.status_id);
        const stages = row.pipelineId !== null ? await this.stagesOf(row.pipelineId) : new Map<number, Stage>();
        const stage = row.stageId !== null ? stages.get(row.stageId) : undefined;
        row.stageName = stage?.name ?? null;
        row.outcome = AmocrmService.outcome(stage);
        row.price = Number(deal.price) || 0;
        row.responsibleName = await this.userName(deal.responsible_user_id);
        row.sector =
          deal.custom_fields_values?.find((f) => f.field_name === "Сфера")?.values?.[0]?.value?.toString() ?? null;
        row.tags =
          (deal._embedded?.tags ?? [])
            .map((t) => t.name)
            .slice(0, 30)
            .join(", ") || null;
        row.dealUpdatedAt = num(deal.updated_at);
        rows.push(row);
      }

      await this.snapshots.save(rows);
      this.lastSyncAt = syncedAt;
      this.lastError = null;
      return {
        enabled: true,
        updated: rows.filter((r) => !r.error).length,
        missing: rows.filter((r) => r.error).length,
        at: syncedAt,
      };
    } catch (error) {
      this.lastError = String(error);
      this.log.error(`синхронизация с amoCRM не удалась: ${this.lastError}`);
      return { enabled: true, updated: 0, missing: ids.length, error: this.lastError };
    }
  }

  /** все dealId реестра, снимки по которым устарели */
  private async recentDealIds(limit: number): Promise<string[]> {
    const fresh = await this.snapshots.find({
      where: { syncedAt: MoreThan(new Date(Date.now() - 12 * 3600 * 1000).toISOString()) },
      select: ["dealId"],
    });
    const skip = new Set(fresh.map((r) => r.dealId));
    const rows = await this.proposals.find({ select: ["dealId"], order: { createdAt: "DESC" }, take: 2000 });
    const ids = rows.map((r) => (r.dealId === null || r.dealId === undefined ? null : String(r.dealId)));
    return [...new Set(ids.filter((id): id is string => !!id && !skip.has(id)))].slice(0, limit);
  }

  /** раз в час догоняем устаревшие снимки; при KP_AMOCRM_DISABLE или без ключа задача молчит */
  @Cron(CronExpression.EVERY_HOUR)
  async syncStaleOnSchedule(): Promise<void> {
    if (!this.enabled) return;
    const ids = await this.recentDealIds(200);
    if (!ids.length) return;
    const result = await this.sync(ids);
    if (result.updated) this.log.log(`amoCRM: обновлено снимков сделок: ${result.updated}`);
  }

  /** снимки для списка реестра: одна строка = одна строка реестра, dealId может повторяться (версии) */
  async snapshotsFor(dealIds: (string | null)[]): Promise<Map<string, DealSync>> {
    const ids = [...new Set(dealIds.filter((id): id is string => !!id))];
    if (!ids.length) return new Map();
    const rows = await this.snapshots.find({ where: { dealId: In(ids) } });
    return new Map(rows.map((row) => [row.dealId, row]));
  }
}
