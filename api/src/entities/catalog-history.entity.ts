import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

/** Предыдущие версии справочника (держим последние 20): справочник легко потерять одним неудачным сохранением. */
@Entity("documents_history")
export class CatalogHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: "text" })
  name: string;

  @Column({ type: "text" })
  body: string;

  @Column({ type: "text" })
  sha: string;

  /** когда эта версия была действующей */
  @Column({ name: "updated_at", type: "text" })
  updatedAt: string;

  @Column({ name: "updated_by", type: "text", nullable: true })
  updatedBy: string | null;

  /** когда и кем вытеснена текущей записью */
  @Column({ name: "replaced_at", type: "text" })
  replacedAt: string;

  @Column({ name: "replaced_by", type: "text", nullable: true })
  replacedBy: string | null;
}
