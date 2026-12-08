import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { SessionUser, currentUser } from "../common/access";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { AuditService } from "../audit/audit.service";
import { AmocrmService } from "./amocrm.service";
import { ShapePipe } from "../shape/shape.pipe";
import { dealIdsInput, type DealIdsInput } from "../shared/contracts/proposals.shape";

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
    @Body(new ShapePipe(dealIdsInput)) body: DealIdsInput,
    @Req() request: Request,
    @currentUser() user: SessionUser,
  ) {
    const ids = body.dealIds.filter((id) => /^\d+$/.test(id)).slice(0, 500);
    const result = await this.amocrm.sync(ids);
    await this.audit.write(user, "amocrm.sync", { requested: ids.length, ...result }, request.ip ?? null);
    return result;
  }
}
