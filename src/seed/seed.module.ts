import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { CatalogDoc } from "../entities/catalog-doc.entity";
import { Department } from "../entities/department.entity";
import { Proposal } from "../entities/proposal.entity";
import { User } from "../entities/user.entity";
import { AuthModule } from "../auth/auth.module";
import { SeedService } from "./seed.service";

@Module({
  imports: [TypeOrmModule.forFeature([CatalogDoc, Department, User, Proposal]), AuthModule],
  providers: [SeedService],
})
export class SeedModule {}
