import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Индексы под реальные запросы реестра (scope.ts) и внешний ключ состава.
 *
 * - proposals.user_id: менеджер и РОП видят свои строки (p.userId = :me / :ropSelf), колонка
 *   была без индекса — каждый открытый реестр платил полным сканированием.
 * - proposals.created_at: реестр сортируется createdAt DESC, id DESC; без индекса каждая
 *   выборка — filesort поверх всей таблицы.
 * - proposal_items(created_at, ref): рейтинг позиций за период — диапазон по левому префиксу,
 *   группировка по позиции правым столбцом.
 * - password_resets.expires_at: зачистка просроченных токенов по расписанию.
 * - FK proposal_items.proposal_id -> proposals.id ON DELETE CASCADE: состав не может остаться
 *   без своего реестра. SQLite добавляет FK только пересозданием таблицы, поэтому состав
 *   пересоздаётся с переносом строк; родитель (proposals) не трогается.
 *
 * down(): индексы снимаются, состав возвращается в таблицу без ограничения (тот же перенос).
 */
export class AddRegistryQueryIndexes1700000006000 implements MigrationInterface {
  name = "AddRegistryQueryIndexes1700000006000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX "IDX_proposals_user" ON "proposals" ("user_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_proposals_created" ON "proposals" ("created_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_password_resets_expires" ON "password_resets" ("expires_at")`);
    // индекс периода создаётся ПОСЛЕ пересоздания: DROP TABLE снимает и его, и после RENAME
    // он должен вернуться (на боевой базе его довернул 1700000006100, уже отработавший 6000)

    await queryRunner.query(`
      CREATE TABLE "proposal_items_rebuilt" (
        "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
        "proposal_id" text NOT NULL,
        "ref" text NULL,
        "name" text NOT NULL,
        "category" text NOT NULL CHECK( "category" IN ('product','addon') ),
        "monthly" real NOT NULL DEFAULT (0),
        "one_time" real NOT NULL DEFAULT (0),
        "qty" integer NOT NULL DEFAULT (1),
        "period_months" integer NOT NULL DEFAULT (1),
        "created_at" text NOT NULL,
        CONSTRAINT "FK_proposal_items_proposal" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      INSERT INTO "proposal_items_rebuilt"
        ("id","proposal_id","ref","name","category","monthly","one_time","qty","period_months","created_at")
      SELECT "id","proposal_id","ref","name","category","monthly","one_time","qty","period_months","created_at"
      FROM "proposal_items"
    `);
    await queryRunner.query(`DROP TABLE "proposal_items"`);
    await queryRunner.query(`ALTER TABLE "proposal_items_rebuilt" RENAME TO "proposal_items"`);
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_proposal" ON "proposal_items" ("proposal_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_ref" ON "proposal_items" ("ref")`);
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_category" ON "proposal_items" ("category")`);
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_period" ON "proposal_items" ("created_at","ref")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_proposals_user"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_proposals_created"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_proposal_items_period"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_password_resets_expires"`);

    await queryRunner.query(`
      CREATE TABLE "proposal_items_plain" (
        "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
        "proposal_id" text NOT NULL,
        "ref" text NULL,
        "name" text NOT NULL,
        "category" text NOT NULL CHECK( "category" IN ('product','addon') ),
        "monthly" real NOT NULL DEFAULT (0),
        "one_time" real NOT NULL DEFAULT (0),
        "qty" integer NOT NULL DEFAULT (1),
        "period_months" integer NOT NULL DEFAULT (1),
        "created_at" text NOT NULL
      )
    `);
    await queryRunner.query(`
      INSERT INTO "proposal_items_plain"
        ("id","proposal_id","ref","name","category","monthly","one_time","qty","period_months","created_at")
      SELECT "id","proposal_id","ref","name","category","monthly","one_time","qty","period_months","created_at"
      FROM "proposal_items"
    `);
    await queryRunner.query(`DROP TABLE "proposal_items"`);
    await queryRunner.query(`ALTER TABLE "proposal_items_plain" RENAME TO "proposal_items"`);
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_proposal" ON "proposal_items" ("proposal_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_ref" ON "proposal_items" ("ref")`);
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_category" ON "proposal_items" ("category")`);
  }
}
