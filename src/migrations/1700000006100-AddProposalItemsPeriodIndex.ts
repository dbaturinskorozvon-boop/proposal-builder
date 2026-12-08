import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Допонный индекс периода состава: 1700000006000 создал таблицу состава с FK пересозданием,
 * и индекс (created_at, ref) на боевой базе не прижил — он создавался до DROP TABLE.
 * Здесь он доверняется; на свежих базах 6000 уже создаёт его сам, поэтому IF NOT EXISTS.
 */
export class AddProposalItemsPeriodIndex1700000006100 implements MigrationInterface {
  name = "AddProposalItemsPeriodIndex1700000006100";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_proposal_items_period" ON "proposal_items" ("created_at","ref")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_proposal_items_period"`);
  }
}
