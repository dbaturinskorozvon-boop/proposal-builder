import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { Roles, RolesGuard } from "../common/access";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { AuditService } from "./audit.service";

/** журнал виден руководству; менеджеру — нет (ТЗ 3.7: это инструмент контроля) */
@Controller("api/audit")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles("superadmin", "rop")
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  async list(@Query() query: Record<string, string>) {
    const limit = Number(query.limit) || 200;
    const offset = Number(query.offset) || 0;
    const { rows, total } = await this.audit.list({
      action: query.action || undefined,
      actor: query.actor || undefined,
      from: query.from || undefined,
      to: query.to || undefined,
      limit,
      offset,
    });
    return {
      rows: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        actorEmail: row.actorEmail,
        action: row.action,
        payload: (() => {
          try {
            return row.payload ? JSON.parse(row.payload) : null;
          } catch {
            return row.payload;
          }
        })(),
        ip: row.ip,
        createdAt: row.createdAt,
      })),
      total,
      limit,
      offset,
    };
  }
}
