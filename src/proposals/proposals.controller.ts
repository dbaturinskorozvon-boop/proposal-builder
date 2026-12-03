import { Body, Controller, Get, Header, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { SessionUser, currentUser } from "../common/access";
import { OptionalAuthGuard, SessionAuthGuard } from "../auth/session-auth.guard";
import { ProposalsService } from "./proposals.service";
import { CreateProposalDto } from "./dto/proposal.dto";
import { proposalsCsv } from "./csv";

@Controller("api")
export class ProposalsController {
  constructor(private readonly proposals: ProposalsService) {}

  /**
   * Пишет и конструктор, и админка. Конструктор работает без входа, поэтому запись
   * возможна анонимно: такая строка помечается source=builder-anonymous, ей вписывается
   * managerId из формы, и свой менеджер её видит (scope.ts), а чужой — нет.
   */
  @Post("proposals")
  @UseGuards(OptionalAuthGuard)
  create(@Body() dto: CreateProposalDto, @Req() request: Request, @currentUser() user: SessionUser | null) {
    return this.proposals.create(dto, user ?? null, request.ip ?? null);
  }

  @Get("proposals")
  @UseGuards(SessionAuthGuard)
  list(@Query() query: Record<string, string>, @currentUser() user: SessionUser) {
    return this.proposals.list(user, query);
  }

  /** выгрузка тех же строк, что человек видит в реестре, а не «всей базы» */
  @Get("export/proposals.csv")
  @UseGuards(SessionAuthGuard)
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header(
    "Content-Disposition",
    "attachment; filename=\"kp-reestr.csv\"; filename*=UTF-8''%D1%80%D0%B5%D0%B5%D1%81%D1%82%D1%80-%D0%9A%D0%9F.csv",
  )
  async csv(@Query() query: Record<string, string>, @currentUser() user: SessionUser) {
    return proposalsCsv(await this.proposals.csvRows(user, query));
  }

  /** метрики дашборда: тот же скоуп и те же числа, что в реестре */
  @Get("stats")
  @UseGuards(SessionAuthGuard)
  stats(@Query() query: Record<string, string>, @currentUser() user: SessionUser) {
    return this.proposals.stats(user, query);
  }
}
