import type { Infer } from "superstruct";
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
  /** снимок расчёта конструктора: сервер пересчитывает итоги по актуальному прайсу (ТЗ 3.4) */
  calc: jsonTree(),
  source: nullableText(),
});

/** ответ админке: только номера сделок, любого мусора в массиве не будет */
export const dealIdsInput = shape({
  dealIds: list(clip(40, "")),
});

/**
 * Типы выводятся из самих схем: `Infer<typeof proposalInput>` — ровно тот набор полей и ровно те
 * типы, что гарантирует приведение. Описывать интерфейс отдельно незачем, как и держать его в ладу
 * со схемой: поменял схему — тип поменялся сам.
 */
export type ProposalInput = Infer<typeof proposalInput>;
export type DealIdsInput = Infer<typeof dealIdsInput>;

/**
 * То же для выхода: строка реестра отдаётся наружу через схему, поэтому контракт фронта описан
 * один раз и здесь, и в подсказках редактора. Числа и даты, которые база хранит строками,
 * приводятся к своему виду, а не уезжают «как лежали».
 */
export const dealSnapshot = shape({
  stage: nullableText(),
  pipeline: nullableText(),
  outcome: text("unknown"),
  price: number(0),
  responsible: nullableText(),
  sector: nullableText(),
  segment: nullableText(),
  source: nullableText(),
  tags: nullableText(),
  syncedAt: text(""),
  error: nullableText(),
  diff: maybeNumber(),
});

export type DealSnapshot = Infer<typeof dealSnapshot>;

/**
 * Вывод типа должен быть строгим: `Exact` сравнивает типы жёстко, и если лист-схема начнёт
 * отдавать `any` или `unknown`, эти строки перестанут компилироваться. Значит расхождение схемы
 * и типа видно на сборке, а не в реестре у менеджера.
 */
type Exact<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const contractTotal: Exact<ProposalInput["total"], number> = true;
const contractAddons: Exact<ProposalInput["addonsCount"], number | null> = true;
const contractDuplicate: Exact<ProposalInput["allowDuplicate"], boolean> = true;
const contractCompany: Exact<ProposalInput["company"], string> = true;
const contractComposition: Exact<ProposalInput["composition"], unknown> = true;
const contractDealIds: Exact<DealIdsInput["dealIds"], string[]> = true;
const contractSnapshotPrice: Exact<DealSnapshot["price"], number> = true;
const contractSnapshotDiff: Exact<DealSnapshot["diff"], number | null> = true;
export const shapeContract = [
  contractTotal,
  contractAddons,
  contractDuplicate,
  contractCompany,
  contractComposition,
  contractDealIds,
  contractSnapshotPrice,
  contractSnapshotDiff,
];
