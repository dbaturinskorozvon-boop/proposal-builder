import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";

export class LoginDto {
  @IsEmail({}, { message: "Нужен email" })
  @MaxLength(200)
  email: string;

  @IsString({ message: "Нужен пароль" })
  @MaxLength(200)
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @MaxLength(200)
  current: string;

  @IsString()
  @MinLength(8, { message: "Новый пароль короче 8 символов" })
  @MaxLength(200)
  next: string;
}
