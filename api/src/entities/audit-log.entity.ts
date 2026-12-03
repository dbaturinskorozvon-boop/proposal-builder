import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

/** Журнал действий (ТЗ 3.7): кто, что, откуда. Пишется в тех же транзакциях, что и само действие. */
@Entity("audit_log")
export class AuditLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: "user_id", type: "integer", nullable: true })
  userId: number | null;

  @Column({ name: "actor_email", type: "text", nullable: true })
  actorEmail: string | null;

  @Column({ type: "text" })
  action: string;

  @Column({ type: "text", nullable: true })
  payload: string | null;

  @Column({ type: "text", nullable: true })
  ip: string | null;

  @Column({ name: "created_at", type: "text" })
  createdAt: string;
}
