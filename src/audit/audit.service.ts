import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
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

  list(limit = 200) {
    return this.logs.find({ order: { id: "DESC" }, take: Math.min(Math.max(Number(limit) || 200, 1), 1000) });
  }
}
