import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { CatalogDoc } from "../entities/catalog-doc.entity";
import { CatalogHistory } from "../entities/catalog-history.entity";
import { CatalogController } from "./catalog.controller";
import { CatalogService } from "./catalog.service";

@Module({
  imports: [TypeOrmModule.forFeature([CatalogDoc, CatalogHistory])],
  controllers: [CatalogController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
