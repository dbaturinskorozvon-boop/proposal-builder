import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { SessionUser } from "../models/session.model";

export const ROLES_KEY = "kp:roles";

/** @Roles("superadmin","rop") — право проверяет гвард, а не разметка кнопки на фронте. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

export type { SessionUser };

/** req.user ставит SessionAuthGuard; аугментация позволяет гварду и декоратору читать request.user без as any. */
declare module "express" {
  interface Request {
    user?: SessionUser | null;
  }
}

export const currentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): SessionUser | null => {
  const request = ctx.switchToHttp().getRequest<Request>();
  return request.user ?? null;
});

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const needed = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!needed || needed.length === 0) return true;
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;
    if (!user) throw new UnauthorizedException("Нужен вход в админку");
    if (!needed.includes(user.role)) throw new ForbiddenException("Недостаточно прав");
    return true;
  }
}

/** только свои отделы: РОП не расширяет права параметром direction в запросе */
export function allowedDepartments(user: SessionUser): string[] | null {
  if (user.role === "superadmin") return null; // null = без ограничения
  return user.departments || [];
}
