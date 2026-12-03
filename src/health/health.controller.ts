import { Controller, Get } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Proposal } from "../entities/proposal.entity";
import { CatalogDoc } from "../entities/catalog-doc.entity";

/** для healthcheck контейнера: отвечает только когда база открыта и справочник на месте */
@Controller("api/health")
export class HealthController {
  constructor(
    @InjectRepository(Proposal) private readonly proposals: Repository<Proposal>,
    @InjectRepository(CatalogDoc) private readonly docs: Repository<CatalogDoc>,
  ) {}

  @Get()
  async health() {
    const documents = await this.docs.find();
    return {
      ok: true,
      service: "kp-api",
      proposals: await this.proposals.count(),
      documents: documents.map((doc) => ({ name: doc.name, sha: doc.sha.slice(0, 12), updatedAt: doc.updatedAt })),
    };
  }
}
