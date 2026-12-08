import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Снимок расчёта конструктора в реестре (ТЗ 3.4, 3.6): поля формы, по которых сервер пересчитал
 * суммы. Хранится, чтобы сохранённое КП можно было открыть карточкой и в перспективе — собрать
 * форму обратно; клиентские итоги живут в client_totals и здесь не дублируются.
 *
 * down(): колонку в SQLite снимают только пересозданием таблицы реестра — боевые данные не
 * трогаем, колонка просто перестаёт использоваться.
 */
export class AddProposalCalcSnapshot1700000007000 implements MigrationInterface {
  name = "AddProposalCalcSnapshot1700000007000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "proposals" ADD COLUMN "calc_json" text NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // намеренно пусто: см. комментарий выше
    await queryRunner.query("SELECT 1");
  }
}
