import { DataSource, DataSourceOptions } from "typeorm";
import { User } from "./entities/user.entity";
import { Session } from "./entities/session.entity";
import { Department } from "./entities/department.entity";
import { Proposal } from "./entities/proposal.entity";
import { CatalogDoc } from "./entities/catalog-doc.entity";
import { CatalogHistory } from "./entities/catalog-history.entity";
import { AuditLog } from "./entities/audit-log.entity";

export const DB_PATH = process.env.KP_DB_PATH || "/data/kp.sqlite";

/** Один список сущностей общий для приложения и CLI миграций. */
export const entities = [User, Session, Department, Proposal, CatalogDoc, CatalogHistory, AuditLog];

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
  enableWAL: true
};

export const AppDataSource = new DataSource(dataSourceOptions);
