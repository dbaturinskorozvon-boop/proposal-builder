import { Column, Entity, PrimaryColumn } from "typeorm";

/** Сессии держим в базе: рестарт api не должен выкидывать всех из админки. */
@Entity("sessions")
export class Session {
  @PrimaryColumn({ name: "token_hash", type: "text" })
  tokenHash: string;

  @Column({ name: "user_id", type: "integer" })
  userId: number;

  @Column({ name: "created_at", type: "text" })
  createdAt: string;

  @Column({ name: "expires_at", type: "text" })
  expiresAt: string;

  @Column({ type: "text", nullable: true })
  ip: string | null;

  @Column({ name: "user_agent", type: "text", nullable: true })
  userAgent: string | null;
}
