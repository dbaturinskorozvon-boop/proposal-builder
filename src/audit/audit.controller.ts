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
  async list(@Query("limit") limit?: string) {
    const rows = await this.audit.list(Number(limit) || 200);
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
    };
  }
}
