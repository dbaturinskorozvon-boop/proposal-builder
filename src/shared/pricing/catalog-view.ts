/**
 * Снимок справочника data.json, который читает расчёт: типизированы пути, которых касается
 * расчёт (лицензии, минуты, входящие номера и АТС, телефония), плюс текстовые name/description.
 * Битый справочник не роняет пересчёт: неизвестные ключи схема отбрасывает, отсутствующие — undefined.
 */
import {
  any as anyT,
  coerce,
  nullable,
  number as numberT,
  record as recordT,
  string as stringT,
  type Infer,
  type Struct,
} from "superstruct";
import { list, maybe, number, numberOr, shape, text } from "../shape";
/** полоса тарифа минут: цена за минуту в полосе [min, max] */
const tierShape = shape({ min: number(0), max: number(0), pricePerMin: number(0) });

/** цена фичи: может отсутствовать или быть null — расчёт различает «нет цены» и «ноль» */
const priceOrNull = (): Struct<number | null> =>
  coerce(nullable(numberT()), anyT(), (value: unknown) =>
    value === undefined || value === null ? null : numberOr(value),
  );

/**
 * Снимок справочника data.json, который читает расчёт: типизированы пути, которых касается
 * расчёт (лицензии, минуты, входящие номера и АТС, телефония), плюс текстовые name/description —
 * они нужны лишь подписям в конструкторе и на расчёт не влияют. Битый справочник не роняет пересчёт.
 */
export const catalogViewShape = shape({
  tariffs: maybe(
    shape({
      minutes: maybe(shape({ tiers: list(tierShape) })),
      operatorLicense: maybe(recordT(stringT(), recordT(stringT(), number(0)))),
      incomingNumber: maybe(shape({ setup: number(0), monthly: number(0) })),
      incomingAtcFixed: maybe(recordT(stringT(), number(0))),
      atc: maybe(recordT(stringT(), shape({ price: number(0) }))),
    }),
  ),
  features: maybe(
    list(
      shape({ id: text(""), name: text(""), price: priceOrNull(), period: text(""), defaultMonths: maybe(number(0)) }),
    ),
  ),
  discoveryProducts: maybe(
    list(
      shape({
        id: text(""),
        name: text(""),
        description: text(""),
        period: text(""),
        pricingOptions: maybe(list(shape({ id: text(""), name: text(""), price: number(0) }))),
      }),
    ),
  ),
});
export type CatalogView = Infer<typeof catalogViewShape>;
