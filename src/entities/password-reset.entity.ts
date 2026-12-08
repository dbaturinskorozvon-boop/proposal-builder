import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Одноразовый токен сброса пароля по email (ТЗ 3.2). В базе лежит только sha256 токена: утёкшая
 * база не даёт ни одного валидного токена. Строка живёт до истечения срока или пока токен не
 * использован; повторное использование и просрочка — отказ. Таблица готова заранее: сам отправитель
 * писем появится, когда у стека будет почтовый ящик.
 */
@Entity("password_resets")
@Index(["userId"])
@Index(["expiresAt"])
export class PasswordReset {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: "user_id", type: "integer" })
  userId: number;

  /** sha256 одноразового токена из ссылки в письме */
  @Column({ name: "token_hash", type: "text", unique: true })
  tokenHash: string;

  /** до какого момента токен действителен (ISO UTC); индекс — под зачистку просроченных */
  @Column({ name: "expires_at", type: "text" })
  expiresAt: string;

  /** когда токен погасили (смена пароля прошла) */
  @Column({ name: "used_at", type: "text", nullable: true })
  usedAt: string | null;

  @Column({ name: "created_at", type: "text" })
  createdAt: string;

  /** адрес, с которым запросили сброс — для журнала и разбора инцидентов */
  @Column({ name: "created_ip", type: "text", nullable: true })
  createdIp: string | null;
}
