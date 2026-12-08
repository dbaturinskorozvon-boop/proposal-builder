import { BadRequestException, HttpException, HttpStatus, Injectable, UnauthorizedException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomBytes, createHash } from "crypto";
import { Repository } from "typeorm";
import { User } from "../entities/user.entity";
import { Session } from "../entities/session.entity";
import { SessionUser } from "../common/access";
import { hashPassword, verifyPassword } from "../common/password";
import { nowIso, parseJsonArray, readablePassword } from "../common/utils";
import { AuditService } from "../audit/audit.service";

const SESSION_HOURS = 12;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    private readonly audit: AuditService,
  ) {}

  toSessionUser(user: User): SessionUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      departments: parseJsonArray(user.departments),
      managerId: user.managerId ?? null,
      mustChangePassword: user.mustChangePassword === 1,
    };
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOne({
      where: {
        email: String(email || "")
          .trim()
          .toLowerCase(),
      },
    });
  }

  private isLocked(user: User): boolean {
    return !!user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now();
  }

  /**
   * Проверка учётных данных. Заблокированную учётку не проверяем паролем вовсе:
   * попытки входа ограничены (ТЗ 3.2), и перебор не должен стоять cost-функции.
   */
  async validateCredentials(email: string, password: string, ip: string | null): Promise<User> {
    const user = await this.findByEmail(email);
    if (user && user.isActive === 1 && this.isLocked(user)) {
      // 429: на перебор пароля не тратим scrypt — счётчик попыток дешёвый
      throw new HttpException(
        "Слишком много неудачных попыток. Вход закрыт на 15 минут.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!user || user.isActive !== 1 || !verifyPassword(password, user.passwordHash)) {
      if (user && user.isActive === 1) {
        const locked = await this.registerFailure(user);
        await this.audit.write(user, "login.failed", { locked }, ip);
      }
      throw new UnauthorizedException("Неверный email или пароль");
    }
    await this.users.update({ id: user.id }, { failedAttempts: 0, lockedUntil: null, lastLoginAt: nowIso() });
    await this.audit.write(user, "login", null, ip);
    return user;
  }

  /** возвращает true, если после этой ошибки вход закрыт */
  private async registerFailure(user: User): Promise<boolean> {
    const attempts = (user.failedAttempts || 0) + 1;
    if (attempts >= MAX_FAILED) {
      const until = new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString();
      await this.users.update({ id: user.id }, { failedAttempts: 0, lockedUntil: until });
      return true;
    }
    await this.users.update({ id: user.id }, { failedAttempts: attempts });
    return false;
  }

  private tokenHash(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
  }

  /** токен сессии в базу кладём хэшем: украденная копия базы не даёт готовых сессий */
  async issueSession(
    userId: number,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ token: string; expiresAt: string }> {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600 * 1000).toISOString();
    await this.sessions.insert({
      tokenHash: this.tokenHash(token),
      userId,
      createdAt: nowIso(),
      expiresAt,
      ip,
      userAgent,
    });
    return { token, expiresAt };
  }

  async userFromToken(token: string | undefined | null): Promise<SessionUser | null> {
    if (!token) return null;
    const session = await this.sessions.findOne({ where: { tokenHash: this.tokenHash(token) } });
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() < Date.now()) {
      await this.sessions.delete({ tokenHash: session.tokenHash });
      return null;
    }
    const user = await this.users.findOne({ where: { id: session.userId } });
    if (!user || user.isActive !== 1) return null;
    return this.toSessionUser(user);
  }

  destroyToken(token: string | undefined | null): Promise<unknown> {
    if (!token) return Promise.resolve(null);
    return this.sessions.delete({ tokenHash: this.tokenHash(token) });
  }

  /** выход и деактивация закрывают все входы человека; записи в реестре остаются */
  destroyUserSessions(userId: number): Promise<unknown> {
    return this.sessions.delete({ userId });
  }

  async changeOwnPassword(userId: number, current: string, next: string): Promise<void> {
    if (next.length < 8) throw new BadRequestException("Новый пароль короче 8 символов");
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user || !verifyPassword(current, user.passwordHash)) {
      throw new UnauthorizedException("Текущий пароль неверный");
    }
    await this.users.update(
      { id: userId },
      { passwordHash: hashPassword(next), mustChangePassword: 0, updatedAt: nowIso(), updatedBy: user.email },
    );
    await this.destroyUserSessions(userId);
  }

  /** смена пароля администратором: без password — сгенерировать и отдать один раз */
  async setAdminPassword(
    target: User,
    actorEmail: string,
    password?: string,
  ): Promise<{ password: string; generated: boolean }> {
    const issued = password && password.length ? password : readablePassword(12);
    await this.users.update(
      { id: target.id },
      {
        passwordHash: hashPassword(issued),
        mustChangePassword: password && password.length ? 0 : 1,
        updatedAt: nowIso(),
        updatedBy: actorEmail,
      },
    );
    await this.destroyUserSessions(target.id);
    return { password: issued, generated: !password || !password.length };
  }

  /** обёртки для UsersService: чтобы алгоритм хэширования жил в одном месте */
  hash(password: string): string {
    return hashPassword(password);
  }

  generatePassword(): string {
    return readablePassword(12);
  }

  async unlock(target: User, actorEmail: string): Promise<void> {
    await this.users.update(
      { id: target.id },
      { failedAttempts: 0, lockedUntil: null, updatedAt: nowIso(), updatedBy: actorEmail },
    );
  }

  /** сессии дольше SESSION_HOURS всё равно не живут, но чистим их, чтобы база не пухла */
  async purgeExpired(): Promise<number> {
    const result = await this.sessions
      .createQueryBuilder()
      .delete()
      .where("expires_at < :now", { now: nowIso() })
      .execute();
    return result.affected ?? 0;
  }
}
