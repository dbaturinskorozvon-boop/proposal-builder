import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { CatalogDoc } from "../entities/catalog-doc.entity";
import { CatalogHistory } from "../entities/catalog-history.entity";
import { SessionUser } from "../common/access";
import { nowIso, sha256 } from "../common/utils";
import { AuditService } from "../audit/audit.service";

export const DOC_NAME = "data.json";
const HISTORY_KEEP = 20;

/** Ключи, без которых конструктор посчитает неправильные суммы. Проверяем до записи, а не после. */
const REQUIRED_ARRAYS = ["managers", "features", "specialOffers", "bonuses", "clientProblems", "discoveryProducts"];
/** раздел, который обязан существовать и быть непустым, но в data.json он объект, а не список */
const REQUIRED_NONEMPTY_OBJECTS = ["tariffs"];
const REQUIRED_OTHER = ["sharedContacts", "clientLogos"];

function checkCatalog(parsed: any): string | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "Ожидается объект справочника";
  for (const key of REQUIRED_ARRAYS) {
    if (!Array.isArray(parsed[key])) return `Нет раздела «${key}»`;
  }
  for (const key of REQUIRED_OTHER) {
    if (parsed[key] === undefined || parsed[key] === null) return `Нет раздела «${key}»`;
  }
  for (const key of REQUIRED_NONEMPTY_OBJECTS) {
    const value = parsed[key];
    if (!value || (Array.isArray(value) ? !value.length : !Object.keys(value).length))
      return `В справочнике не осталось раздела «${key}»`;
  }
  if (!parsed.managers.length) return "В справочнике не осталось менеджеров";
  // направления — справочник видов КП: админка умеет их переименовывать, поэтому проверяем форму
  if (parsed.directions !== undefined && parsed.directions !== null) {
    if (!Array.isArray(parsed.directions)) return "«directions» должен быть списком";
    for (const item of parsed.directions) {
      if (!item || typeof item !== "object" || !String(item.id || "").trim())
        return "У направления должен быть код (id)";
    }
  }
  return null;
}

@Injectable()
export class CatalogService {
  constructor(
    @InjectRepository(CatalogDoc) private readonly docs: Repository<CatalogDoc>,
    @InjectRepository(CatalogHistory) private readonly history: Repository<CatalogHistory>,
    private readonly audit: AuditService,
  ) {}

  async current(): Promise<CatalogDoc> {
    const doc = await this.docs.findOne({ where: { name: DOC_NAME } });
    if (!doc) throw new NotFoundException("Справочник ещё не загружен");
    return doc;
  }

  /** то, что читает конструктор: app.js делает fetch("data.json"), и он же отдаётся из API */
  async raw(): Promise<string> {
    return (await this.current()).body;
  }

  async read() {
    const doc = await this.current();
    return {
      name: doc.name,
      content: Buffer.from(doc.body, "utf8").toString("base64"),
      sha: doc.sha,
      updatedAt: doc.updatedAt,
      updatedBy: doc.updatedBy,
    };
  }

  private decode(content: unknown): string {
    const raw = String(content ?? "");
    if (!raw.length) throw new BadRequestException("Пустой запрос: нет содержимого");
    // админка шлёт base64 (файл может содержать что угодно), но прямой текст тоже принимаем
    const candidate =
      /^[A-Za-z0-9+/=\s]+$/.test(raw) && raw.length % 4 === 0 ? Buffer.from(raw, "base64") : Buffer.from(raw, "utf8");
    const decoded = candidate.toString("utf8");
    if (candidate.length > 4 * 1024 * 1024) throw new BadRequestException("Слишком большой справочник");
    return decoded;
  }

  /**
   * Сохранение справочника. Обязательный sha — не прихоть: без него два РОПа незаметно
   * затирают правки друг друга (ТЗ 3.4). Предыдущая версия уходит в историю.
   */
  async save(content: unknown, sha: unknown, message: unknown, user: SessionUser, ip: string | null) {
    if (!sha) throw new BadRequestException("Нужен sha прочитанной версии — иначе можно затереть чужую правку");
    const doc = await this.docs.findOne({ where: { name: DOC_NAME } });
    // сначала сверяем версию: правку коллеги нельзя затереть даже «починив» содержимое
    if (doc && String(sha) !== doc.sha) {
      throw new ConflictException("Документ изменился параллельно — обновите страницу");
    }
    const decoded = this.decode(content);
    let parsed: any;
    try {
      parsed = JSON.parse(decoded);
    } catch (error) {
      throw new BadRequestException("Это не корректный JSON: " + (error as Error).message);
    }
    const problem = checkCatalog(parsed);
    if (problem) throw new BadRequestException("Сохранение отклонено: " + problem);

    const shaNew = sha256(decoded);
    const timestamp = nowIso();

    // первая правка: в историю попадает и то состояние, что было до нас (оно никуда не записывалось)
    if (doc && !(await this.lastVersion())) {
      await this.appendVersion(
        { body: doc.body, sha: doc.sha, updatedAt: doc.updatedAt, updatedBy: doc.updatedBy },
        timestamp,
        user.email,
      );
    }

    await this.docs.save({ name: DOC_NAME, body: decoded, sha: shaNew, updatedAt: timestamp, updatedBy: user.email });
    await this.appendVersion({ body: decoded, sha: shaNew, updatedAt: timestamp, updatedBy: user.email }, "", "");
    await this.audit.write(
      user,
      "document.save",
      {
        sha: shaNew.slice(0, 12),
        message: String(message ?? "").slice(0, 200),
        managers: parsed.managers?.length ?? 0,
        offers: parsed.specialOffers?.length ?? 0,
        bonuses: parsed.bonuses?.length ?? 0,
      },
      ip,
    );
    return { sha: shaNew, updatedAt: timestamp };
  }

  /**
   * История = каждая сохранённая версия справочника (append-only). Тот же контент дважды не пишем.
   * replacedAt/replacedBy заполнены у версий, которые кем-то заменены; у действующей — пустые строки
   * (колонка NOT NULL по первой миграции, пустое значение читаем как «ещё действующая»).
   */
  private async appendVersion(
    version: { body: string; sha: string; updatedAt: string; updatedBy: string | null },
    replacedAt: string,
    replacedBy: string,
  ): Promise<void> {
    const last = await this.lastVersion();
    if (last && last.sha === version.sha) return;
    await this.history.insert({
      name: DOC_NAME,
      body: version.body,
      sha: version.sha,
      updatedAt: version.updatedAt,
      updatedBy: version.updatedBy,
      replacedAt,
      replacedBy,
    });
    const stale = await this.history.find({
      where: { name: DOC_NAME },
      order: { id: "DESC" },
      skip: HISTORY_KEEP,
      take: 1000,
    });
    if (stale.length) await this.history.delete(stale.map((row) => row.id));
  }

  private lastVersion(): Promise<CatalogHistory | null> {
    return this.history.findOne({ where: { name: DOC_NAME }, order: { id: "DESC" } });
  }

  /** история только пополняется: откат тоже версия, и её видно в журнале */
  async listHistory() {
    const rows = await this.history.find({ where: { name: DOC_NAME }, order: { id: "DESC" }, take: HISTORY_KEEP });
    return rows.map((row) => ({
      sha: row.sha,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
      replacedAt: row.replacedAt,
      replacedBy: row.replacedBy,
      size: Buffer.byteLength(row.body, "utf8"),
    }));
  }

  async restore(sha: unknown, user: SessionUser, ip: string | null) {
    const wanted = await this.history.findOne({ where: { name: DOC_NAME, sha: String(sha ?? "") } });
    if (!wanted) throw new NotFoundException("Такой версии нет в истории");
    const timestamp = nowIso();
    // прежнее состояние уже лежит в истории (каждая сохранённая версия попадает туда), дублировать нечего
    await this.docs.save({
      name: DOC_NAME,
      body: wanted.body,
      sha: wanted.sha,
      updatedAt: timestamp,
      updatedBy: user.email,
    });
    await this.appendVersion(
      { body: wanted.body, sha: wanted.sha, updatedAt: timestamp, updatedBy: user.email },
      "",
      "",
    );
    await this.audit.write(
      user,
      "document.restore",
      { sha: wanted.sha.slice(0, 12), restoredFrom: wanted.updatedAt },
      ip,
    );
    return { sha: wanted.sha, updatedAt: timestamp };
  }
}
