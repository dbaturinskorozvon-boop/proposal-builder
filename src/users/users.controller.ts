import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { Roles, RolesGuard, SessionUser, currentUser } from "../common/access";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { UsersService } from "./users.service";
import { CreateUserDto, ResetPasswordDto, UpdateUserDto } from "./dto/user.dto";

/**
 * Доступ к учёткам — только у суперадмина (ТЗ 3.2). РОПу свои отделы отдадим отдельно:
 * сейчас любое действие с людьми видит один человек, и это записано в журнале.
 */
@Controller("api/users")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles("superadmin")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Get("departments")
  departments() {
    return this.users.departmentsList();
  }

  @Post()
  create(@Body() dto: CreateUserDto, @currentUser() actor: SessionUser, @Req() request: Request) {
    return this.users.create(dto, actor, request.ip ?? null);
  }

  @Patch(":id")
  update(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @currentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.users.update(id, dto, actor, request.ip ?? null);
  }

  /** PUT принимаем наравне с PATCH: админка исторически шлёт PUT */
  @Put(":id")
  updatePut(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @currentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.users.update(id, dto, actor, request.ip ?? null);
  }

  /** тело необязательное: без пароля сгенерируем и покажем один раз */
  @HttpCode(200)
  @Post(":id/password")
  password(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ResetPasswordDto | undefined,
    @currentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.users.resetPassword(id, dto?.password, actor, request.ip ?? null);
  }

  @HttpCode(200)
  @Post(":id/unlock")
  unlock(@Param("id", ParseIntPipe) id: number, @currentUser() actor: SessionUser, @Req() request: Request) {
    return this.users.unlock(id, actor, request.ip ?? null);
  }
}
