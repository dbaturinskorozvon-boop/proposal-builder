import { Body, Controller, Get, Header, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { SessionUser, currentUser } from "../common/access";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { ProposalsService } from "./proposals.service";
import { ShapePipe } from "../shape/shape.pipe";
import { proposalInput, type ProposalInput } from "../shared/contracts/proposals.shape";
import { proposalsCsv } from "./csv";

@Controller("api")
export class ProposalsController {
  constructor(private readonly proposals: ProposalsService) {}

  /**
   * Пишет и конструктор, и форма админки. Вход обязателен: автор строки берётся из сессии,
   * иначе «менеджер видит только свои» держался бы на том, какую фамилию выбрали в форме.
   * Ссылка на сделку обязательна — без неё реестр не понимает, одна это сделка или две (ТЗ 3.3).
   */
  @Post("proposals")
  @UseGuards(SessionAuthGuard)
  create(
    @Body(new ShapePipe(proposalInput)) dto: ProposalInput,
    @Req() request: Request,
    @currentUser() user: SessionUser,
  ) {
    return this.proposals.create(dto, user, request.ip ?? null);
  }

  @Get("proposals")
  @UseGuards(SessionAuthGuard)
  list(@Query() query: Record<string, string>, @currentUser() user: SessionUser) {
    return this.proposals.list(user, query);
  }

  /** карточка сохранённого КП для кнопки «Открыть» (ТЗ 3.6): скоуп реестра, состав и снимок расчёта */
  @Get("proposals/:id/card")
  @UseGuards(SessionAuthGuard)
  card(@Param("id") id: string, @currentUser() user: SessionUser) {
    return this.proposals.card(user, id);
  }

  /** выгрузка тех же строк, что человек видит в реестре, а не «всей базы» */
  @Get("export/proposals.csv")
  @UseGuards(SessionAuthGuard)
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header(
    "Content-Disposition",
    "attachment; filename=\"kp-reestr.csv\"; filename*=UTF-8''%D1%80%D0%B5%D0%B5%D1%81%D1%82%D1%80-%D0%9A%D0%9F.csv",
  )
  async csv(@Query() query: Record<string, string>, @currentUser() user: SessionUser, @Req() request: Request) {
    return proposalsCsv(await this.proposals.csvRows(user, query, request.ip ?? null));
  }

  /** обновить из amoCRM то, что человек видит в реестре: этап, сумма и ответственный сделки */
  @Post("proposals/sync-deals")
  @UseGuards(SessionAuthGuard)
  syncDeals(@Query() query: Record<string, string>, @Req() request: Request, @currentUser() user: SessionUser) {
    return this.proposals.syncDeals(user, query, request.ip ?? null);
  }

  /** метрики дашборда: тот же скоуп и те же числа, что в реестре */
  @Get("stats")
  @UseGuards(SessionAuthGuard)
  stats(@Query() query: Record<string, string>, @currentUser() user: SessionUser) {
    return this.proposals.stats(user, query);
  }

  /** аналитика этапа 2: рейтинг позиций и срезы по сегментам сделки, тот же скоуп, что в реестре */
  @Get("analytics")
  @UseGuards(SessionAuthGuard)
  analytics(@Query() query: Record<string, string>, @currentUser() user: SessionUser) {
    return this.proposals.analytics(user, query);
  }
}
