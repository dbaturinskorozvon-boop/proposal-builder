import { CanActivate, ExecutionContext, HttpException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { SessionUser } from "../common/access";

export const SESSION_COOKIE = "kp_session";

export const readSessionCookie = (request: Request): string | undefined => {
  const header = request.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return undefined;
};

/**
 * Права проверяет этот гвард: без cookie нет req.user, и ни один защищённый маршрут не выполнится.
 * Сессию держим в базе — деактивация или смена пароля закрывают открытые входы сразу.
 */
const PASSWORD_FIRST_PATHS = new Set(["/api/me", "/api/password", "/api/logout"]);

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const user = await this.auth.userFromToken(readSessionCookie(request));
    // 401 — не вошёл (фронт покажет форму входа), 403 — вошёл, но право не то
    if (!user) throw new UnauthorizedException("Нужен вход в админку");
    // выпущенный пароль действует до первой смены: без неё в работу не пускаем (ТЗ 3.2)
    if (user.mustChangePassword && !PASSWORD_FIRST_PATHS.has(request.path)) {
      // 423 LOCKED: вход есть, но работать нельзя, пока пароль не свой
      throw new HttpException("Смените пароль при первом входе", 423);
    }
    (request as any).user = user;
    return true;
  }
}

/** как SessionAuthGuard, но не требует входа: anonymous отдаёт null (главная страница конструктора) */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const user = await this.auth.userFromToken(readSessionCookie(request));
    (request as any).user = user as SessionUser | null;
    return true;
  }
}

export const setSessionCookie = (response: Response, token: string, expiresAt: string) => {
  // httpOnly: токен не читается из скриптов страницы; Secure не ставим — сайта без TLS по решению заказчика
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Expires=${new Date(expiresAt).toUTCString()}`,
  );
};

export const clearSessionCookie = (response: Response) => {
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`,
  );
};
