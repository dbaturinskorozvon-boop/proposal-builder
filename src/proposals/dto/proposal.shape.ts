import { clip, flag, jsonTree, list, maybeNumber, nullableText, number, oneOf, shape, text } from "../../shape/shape";

/**
 * Тело «выставить КП». Класс-DTO с валидаторами оставался до тех пор, пока проверять было чего:
 * теперь каждое поле приводит себя само, и полный набор полей у контроллера есть всегда — даже
 * когда из браузера прилетел null, массив или половина букв.
 *
 * Расчёт (тариф, допы, скидку) считаем не здесь: app.js присылает готовые суммы, мы их только
 * приводим к числу, чтобы сложение в отчёте не склеило строки.
 */
export const proposalInput = shape({
  id: clip(80, ""),
  status: oneOf(["draft", "issued"], "issued"),
  createdAt: clip(40, ""),
  managerId: nullableText(),
  managerName: nullableText(),
  departmentKey: nullableText(),
  managerDepartments: list(text("")),
  company: text(""),
  proposalType: nullableText(),
  dealUrl: text(""),
  allowDuplicate: flag(false),
  productTotal: number(0),
  extrasTotal: number(0),
  total: number(0),
  addonsCount: maybeNumber(),
  discountAmount: number(0),
  priceVersion: clip(64, ""),
  composition: jsonTree(),
  items: jsonTree(),
  source: nullableText(),
});

/** ответ админке: только номера сделок, любого мусора в массиве не будет */
export const dealIdsInput = shape({
  dealIds: list(clip(40, "")),
});

export type DealIdsInput = { dealIds: string[] };

export type ProposalInput = {
  id: string;
  status: string;
  createdAt: string;
  managerId: string | null;
  managerName: string | null;
  departmentKey: string | null;
  managerDepartments: string[];
  company: string;
  proposalType: string | null;
  dealUrl: string;
  allowDuplicate: boolean;
  productTotal: number;
  extrasTotal: number;
  total: number;
  addonsCount: number | null;
  discountAmount: number;
  priceVersion: string;
  composition: unknown;
  items: unknown;
  source: string | null;
};
