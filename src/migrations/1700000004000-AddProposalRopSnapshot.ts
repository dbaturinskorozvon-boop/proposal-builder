import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Снимок РОПа на момент создания КП (ТЗ 3.4): в записи хранится не нынешний состав команды,
 * а тот, кто вел отдел, когда КП было выставлено. JSON-массив [{id, fullName}] или NULL —
 * у старых записей снимка нет и задним числом его не восстановить.
 */
export class AddProposalRopSnapshot1700000004000 implements MigrationInterface {
  name = "AddProposalRopSnapshot1700000004000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "proposals" ADD COLUMN "rop_snapshot" text NULL`);
  }

  public async down(): Promise<void> {
    // в SQLite колонку убирают только пересозданием таблицы; реестр — боевые данные,
    // поэтому откат ничего не удаляет: колонка просто перестаёт использоваться
  }
}
