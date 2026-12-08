import type { Infer } from "superstruct";
import { shape, text } from "../../shape/shape";

/**
 * Тело входа. Схемы приводят что угодно к строгому виду (null вместо объекта — объект с
 * дефолтами), а бизнес-правила («такой учётки нет», «пароль короче 8») остаются в сервисах:
 * ответ об отказе один и человеческий. Типы Infer помечают, что метод получает на входе.
 */
export const loginShape = shape({
  email: text(""),
  password: text(""),
});
export type LoginInput = Infer<typeof loginShape>;

export const changePasswordShape = shape({
  current: text(""),
  next: text(""),
});
export type ChangePasswordInput = Infer<typeof changePasswordShape>;
