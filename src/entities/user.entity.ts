import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

import { roles, type Role as UserRole } from "../models/roles.model";
export type { UserRole };

@Entity("users")
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  /** храним и ищем строго в нижнем регистре: SQLite сравнивает текст чувствительно к регистру */
  @Column({ type: "text", unique: true })
  email: string;

  @Column({ name: "password_hash", type: "text" })
  passwordHash: string;

  @Column({ name: "full_name", type: "text" })
  fullName: string;

  @Column({ type: "simple-enum", enum: roles })
  role: UserRole;

  /** направления, к которым выпущен доступ; у менеджера — одно его */
  @Column({ type: "text", default: "[]" })
  departments: string;

  @Column({ name: "manager_id", type: "integer", nullable: true })
  managerId: number | null;

  @Column({ name: "is_active", type: "integer", default: 1 })
  isActive: number;

  @Column({ name: "must_change_password", type: "integer", default: 0 })
  mustChangePassword: number;

  @Column({ name: "failed_attempts", type: "integer", default: 0 })
  failedAttempts: number;

  @Column({ name: "locked_until", type: "text", nullable: true })
  lockedUntil: string | null;

  @Column({ name: "last_login_at", type: "text", nullable: true })
  lastLoginAt: string | null;

  @Column({ name: "created_at", type: "text" })
  createdAt: string;

  @Column({ name: "created_by", type: "text", nullable: true })
  createdBy: string | null;

  @Column({ name: "updated_at", type: "text", nullable: true })
  updatedAt: string | null;

  @Column({ name: "updated_by", type: "text", nullable: true })
  updatedBy: string | null;
}
