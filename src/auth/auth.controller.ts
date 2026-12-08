import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { ShapePipe } from "../shape/shape.pipe";
import { changePasswordShape, loginShape, ChangePasswordInput, LoginInput } from "../shared/contracts/auth.shape";
import { SessionAuthGuard, clearSessionCookie, readSessionCookie, setSessionCookie } from "./session-auth.guard";
import { SessionUser, currentUser } from "../common/access";
import { AuditService } from "../audit/audit.service";

@Controller("api")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  @Post("login")
  @HttpCode(200)
  @UseGuards(AuthGuard("local"))
  async login(
    @Body(new ShapePipe(loginShape)) _dto: LoginInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @currentUser() user: SessionUser,
  ) {
    const { token, expiresAt } = await this.auth.issueSession(
      user.id,
      request.ip ?? null,
      String(request.headers["user-agent"] || "").slice(0, 300) || null,
    );
    setSessionCookie(response, token, expiresAt);
    return user; // плоский ответ, как /api/me: фронту не нужно угадывать обёртку
  }

  @Post("logout")
  @HttpCode(200)
  @UseGuards(SessionAuthGuard)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @currentUser() user: SessionUser,
  ) {
    await this.auth.destroyToken(readSessionCookie(request));
    await this.audit.write(user, "logout", null, request.ip ?? null);
    clearSessionCookie(response);
    return { ok: true };
  }

  @Get("me")
  @UseGuards(SessionAuthGuard)
  me(@currentUser() user: SessionUser) {
    return user; // плоский ответ: админка читает role и mustChangePassword прямо из тела
  }

  /** смена своего пароля; после неё все открытые входы закрываются (см. AuthService.changeOwnPassword) */
  @Post("password")
  @HttpCode(200)
  @UseGuards(SessionAuthGuard)
  async password(
    @Body(new ShapePipe(changePasswordShape)) dto: ChangePasswordInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @currentUser() user: SessionUser,
  ) {
    await this.auth.changeOwnPassword(user.id, dto.current, dto.next);
    await this.audit.write(user, "password.change", null, request.ip ?? null);
    // сессии уже закрыты в сервисе, cookie снимаем здесь же, чтобы браузер не держал мёртвый токен
    clearSessionCookie(response);
    return { ok: true };
  }
}
