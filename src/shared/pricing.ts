/**
 * Серверный пересчёт сумм КП по прайсу (ТЗ 3.4): зеркало calculate() из public/app.js.
 *
 * Изоморфный модуль: бэкенд импортирует его, Vue-конструктор будет импортировать тот же файл;
 * legacy public/app.js держит зеркало calculate() до фазы 4 (переписывание конструктора).
 * Держать две стороны в ладу помогает приёмочный тест: он гоняет одинаковый расчёт через обе
 * стороны и сверяет итоги.
 * Константы прайса (акции КОР-2, тарифы телефонии, роботы) продублированы из app.js сознательно:
 * справочник data.json хранит только тарифы лицензий, минуты и допы, а акции и роботы — код.
 *
 * Типы — из схем Superstruct (Infer), а не из ручных интерфейсов: снимок формы хранит «что бы
 * форма ни прислала» (приведение делает asInt/asFlag/asList), справочник — ровно те пути, которых
 * касается расчёт; неизвестные ключи схема отбрасывает, отсутствующие — undefined.
 *
 * Расчёт разбит на модули по блокам (pricing/): этот файл — точка перевыпуска импортов,
 * потребители продолжают импортировать из @shared/pricing как раньше.
 */
export * from "./pricing/calc-input";
export * from "./pricing/catalog-view";
export { kor2CalcDetails } from "./pricing/kor2";
export type { Kor2CalcRow, Kor2CalcDetails } from "./pricing/kor2";
export * from "./pricing/robots";
export * from "./pricing/ai-trainer";
export * from "./pricing/scoring";
export * from "./pricing/service";
export * from "./pricing/totals";
