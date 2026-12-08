import { mkdirSync } from "fs";
import { dirname, join } from "path";
import { DataSource, DataSourceOptions } from "typeorm";
import { User } from "./entities/user.entity";
import { Session } from "./entities/session.entity";
import { Department } from "./entities/department.entity";
import { Proposal } from "./entities/proposal.entity";
import { CatalogDoc } from "./entities/catalog-doc.entity";
import { CatalogHistory } from "./entities/catalog-history.entity";
import { AuditLog } from "./entities/audit-log.entity";
import { DealSync } from "./entities/deal-sync.entity";
import { ProposalItem } from "./entities/proposal-item.entity";
import { PasswordReset } from "./entities/password-reset.entity";

/**
 * Файл базы живёт в проекте — `data/kp.sqlite` в корне (в `.gitignore`: боевые данные
 * и первичные пароли не должны попадать в git). Свой экземпляр для проверок задаётся через
 * KP_DB_PATH, боевой — через том в стеке. Каталога нет — создаём, файла нет — TypeORM создаст
 * базу, миграции построят схему, сид положит справочник и доступы: пустой клон поднимается
 * одной командой, подготавливать ничего не нужно.
 */
export const DEFAULT_DB_PATH = join(__dirname, "..", "data", "kp.sqlite");
export const DB_PATH = process.env.KP_DB_PATH || DEFAULT_DB_PATH;

/** SQLite не создаёт каталог: без этой строки первый запуск на пустом клоне упал бы с невнятным
 * «unable to open database file» */
mkdirSync(dirname(DB_PATH), { recursive: true });

/** Один список сущностей общий для приложения и CLI миграций. */
export const entities = [
  User,
  Session,
  Department,
  Proposal,
  CatalogDoc,
  CatalogHistory,
  AuditLog,
  DealSync,
  ProposalItem,
  PasswordReset,
];

export const dataSourceOptions: DataSourceOptions = {
  type: "better-sqlite3",
  database: DB_PATH,
  entities,
  migrations: [__dirname + "/migrations/*.{ts,js}"],
  migrationsTableName: "typeorm_migrations",
  // схему правим только миграциями: synchronize на живой базе меняет таблицы без следа
  synchronize: false,
  // перед тем как принять первый запрос, недогнанные миграции применяются (первый запуск = создание схемы)
  migrationsRun: true,
  // WAL: читать реестр можно, пока идёт запись очередной генерации
  enableWAL: true,
};

export const AppDataSource = new DataSource(dataSourceOptions);
