import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Not, Repository } from "typeorm";
import { User } from "../entities/user.entity";
import { Department } from "../entities/department.entity";
import { AuthService } from "../auth/auth.service";
import { AuditService } from "../audit/audit.service";
import { SessionUser } from "../common/access";
import { toUserJson } from "../common/serialize";
import { nowIso } from "../common/utils";
import { roles, CreateUserInput, UpdateUserInput } from "../shared/contracts/users.shape";

const normEmail = (email: string) =>
  String(email || "")
    .trim()
    .toLowerCase();

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  list() {
    return this.users
      .find({ order: { role: "ASC", fullName: "ASC" } })
      .then((rows) => ({ rows: rows.map(toUserJson) }));
  }

  async get(id: number): Promise<User> {
    const user = await this.users.findOne({ where: { id: Number(id) } });
    if (!user) throw new NotFoundException("Пользователя нет");
    return user;
  }

  private async assertDepartments(keys: string[]): Promise<string[]> {
    if (!keys.length) return [];
    const known = await this.departments.find({ where: { key: In(keys) } });
    if (known.length !== new Set(keys).size) throw new BadRequestException("Неизвестное направление доступа");
    return keys;
  }

  /** пароль выдаём один раз, в ответе; в базе остаётся только scrypt-хэш */
  async create(dto: CreateUserInput, actor: SessionUser, ip: string | null) {
    const email = normEmail(dto.email);
    if (!email) throw new BadRequestException("Нужен email");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException("Непохожий email");
    const fullName = String(dto.fullName ?? dto.full_name ?? "").trim();
    if (!fullName) throw new BadRequestException("Укажите ФИО");
    if (await this.users.findOne({ where: { email } })) throw new BadRequestException("Такой email уже используется");
    const password = String(dto.password || "");
    const generated = !password;
    if (!generated && password.length < 8) throw new BadRequestException("Пароль короче 8 символов");
    if (!roles.includes(dto.role)) throw new BadRequestException("Роль: superadmin, rop или manager");
    const departments = await this.assertDepartments(Array.isArray(dto.departments) ? dto.departments : []);
    const issued = generated ? await this.auth.generatePassword() : password;

    const user = new User();
    user.email = email;
    user.passwordHash = "";
    user.fullName = fullName.slice(0, 200);
    user.role = dto.role as User["role"];
    user.departments = JSON.stringify(departments);
    user.managerId = dto.managerId === undefined || dto.managerId === null ? null : Number(dto.managerId);
    user.isActive = 1;
    user.mustChangePassword = generated ? 1 : 0;
    user.failedAttempts = 0;
    user.lockedUntil = null;
    user.lastLoginAt = null;
    user.createdAt = nowIso();
    user.createdBy = actor.email;
    user.updatedAt = null;
    user.updatedBy = actor.email;
    user.passwordHash = await this.auth.hash(issued);
    const saved = await this.users.save(user);
    await this.audit.write(actor, "user.create", { id: saved.id, email, role: saved.role, departments, generated }, ip);
    return { ...toUserJson(saved), ...(generated ? { password: issued, generated: true } : {}) };
  }

  /** PATCH /api/users/:id — меняем только то, что пришло; деактивация закрывает открытые входы */
  async update(id: number, dto: UpdateUserInput, actor: SessionUser, ip: string | null) {
    const target = await this.get(id);
    const patch: Partial<User> = { updatedAt: nowIso(), updatedBy: actor.email };
    const changed: Record<string, unknown> = {};

    if (dto.fullName !== undefined) {
      const fullName = String(dto.fullName || "")
        .trim()
        .slice(0, 200);
      if (!fullName) throw new BadRequestException("Укажите ФИО");
      patch.fullName = fullName;
      changed.fullName = fullName;
    }
    if (dto.role !== undefined && dto.role !== target.role) {
      if (!roles.includes(dto.role)) throw new BadRequestException("Роль: superadmin, rop или manager");
      await this.assertNotLastSuperadmin(target, dto.role);
      patch.role = dto.role as User["role"];
      changed.role = dto.role;
    }
    if (dto.departments !== undefined) {
      const departments = await this.assertDepartments(dto.departments);
      patch.departments = JSON.stringify(departments);
      changed.departments = departments;
    }
    if (dto.managerId !== undefined) {
      patch.managerId = dto.managerId === null ? null : Number(dto.managerId);
      changed.managerId = patch.managerId;
    }
    if (dto.isActive !== undefined) {
      const isActive = dto.isActive ? 1 : 0;
      if (!isActive && actor.id === target.id)
        throw new BadRequestException("Нельзя деактивировать собственную учётку");
      if (!isActive) await this.assertNotLastSuperadmin(target, target.role);
      patch.isActive = isActive;
      changed.isActive = dto.isActive;
    }

    await this.users.update({ id: target.id }, patch);
    if (dto.isActive === false) await this.auth.destroyUserSessions(target.id);
    await this.audit.write(actor, "user.update", { id: target.id, email: target.email, ...changed }, ip);
    return toUserJson({ ...target, ...patch });
  }

  /** суперадмин не может остаться один: иначе админку невозможно кому-то открыть */
  private async assertNotLastSuperadmin(target: User, nextRole: string): Promise<void> {
    if (target.role !== "superadmin" || nextRole === "superadmin") return;
    const others = await this.users.count({ where: { role: "superadmin", isActive: 1, id: Not(target.id) } });
    if (!others) throw new BadRequestException("Нельзя оставить админку без суперадмина");
  }

  async resetPassword(id: number, password: string | undefined, actor: SessionUser, ip: string | null) {
    const target = await this.get(id);
    if (password && password.length < 8) throw new BadRequestException("Пароль короче 8 символов");
    const result = await this.auth.setAdminPassword(target, actor.email, password);
    await this.audit.write(
      actor,
      "user.password.reset",
      { id: target.id, email: target.email, generated: result.generated },
      ip,
    );
    return { password: result.password, generated: result.generated };
  }

  async unlock(id: number, actor: SessionUser, ip: string | null) {
    const target = await this.get(id);
    await this.auth.unlock(target, actor.email);
    await this.audit.write(actor, "user.unlock", { id: target.id, email: target.email }, ip);
    return { ok: true };
  }

  /** направления для формы доступа — те же id, что в админке */
  departmentsList() {
    return this.departments.find({ order: { sort: "ASC" } });
  }
}
