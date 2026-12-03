import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Поиск по кириллице. lower() в SQLite опускает только латиницу, поэтому регистронезависимый
 * поиск по названию компании держим в отдельных колонках, нормализованных на стороне Node.
 * Значения существующим строкам пересчитывает эта миграция (SQL с кириллицей не справился бы).
 */
export class AddSearchNormalization1700000001000 implements MigrationInterface {
  name = "AddSearchNormalization1700000001000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "proposals" ADD COLUMN "company_norm" text`);
    await queryRunner.query(`ALTER TABLE "proposals" ADD COLUMN "search_norm" text`);

    const rows: {
      id: string;
      company: string | null;
      manager_name: string | null;
      composition: string | null;
      deal_url: string | null;
    }[] = await queryRunner.query(`SELECT "id", "company", "manager_name", "composition", "deal_url" FROM "proposals"`);
    for (const row of rows) {
      const companyNorm = String(row.company || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ")
        .replace(/[«»"]/g, "");
      const searchNorm = [row.company, row.manager_name, row.composition, row.deal_url, row.id]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .slice(0, 4000);
      await queryRunner.query(`UPDATE "proposals" SET "company_norm" = ?, "search_norm" = ? WHERE "id" = ?`, [
        companyNorm || null,
        searchNorm || null,
        row.id,
      ]);
    }

    await queryRunner.query(`CREATE INDEX "IDX_proposals_company_norm" ON "proposals" ("company_norm")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // SQLite умеет убирать колонку начиная с 3.35 — на сервере новее
    await queryRunner.query(`DROP INDEX "IDX_proposals_company_norm"`);
    await queryRunner.query(`ALTER TABLE "proposals" DROP COLUMN "search_norm"`);
    await queryRunner.query(`ALTER TABLE "proposals" DROP COLUMN "company_norm"`);
  }
}
