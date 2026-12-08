import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { ShapePipe } from "../shape/shape.pipe";
import {
  catalogRestoreShape,
  catalogSaveShape,
  CatalogRestoreInput,
  CatalogSaveInput,
} from "../shared/contracts/catalog.shape";
import { Roles, RolesGuard, SessionUser, currentUser } from "../common/access";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { CatalogService } from "./catalog.service";

/** Справочник цен: читают все вошедшие, пишут РОП и выше, историю и откат смотрит суперадмин. */
@Controller("api/doc")
@UseGuards(SessionAuthGuard, RolesGuard)
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  /** имя документа в пути фиксировано: других файлов API не раздаёт */
  private checkName(name: string): void {
    if (name !== "data.json") throw new NotFoundException("Неизвестный документ");
  }

  @Get(":name")
  read(@Param("name") name: string) {
    this.checkName(name);
    return this.catalog.read();
  }

  @Roles("rop", "superadmin")
  @Put(":name")
  save(
    @Param("name") name: string,
    @Body(new ShapePipe(catalogSaveShape)) body: CatalogSaveInput,
    @currentUser() user: SessionUser,
    @Req() request: Request,
  ) {
    this.checkName(name);
    return this.catalog.save(body.content, body.sha, body.message, user, request.ip ?? null);
  }

  @Roles("superadmin")
  /** список версий — массивом: экран «История» рисует строки без обёртки */
  @Get(":name/history")
  history(@Param("name") name: string) {
    this.checkName(name);
    return this.catalog.listHistory();
  }

  @Roles("superadmin")
  @HttpCode(200)
  @Post(":name/restore")
  restore(
    @Param("name") name: string,
    @Body(new ShapePipe(catalogRestoreShape)) body: CatalogRestoreInput,
    @currentUser() user: SessionUser,
    @Req() request: Request,
  ) {
    this.checkName(name);
    return this.catalog.restore(body.sha, user, request.ip ?? null);
  }
}

/** Публичная ссылка конструктора: app.js делает fetch("data.json") — адрес менять нельзя. */
@Controller()
export class PublicCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get("data.json")
  data(@Res({ passthrough: true }) response: Response) {
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    return this.catalog.raw();
  }
}
