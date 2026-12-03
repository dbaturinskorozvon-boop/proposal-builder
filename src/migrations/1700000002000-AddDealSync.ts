import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Снимки сделок из amoCRM. Отдельная таблица, а не колонки в реестре: несколько версий одного КП должны
 * видеть один и тот же этап сделки, и обновление снимка не должно трогать строки реестра.
 */
export class AddDealSync1700000002000 implements MigrationInterface {
  name = "AddDealSync1700000002000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "deal_sync" ("deal_id" text PRIMARY KEY NOT NULL, "pipeline_id" integer, "pipeline_name" text, ` +
        `"stage_id" integer, "stage_name" text, "outcome" text NOT NULL DEFAULT ('unknown'), "price" real NOT NULL DEFAULT (0), ` +
        `"responsible_name" text, "sector" text, "tags" text, "deal_updated_at" integer, "synced_at" text NOT NULL, "error" text)`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_deal_sync_outcome" ON "deal_sync" ("outcome")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_deal_sync_outcome"`);
    await queryRunner.query(`DROP TABLE "deal_sync"`);
  }
}
