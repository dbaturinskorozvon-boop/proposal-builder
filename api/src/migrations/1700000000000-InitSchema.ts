import { MigrationInterface, QueryRunner } from "typeorm";

/** Первая схема. Создана `npm run migration:generate` по сущностям, править её можно только добавляя новые миграции. */
export class InitSchema1700000000000 implements MigrationInterface {
    name = 'InitSchema1700000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "users" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "email" text NOT NULL, "password_hash" text NOT NULL, "full_name" text NOT NULL, "role" varchar CHECK( "role" IN ('superadmin','rop','manager') ) NOT NULL, "departments" text NOT NULL DEFAULT ('[]'), "manager_id" integer, "is_active" integer NOT NULL DEFAULT (1), "must_change_password" integer NOT NULL DEFAULT (0), "failed_attempts" integer NOT NULL DEFAULT (0), "locked_until" text, "last_login_at" text, "created_at" text NOT NULL, "created_by" text, "updated_at" text, "updated_by" text, CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"))`);
        await queryRunner.query(`CREATE TABLE "sessions" ("token_hash" text PRIMARY KEY NOT NULL, "user_id" integer NOT NULL, "created_at" text NOT NULL, "expires_at" text NOT NULL, "ip" text, "user_agent" text)`);
        await queryRunner.query(`CREATE TABLE "departments" ("key" text PRIMARY KEY NOT NULL, "name" text NOT NULL, "label" text, "sort" integer NOT NULL DEFAULT (0))`);
        await queryRunner.query(`CREATE TABLE "proposals" ("id" text PRIMARY KEY NOT NULL, "created_at" text NOT NULL, "day_local" text NOT NULL, "status" varchar CHECK( "status" IN ('draft','issued') ) NOT NULL DEFAULT ('issued'), "manager_id" text, "manager_name" text, "department_key" text, "manager_departments" text, "company" text, "proposal_type" text, "deal_url" text, "deal_id" integer, "deal_key" text, "version_number" integer NOT NULL DEFAULT (1), "is_latest" integer NOT NULL DEFAULT (1), "product_total" real NOT NULL DEFAULT (0), "extras_total" real NOT NULL DEFAULT (0), "total" real NOT NULL DEFAULT (0), "addons_count" integer, "discount_amount" real NOT NULL DEFAULT (0), "price_version" text, "composition" text, "items_json" text, "source" text, "ip" text, "user_id" integer)`);
        await queryRunner.query(`CREATE INDEX "IDX_0fc338504f709f6e02cd0997a8" ON "proposals" ("deal_key") `);
        await queryRunner.query(`CREATE INDEX "IDX_de880aa5b21c10b8e2267c10e9" ON "proposals" ("is_latest") `);
        await queryRunner.query(`CREATE INDEX "IDX_15a3268327a823a4b20ea1c781" ON "proposals" ("manager_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_f30ca8996d0fc217fa9d354503" ON "proposals" ("day_local") `);
        await queryRunner.query(`CREATE TABLE "documents" ("name" text PRIMARY KEY NOT NULL, "body" text NOT NULL, "sha" text NOT NULL, "updated_at" text NOT NULL, "updated_by" text)`);
        await queryRunner.query(`CREATE TABLE "documents_history" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "name" text NOT NULL, "body" text NOT NULL, "sha" text NOT NULL, "updated_at" text NOT NULL, "updated_by" text, "replaced_at" text NOT NULL, "replaced_by" text)`);
        await queryRunner.query(`CREATE TABLE "audit_log" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "user_id" integer, "actor_email" text, "action" text NOT NULL, "payload" text, "ip" text, "created_at" text NOT NULL)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "audit_log"`);
        await queryRunner.query(`DROP TABLE "documents_history"`);
        await queryRunner.query(`DROP TABLE "documents"`);
        await queryRunner.query(`DROP INDEX "IDX_f30ca8996d0fc217fa9d354503"`);
        await queryRunner.query(`DROP INDEX "IDX_15a3268327a823a4b20ea1c781"`);
        await queryRunner.query(`DROP INDEX "IDX_de880aa5b21c10b8e2267c10e9"`);
        await queryRunner.query(`DROP INDEX "IDX_0fc338504f709f6e02cd0997a8"`);
        await queryRunner.query(`DROP TABLE "proposals"`);
        await queryRunner.query(`DROP TABLE "departments"`);
        await queryRunner.query(`DROP TABLE "sessions"`);
        await queryRunner.query(`DROP TABLE "users"`);
    }

}
