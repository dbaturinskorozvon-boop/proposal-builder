import { IsIn, IsOptional } from "class-validator";

/**
 * Поля приходят из конструктора (app.js) и из формы админки. Проверяем только то, что ломает
 * отчёт: статус, числа и длины. Состав и суммы не пересчитываем — расчёт живёт в app.js,
 * сюда он приезжает готовым и пишется как есть.
 */
export class CreateProposalDto {
  @IsOptional() id?: string;

  @IsOptional() @IsIn(["draft", "issued"], { message: "status: draft или issued" }) status?: string;

  @IsOptional() createdAt?: string;
  @IsOptional() managerId?: string | number;
  @IsOptional() managerName?: string;
  @IsOptional() departmentKey?: string;
  @IsOptional() managerDepartments?: string[];
  @IsOptional() company?: string;
  @IsOptional() proposalType?: string;
  @IsOptional() dealUrl?: string;

  /** только для администратора: выставить КП по сделке, где уже есть чужая запись (ТЗ 3.3) */
  @IsOptional() allowDuplicate?: boolean;

  @IsOptional() productTotal?: number | string;
  @IsOptional() extrasTotal?: number | string;
  @IsOptional() total?: number | string;
  @IsOptional() addonsCount?: number | string;
  @IsOptional() discountAmount?: number | string;

  @IsOptional() priceVersion?: string;
  @IsOptional() composition?: unknown;
  @IsOptional() items?: unknown;
  @IsOptional() source?: string;
}
