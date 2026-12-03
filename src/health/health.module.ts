import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Proposal } from "../entities/proposal.entity";
import { CatalogDoc } from "../entities/catalog-doc.entity";
import { HealthController } from "./health.controller";

@Module({
  imports: [TypeOrmModule.forFeature([Proposal, CatalogDoc])],
  controllers: [HealthController],
})
export class HealthModule {}
