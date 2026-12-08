import {
  any,
  array,
  boolean as booleanT,
  coerce,
  defaulted,
  number as numberT,
  object,
  nullable,
  optional,
  string as stringT,
  unknown as unknownT,
  type Infer,
  type Struct,
} from "superstruct";

/**
 * Принудительное приведение входящего JSON к строгим типам.
 *
 * JSON типов не имеет, и внешний источник (amoCRM, фронтенд, очередь) присылает то, чего
 * документация не обещает: единицу строкой, массив вместо объекта, null вместо объекта,
 * половину полей пропущенной. Здесь собраны плоские листочки-схемы: каждый умеет привести
 * ЛЮБОЕ значение к своему типу и никогда не бросает — не смогли, отдали дефолт. Собранная из
 * них схема-объект тоже не проваливается, поэтому код ниже получает гарантированные поля с
 * гарантированными типами, а не undefined посреди выражения.
 */

const isNothing = (value: unknown): boolean => value === null || value === undefined;

/** строка из чего угодно; null, массив и объект дают def (в строке им места нет) */
export const text = (def = ""): Struct<string> =>
  coerce(stringT(), any(), (value: unknown) => {
    if (isNothing(value) || value === "") return def;
    if (typeof value === "string") return value;
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    if (typeof value === "boolean") return value ? "1" : "0";
    return def;
  });

/**
 * Строка или null: пусто, массив и объект означают «данных нет», а не «пустая строка».
 * Реализация одна — по ней живут и схема ниже, и запись в базу (max — длина колонки).
 * Заводить второй такой же обрезатель в сервисе означало бы две копии, расходящиеся молча.
 */
export const textOrNull = (value: unknown, max = 2000): string | null => {
  if (isNothing(value) || Array.isArray(value) || typeof value === "object") return null;
  const trimmed = text("").create(value).trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

/** строка или null: пусто означает «данных нет», а не «пустая строка» */
export const nullableText = (max = 2000): Struct<string | null> =>
  coerce(nullable(stringT()), any(), (value: unknown) => textOrNull(value, max));

const numeric = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value !== "string") return null;
  // amoCRM и Excel присылают "1 234,56" и "1,234.56"
  const cleaned = value.replace(/[\s\u00a0]/g, "").replace(",", ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

/** число: 1, "1", true; мусор даёт def. Тот же счёт один раз — и в схемах, и вне их */
export const numberOr = (value: unknown, def = 0): number => numeric(value) ?? def;
export const number = (def = 0): Struct<number> => coerce(numberT(), any(), (value: unknown) => numberOr(value, def));

/** целое: 12.7 и "12.7" дают 12 */
export const int = (def = 0): Struct<number> =>
  coerce(numberT(), any(), (value: unknown) => {
    const n = numeric(value);
    return n === null ? def : Math.trunc(n);
  });

/** признак: true, 1, "1", "yes", "y" */
export const flag = (def = false): Struct<boolean> =>
  coerce(booleanT(), any(), (value: unknown) => {
    if (isNothing(value)) return def;
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    const s = String(value).trim().toLowerCase();
    if (["1", "true", "yes", "y", "on"].includes(s)) return true;
    if (["0", "false", "no", "n", "off"].includes(s)) return false;
    return def;
  });

/** массив из всего: не массив даёт []; каждый элемент приводится своей схемой */
export const list = <T>(item: Struct<T>): Struct<T[]> =>
  coerce(array(item), any(), (value: unknown) => (Array.isArray(value) ? value : []));

/** строка ограниченной длины — защиты от гигантских подписей в CRM */
export const clip = (max: number, def = ""): Struct<string> =>
  coerce(stringT(), any(), (value: unknown) => text(def).create(value).slice(0, max));

/**
 * Тип, который отдаёт схема-объект: каждое поле берёт тип из своей leaf-схемы. Нужен, чтобы
 * дальше писать `Infer<typeof proposalInput>` и получать нормальный интерфейс, а не `any`.
 */
export type Of<S extends Record<string, Struct<any>>> = { [K in keyof S]: Infer<S[K]> };

/**
 * Схема-объект, принимающая что угодно: не-объект превращается в {}, дальше каждое поле
 * приводит себя само. Лишние поля superstruct отбрасывает, недостающие берут свои дефолты.
 */
export function shape<S extends Record<string, Struct<any>>>(fields: S): Struct<Of<S>> {
  const base = object(fields as never) as unknown as Struct<Of<S>>;
  const keys = Object.keys(fields);
  return coerce(base, any(), (value: unknown) => {
    // не-объект -> {}; неизвестные ключи (включая индексы Buffer и __proto__) отбрасываются ДО
    // валидации, чтобы в схему не попадали поля, про которые она ничего не знает
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const source = value as Record<string, unknown>;
    const picked: Record<string, unknown> = {};
    for (const key of keys) if (key in source) picked[key] = source[key];
    return picked;
  });
}

/** то же, но значение может отсутствовать целиком (null -> def целиком) */
export function shaped<S extends Record<string, Struct<any>>>(fields: S, def: Of<S>): Struct<Of<S>> {
  const s = shape(fields);
  return coerce(s, any(), (value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value) ? (value as object) : def,
  );
}

/**
 * Произвольный JSON (состав КП, позиции): приводим к тому, что точно можно положить в базу.
 * Циклические ссылки, функции, символы, BigInt, глубина и объём сверх меры не роняют запрос и
 * не попадают в БД — вместо них null. Расчёты мы не пересчитываем: цифры едут как пришли.
 */
const plain = (value: unknown, depth: number): unknown => {
  if (depth < 0 || value === null) return null;
  const kind = typeof value;
  if (kind === "boolean" || kind === "string") return value as string | boolean;
  if (kind === "number") return Number.isFinite(value) ? value : null;
  if (kind !== "object") return null; // undefined, функция, символ, BigInt
  if (Array.isArray(value)) return value.slice(0, 500).map((item) => plain(item, depth - 1));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 200)) {
    if (key === "__proto__" || key === "prototype" || key === "constructor") continue;
    out[key] = plain(item, depth - 1);
  }
  return out;
};

const cycleSafe = (value: unknown, depth: number): unknown => {
  try {
    const clipped = plain(value, depth);
    // если дерева не коснёшься и оно не влезает в разумный размер — в базу это не пойдёт
    return JSON.stringify(clipped)?.length > 200000 ? null : clipped;
  } catch {
    return null;
  }
};

export const jsonTree = (depth = 8): Struct<unknown> =>
  coerce(unknownT(), any(), (value: unknown) => cycleSafe(value, depth));

/** число или null: «нет данных» остаётся «нет данных», а не нулём в отчёте */
export const maybeNumber = (): Struct<number | null> =>
  coerce(nullable(numberT()), any(), (value: unknown) => {
    if (isNothing(value) || value === "" || typeof value === "boolean") {
      return typeof value === "boolean" ? (value ? 1 : 0) : null;
    }
    return numeric(value);
  });

/**
 * Необязательное поле обновления: нет значения — остаётся undefined (сервис применяет только
 * переданное); null — значение (например очистка managerId). superstruct-овский optional здесь не
 * подходит: он отдаёт дефолт листовой схемы вместо «поля не было».
 */
export const maybe = <T extends Struct<any>>(item: T): Struct<Infer<T> | undefined> =>
  coerce(any(), any(), (value: unknown) => (value === undefined ? undefined : item.create(value)));

/** одно из разрешённых значений; всё прочее -> def (без исключения) */
export const oneOf = (values: string[], def: string): Struct<string> =>
  coerce(stringT(), any(), (value: unknown) => {
    const s = text("").create(value).trim().toLowerCase();
    return values.includes(s) ? s : def;
  });

/** сырые элементы списка из HAL-конверта amoCRM: {_embedded: {leads: [...]}} либо голый массив */
export function rawList(value: unknown, key: string): unknown[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  const embedded = (value as Record<string, unknown>)["_embedded"];
  if (!embedded || typeof embedded !== "object") return [];
  const inner = (embedded as Record<string, unknown>)[key];
  return Array.isArray(inner) ? inner : [];
}

/** список, завёрнутый в HAL-конверт amoCRM: {_embedded: {leads: [...]}} либо голый массив */
export function hal<T>(key: string, item: Struct<T>): Struct<T[]> {
  return coerce(list(item), any(), (value: unknown) => rawList(value, key));
}

export { defaulted, optional };
