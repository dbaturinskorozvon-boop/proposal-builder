import { IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateUserDto {
  @IsEmail({}, { message: "Нужен email" })
  @MaxLength(200)
  email: string;

  /** обязателен, но проверка в сервисе: допускается написание full_name (см. ниже) */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fullName?: string;

  /** админка и старые скрипты шлют full_name — принимаем оба написания */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  full_name?: string;

  @IsIn(["superadmin", "rop", "manager"], { message: "Роль: superadmin, rop или manager" })
  role: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  departments?: string[];

  @IsOptional()
  managerId?: number | string | null;

  /** без пароля выдадим сгенерированный, его покажут один раз */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fullName?: string;

  @IsOptional()
  @IsIn(["superadmin", "rop", "manager"])
  role?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  departments?: string[];

  @IsOptional()
  managerId?: number | string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ResetPasswordDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;
}
