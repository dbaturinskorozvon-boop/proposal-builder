import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { CatalogModule } from "../catalog/catalog.module";
import { AmocrmModule } from "../amocrm/amocrm.module";
import { Proposal } from "../entities/proposal.entity";
import { ProposalItem } from "../entities/proposal-item.entity";
import { User } from "../entities/user.entity";
import { ProposalsController } from "./proposals.controller";
import { ClientConfigController } from "./client-config.controller";
import { ProposalsService } from "./proposals.service";

@Module({
  imports: [TypeOrmModule.forFeature([Proposal, ProposalItem, User]), CatalogModule, AmocrmModule],
  // правила для конструктора объявлены здесь, а не на страницах: у PagesController
  // перехватывающий маршрут, и он подключается последним
  controllers: [ProposalsController, ClientConfigController],
  providers: [ProposalsService],
  exports: [ProposalsService],
})
export class ProposalsModule {}
