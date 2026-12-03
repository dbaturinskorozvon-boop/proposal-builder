import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { SessionUser, currentUser } from "../common/access";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { AuditService } from "../audit/audit.service";
import { AmocrmService } from "./amocrm.service";

/**
 * Раздел интеграции с amoCRM: статус доступа и ручная кнопка «обновить сделки».
 * Обычно ничего нажимать не нужно — снимки догоняются раз в час (AmocrmService.syncStaleOnSchedule);
 * здесь то, что человек делает руками, и ответ «доступен ли CRM вообще».
 */
@UseGuards(SessionAuthGuard)
@Controller("api/amocrm")
export class AmocrmController {
  constructor(
    private readonly amocrm: AmocrmService,
    private readonly audit: AuditService,
  ) {}

  @Get("status")
  status() {
    return this.amocrm.status();
  }

  /** обновить конкретные сделки; список присылает реестр — своих сделок здесь не видно, кроме тех, что видны человеку */
  @Post("sync")
  async sync(
    @Body() body: { dealIds?: (string | number)[] },
    @Req() request: Request,
    @currentUser() user: SessionUser,
  ) {
    const ids = Array.isArray(body?.dealIds) ? body.dealIds.map(String).slice(0, 500) : [];
    const result = await this.amocrm.sync(ids);
    await this.audit.write(user, "amocrm.sync", { requested: ids.length, ...result }, request.ip ?? null);
    return result;
  }
}
