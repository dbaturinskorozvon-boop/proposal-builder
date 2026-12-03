import { Column, Entity, PrimaryColumn } from "typeorm";

/** Справочник data.json целиком: цены правят руками, поэтому версия и sha важны. */
@Entity("documents")
export class CatalogDoc {
  @PrimaryColumn({ type: "text" })
  name: string;

  @Column({ type: "text" })
  body: string;

  /** sha256 содержимого: по нему проверяют, что не затирают чужую правку */
  @Column({ type: "text" })
  sha: string;

  @Column({ name: "updated_at", type: "text" })
  updatedAt: string;

  @Column({ name: "updated_by", type: "text", nullable: true })
  updatedBy: string | null;
}
