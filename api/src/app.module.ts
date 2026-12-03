import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { dataSourceOptions } from "./data-source";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { ProposalsModule } from "./proposals/proposals.module";
import { CatalogModule } from "./catalog/catalog.module";
import { AuditModule } from "./audit/audit.module";
import { HealthModule } from "./health/health.module";
import { SeedModule } from "./seed/seed.module";
import { PagesModule } from "./pages/pages.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot(dataSourceOptions),
    AuditModule,
    AuthModule,
    UsersModule,
    ProposalsModule,
    CatalogModule,
    HealthModule,
    SeedModule,
    PagesModule          // последним: его перехватывающий маршрут не должен затенить /api и /data.json
  ]
})
export class AppModule {}
