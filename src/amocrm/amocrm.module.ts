import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { DealSync } from "../entities/deal-sync.entity";
import { Proposal } from "../entities/proposal.entity";
import { AuditModule } from "../audit/audit.module";
import { AmocrmService } from "./amocrm.service";
import { AmocrmController } from "./amocrm.controller";
import { AmocrmWebhookController } from "./amocrm-webhook.controller";

/**
 * Интеграция с amoCRM: только чтение сделок. Модуль ничего не знает про реестр — наоборот,
 * реестр спрашивает снимки, чтобы не было кольца между модулями.
 */
@Module({
  imports: [TypeOrmModule.forFeature([DealSync, Proposal]), AuditModule],
  controllers: [AmocrmController, AmocrmWebhookController],
  providers: [AmocrmService],
  exports: [AmocrmService],
})
export class AmocrmModule {}
