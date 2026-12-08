import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { TypeOrmModule } from "@nestjs/typeorm";
import { dataSourceOptions } from "./data-source";
import { readableEnvFile } from "./common/env-file";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { ProposalsModule } from "./proposals/proposals.module";
import { CatalogModule } from "./catalog/catalog.module";
import { AuditModule } from "./audit/audit.module";
import { HealthModule } from "./health/health.module";
import { AmocrmModule } from "./amocrm/amocrm.module";
import { SeedModule } from "./seed/seed.module";
import { PagesModule } from "./pages/pages.module";
import { AdminVueModule } from "./admin-vue/admin-vue.module";

@Module({
  imports: [
    // .env — удобство для запуска вне контейнера: если файл не читается, живём на переменных окружения
    ConfigModule.forRoot(
      readableEnvFile() ? { isGlobal: true, envFilePath: readableEnvFile()! } : { isGlobal: true, ignoreEnvFile: true },
    ),
    // часы для фоновых задач (синхронизация сделок); самих задач пока одна — deal_sync
    ScheduleModule.forRoot(),
    TypeOrmModule.forRoot(dataSourceOptions),
    AuditModule,
    AuthModule,
    UsersModule,
    ProposalsModule,
    CatalogModule,
    HealthModule,
    AmocrmModule,
    SeedModule,
    AdminVueModule,
    PagesModule, // последним: его перехватывающий маршрут не должен затенить /api и /data.json
  ],
})
export class AppModule {}
