import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { existsSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { Repository } from "typeorm";
import { CatalogDoc } from "../entities/catalog-doc.entity";
import { Department } from "../entities/department.entity";
import { Proposal } from "../entities/proposal.entity";
import { User } from "../entities/user.entity";
import { AuthService } from "../auth/auth.service";
import { DB_PATH } from "../data-source";
import { SEEDS_ROOT } from "../project-root";
import { dayLocal, dealKeyOf, nowIso, sha256 } from "../common/utils";

const DEPARTMENTS = [
  { key: "kor2", name: "КОР-2", label: "Основной продукт", sort: 1 },
  { key: "discovery", name: "Дискавери", label: "Дискавери-продукты", sort: 2 },
  { key: "active", name: "Активные", label: "Активные продажи", sort: 3 },
  { key: "service", name: "Сервисные", label: "Сервисные продажи", sort: 4 },
];

/**
 * Первое заполнение. Идемпотентно: пустая таблица — заполняем, непустая — не трогаем.
 * Направления дописываются всегда, иначе новый отдел не появится после обновления кода.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger("seed");

  constructor(
    @InjectRepository(CatalogDoc) private readonly docs: Repository<CatalogDoc>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Proposal) private readonly proposals: Repository<Proposal>,
    private readonly auth: AuthService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.syncDepartments();
    await this.seedDocument();
    await this.seedUsers();
    await this.seedProposals();
  }

  private async syncDepartments(): Promise<void> {
    for (const item of DEPARTMENTS) {
      const exists = await this.departments.exist({ where: { key: item.key } });
      if (!exists) await this.departments.save(this.departments.create(item));
    }
  }

  /** справочник берётся из файла репозитория: боевой правкой считается то, что сохранено через API */
  private async seedDocument(): Promise<void> {
    if ((await this.docs.count()) > 0) return;
    const file = path.join(SEEDS_ROOT, "data.json");
    if (!existsSync(file)) {
      this.logger.warn(`нет файла ${file} — справочник не заполнен`);
      return;
    }
    const text = readFileSync(file, "utf8");
    JSON.parse(text); // битый файл в базу не кладём
    await this.docs.save(
      this.docs.create({ name: "data.json", body: text, sha: sha256(text), updatedAt: nowIso(), updatedBy: "seed" }),
    );
    this.logger.log(`data.json положен в documents, sha ${sha256(text).slice(0, 12)}`);
  }

  /**
   * Первоначальные учётки. Пароли (кроме известных из старого кода РОПов) — случайные,
   * пишутся рядом с базой в INITIAL_ACCESS.txt (права 600); смена обязательна при первом входе.
   */
  private async seedUsers(): Promise<void> {
    if ((await this.users.count()) > 0) return;
    const plans = [
      {
        email: "admin@skorozvon.ru",
        name: "Администратор",
        role: "superadmin" as const,
        departments: ["kor2", "discovery", "active", "service"],
        password: this.auth.generatePassword(),
        must: 1,
      },
      {
        email: "dbaturin@skorozvon.ru",
        name: "Дмитрий Батурин",
        role: "superadmin" as const,
        departments: ["kor2", "discovery", "active", "service"],
        password: this.auth.generatePassword(),
        must: 1,
      },
      {
        email: "rop.kor2@skorozvon.ru",
        name: "РОП КОР-2",
        role: "rop" as const,
        departments: ["kor2"],
        password: "rop12345",
        must: 1,
      },
      {
        email: "rop.discovery@skorozvon.ru",
        name: "РОП Дискавери",
        role: "rop" as const,
        departments: ["discovery"],
        password: "rop12345",
        must: 1,
      },
    ];
    const secrets: string[] = [];
    for (const plan of plans) {
      await this.users.save(
        this.users.create({
          email: plan.email.toLowerCase(),
          passwordHash: this.auth.hash(plan.password),
          fullName: plan.name,
          role: plan.role,
          departments: JSON.stringify(plan.departments),
          managerId: null,
          isActive: 1,
          mustChangePassword: plan.must,
          failedAttempts: 0,
          lockedUntil: null,
          lastLoginAt: null,
          createdAt: nowIso(),
          createdBy: "seed",
          updatedAt: null,
          updatedBy: null,
        }),
      );
      if (plan.password !== "rop12345") secrets.push(`${plan.email} — ${plan.password}`);
    }

    const file = path.join(path.dirname(DB_PATH), "INITIAL_ACCESS.txt");
    const text =
      "Первоначальные доступы к админке конструктора КП (" +
      nowIso() +
      ")\n" +
      "Смена пароля обязательна при первом входе. Файл удалить, когда доступы розданы.\n\n" +
      secrets.join("\n") +
      "\n\nРОП-учётки (rop.kor2, rop.discovery): пароль rop12345 из старого кода, тоже с обязательной сменой.\n";
    try {
      writeFileSync(file, text, { mode: 0o600 });
      this.logger.log(`учётки созданы, первичные пароли — в ${file}`);
    } catch (error) {
      this.logger.error(`не удалось записать ${file}: ${(error as Error).message}`);
    }
  }

  /** старые демо-записи proposals.json переносятся как есть, но с source=import-demo */
  private async seedProposals(): Promise<void> {
    if ((await this.proposals.count()) > 0) return;
    const file = path.join(SEEDS_ROOT, "proposals.json");
    if (!existsSync(file)) return;
    let rows: any[];
    try {
      rows = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      this.logger.warn("proposals.json разобрать не удалось — пропускаю");
      return;
    }
    if (!Array.isArray(rows) || !rows.length) return;
    const doc = await this.docs.findOne({ where: { name: "data.json" } });
    for (const item of rows) {
      const createdAt = item.date || nowIso();
      const entity = this.proposals.create({
        id: String(item.id || "import-" + Math.random().toString(36).slice(2, 10)),
        createdAt,
        dayLocal: dayLocal(new Date(createdAt)),
        status: "issued",
        managerId: item.managerId === undefined || item.managerId === null ? null : String(item.managerId),
        managerName: item.managerName || null,
        departmentKey: item.departmentKey || null,
        company: item.company || null,
        proposalType: item.proposalType || null,
        dealKey: dealKeyOf({ dealId: null, company: item.company }),
        versionNumber: 1,
        isLatest: 1,
        productTotal: Number(item.productTotal) || 0,
        extrasTotal: Number(item.extrasTotal) || 0,
        total: Number(item.total) || 0,
        discountAmount: Number(item.discountAmount) || 0,
        priceVersion: doc?.sha ?? null,
        source: "import-demo",
      });
      await this.proposals.save(entity);
    }
    this.logger.log(`проимпортировано демо-записей: ${rows.length}`);
  }
}
