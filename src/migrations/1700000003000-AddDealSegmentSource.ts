import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Сегмент и источник сделки. ТЗ просит аналитику по сегментам и «источник лида», а в amoCRM это
 * обычные поля карточки («Сегмент», «Первоисточник (вход)») — заводим под них колонки снимка.
 * Обе пустые до первой синхронизации, поэтому старые строки трогать не нужно.
 */
export class AddDealSegmentSource1700000003000 implements MigrationInterface {
  name = "AddDealSegmentSource1700000003000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "deal_sync" ADD COLUMN "segment" text NULL`);
    await queryRunner.query(`ALTER TABLE "deal_sync" ADD COLUMN "source" text NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // в SQLite убрать колонку можно только пересозданием таблицы; снимок — кэш, который
    // догоняет следующая синхронизация, поэтому откат просто удаляет таблицу целиком
    await queryRunner.query(`DROP TABLE "deal_sync"`);
  }
}
