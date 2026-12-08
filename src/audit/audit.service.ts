import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Between, LessThanOrEqual, MoreThanOrEqual, Repository } from "typeorm";
import { AuditLog } from "../entities/audit-log.entity";
import { nowIso } from "../common/utils";

export interface Actor {
  id?: number;
  email?: string;
}

/** Журнал действий (ТЗ 3.7). Вызывается из сервисов рядом с самим изменением данных. */
@Injectable()
export class AuditService {
  constructor(@InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>) {}

  async write(actor: Actor | null, action: string, payload?: unknown, ip?: string | null): Promise<void> {
    await this.logs.insert({
      userId: actor?.id ?? null,
      actorEmail: actor?.email ?? null,
      action,
      payload: payload === undefined ? null : JSON.stringify(payload ?? null),
      ip: ip ?? null,
      createdAt: nowIso(),
    });
  }

  async list(
    filter: {
      action?: string;
      actor?: string;
      from?: string;
      to?: string;
      limit?: number;
      offset?: number;
    } = {},
  ) {
    const limit = Math.min(Math.max(Number(filter.limit) || 200, 1), 1000);
    const offset = Math.max(Number(filter.offset) || 0, 0);
    const where: Record<string, unknown> = {};
    if (filter.action) where.action = filter.action;
    if (filter.actor) where.actorEmail = filter.actor;
    if (filter.from && filter.to) where.createdAt = Between(filter.from, filter.to);
    else if (filter.from) where.createdAt = MoreThanOrEqual(filter.from);
    else if (filter.to) where.createdAt = LessThanOrEqual(filter.to);
    const [rows, total] = await this.logs.findAndCount({ where, order: { id: "DESC" }, take: limit, skip: offset });
    return { rows, total };
  }
}
