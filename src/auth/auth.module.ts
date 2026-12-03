import { Global, Module } from "@nestjs/common";
import { PassportModule } from "@nestjs/passport";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../entities/user.entity";
import { Session } from "../entities/session.entity";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { LocalStrategy } from "./local.strategy";
import { OptionalAuthGuard, SessionAuthGuard } from "./session-auth.guard";
import { RolesGuard } from "../common/access";

/**
 * passport-local для проверки учётных данных + сессии в таблице sessions (переживают рестарт).
 * Модуль глобальный: стражи SessionAuthGuard/RolesGuard нужны почти каждому контроллеру,
 * и таскать imports по всем модулям — только повод забыть один и открыть маршрут без проверки.
 */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User, Session]), PassportModule],
  controllers: [AuthController],
  providers: [AuthService, LocalStrategy, RolesGuard, SessionAuthGuard, OptionalAuthGuard],
  exports: [AuthService, RolesGuard, SessionAuthGuard, OptionalAuthGuard],
})
export class AuthModule {}
