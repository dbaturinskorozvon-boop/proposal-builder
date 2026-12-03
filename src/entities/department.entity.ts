import { Column, Entity, PrimaryColumn } from "typeorm";

/** Направления — они же отделы: id те же, что в админке (admin.js DIRECTIONS). */
@Entity("departments")
export class Department {
  @PrimaryColumn({ type: "text" })
  key: string;

  @Column({ type: "text" })
  name: string;

  @Column({ type: "text", nullable: true })
  label: string | null;

  @Column({ type: "integer", default: 0 })
  sort: number;
}
