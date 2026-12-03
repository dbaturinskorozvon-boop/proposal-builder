import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy } from "passport-local";
import type { Request } from "express";
import { AuthService } from "./auth.service";
import { SessionUser } from "../common/access";

/**
 * passport-local: проверка email+пароль. Пароли — scrypt-хэши в таблице users, в коде их нет.
 * passReqToCallback нужен, чтобы в журнал попал адрес, с которого логинятся.
 * Важно: количество аргументов validate для passport-local значимо — с passReqToCallback
 * первым приходит request, и именно так Nest понимает, что нужен callback-стиль.
 */
@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy, "local") {
  constructor(private readonly auth: AuthService) {
    super({ usernameField: "email", passwordField: "password", passReqToCallback: true, session: false });
  }

  async validate(request: Request, email: string, password: string): Promise<SessionUser> {
    const user = await this.auth.validateCredentials(email, password, request.ip ?? null);
    return this.auth.toSessionUser(user);
  }
}
