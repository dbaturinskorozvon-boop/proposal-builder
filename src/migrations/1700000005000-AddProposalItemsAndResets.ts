import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Схема под серверный пересчёт и аналитику (ТЗ 3.4, этап 2):
 *
 * - `proposal_items` — состав КП нормализованными строками. items_json в реестре остаётся (так
 *   строка самодостаточна), но пересчёт по прайсу, рейтинг позиций и повторное открытие формы
 *   работают по индексам: proposal_id, ref, category.
 * - `proposals.client_totals` — JSON чисел, которые прислал конструктор: серверные суммы становятся
 *   главными, клиентские сохраняются для сверки расхождений.
 * - Индексы `proposals.deal_id` (проверка дублей и съёмки сделок) и `proposals.department_key`
 *   (область видимости РОПа и фильтр отдела) — оба запроса шли полным сканированием.
 * - `password_resets` — одноразовые токены сброса по email (ТЗ 3.2); таблица опережает отправитель
 *   писем: схема готова, потоки появятся с почтовым ящиком.
 *
 * Обратная совместимость: состав старых строк переносится из items_json одной вставкой.
 */
export class AddProposalItemsAndResets1700000005000 implements MigrationInterface {
  name = "AddProposalItemsAndResets1700000005000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "proposal_items" (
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
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_proposal" ON "proposal_items" ("proposal_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_ref" ON "proposal_items" ("ref")`);
    await queryRunner.query(`CREATE INDEX "IDX_proposal_items_category" ON "proposal_items" ("category")`);

    await queryRunner.query(`
      CREATE TABLE "password_resets" (
        "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
        "user_id" integer NOT NULL,
        "token_hash" text NOT NULL UNIQUE,
        "expires_at" text NOT NULL,
        "used_at" text NULL,
        "created_at" text NOT NULL,
        "created_ip" text NULL,
        CONSTRAINT "FK_password_resets_user" FOREIGN KEY ("user_id") REFERENCES "users"("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_password_resets_user" ON "password_resets" ("user_id")`);

    await queryRunner.query(`ALTER TABLE "proposals" ADD COLUMN "client_totals" text NULL`);
    await queryRunner.query(`CREATE INDEX "IDX_proposals_deal" ON "proposals" ("deal_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_proposals_department" ON "proposals" ("department_key")`);

    // состав старых строк: items_json -> proposal_items; битый JSON и мусор пропускаем
    const rows = await queryRunner.query(
      `SELECT id, items_json, created_at FROM proposals WHERE items_json IS NOT NULL AND items_json != 'null'`,
    );
    for (const row of rows as Array<{ id: string; items_json: string; created_at: string }>) {
      let items: unknown;
      try {
        items = JSON.parse(row.items_json);
      } catch {
        continue;
      }
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        if (!item || typeof item !== "object" || typeof (item as Record<string, unknown>).name !== "string") continue;
        const value = item as Record<string, unknown>;
        await queryRunner.query(
          `INSERT INTO "proposal_items"
             ("proposal_id","ref","name","category","monthly","one_time","qty","period_months","created_at")
           VALUES (?,?,?,?,?,?,?,?,?)`,
          [
            row.id,
            typeof value.ref === "string" ? value.ref : null,
            String(value.name).slice(0, 300),
            value.category === "addon" ? "addon" : "product",
            Number(value.monthly) || 0,
            Number(value.oneTime) || 0,
            Number(value.qty) || 1,
            Number(value.periodMonths) || 1,
            row.created_at,
          ],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // колонку client_totals в SQLite убирают только пересозданием таблицы реестра — боевые данные
    // не трогаем: колонка просто перестаёт использоваться; индексы и новые таблицы снимаем
    await queryRunner.query(`DROP TABLE IF EXISTS "proposal_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "password_resets"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_proposals_deal"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_proposals_department"`);
  }
}
