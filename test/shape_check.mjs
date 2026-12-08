// Гарантии приведения: ANY мусор на входе -> строгие типы на выходе, без исключений.
// Это проверка библиотечного слоя, поэтому живого сервера не требует: node test/shape_check.mjs
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const shapeLib = require("../dist/shared/shape.js");
const amo = require("../dist/shared/contracts/amocrm.shape.js");

let passed = 0;
const fails = [];
const ok = (name, condition, detail = "") => {
  if (condition) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    fails.push(`${name} ${detail}`);
    console.log(`  FAIL ${name} ${detail}`);
  }
};
/** ничего из этого не должно бросить — в этом весь смысл */
const never = (name, run) => {
  try {
    return run();
  } catch (error) {
    fails.push(`${name}: бросило ${error?.message}`);
    console.log(`  FAIL ${name}: бросило ${String(error?.message).slice(0, 120)}`);
    return undefined;
  }
};

const GARBAGE = [
  null,
  undefined,
  "",
  "не число",
  "1e400",
  Number.NaN,
  [],
  [[]],
  Buffer.from("двоичные данные"),
  Symbol.iterator === undefined ? "symbol-check" : Symbol("s"),
  () => 1,
  10n,
  { __proto__: { polluted: true } },
];
const circular = { a: 1 };
circular.self = circular;
GARBAGE.push(circular);

const number = shapeLib.number(7);
ok('"1" -> 1', number.create("1") === 1);
ok('"1 234,56" -> 1234.56', number.create("1 234,56") === 1234.56);
ok("true -> 1", number.create(true) === 1);
ok("null -> дефолт 7", number.create(null) === 7);
for (const junk of GARBAGE) {
  const value = never(`number(${typeof junk})`, () => number.create(junk));
  if (value !== undefined && typeof value !== "number") fails.push("number вернул не число");
}
ok("мусор даёт число, а не undefined", typeof number.create(GARBAGE[8]) === "number");

const int = shapeLib.int(0);
ok('"12.9" -> 12', int.create("12.9") === 12);
ok("12.7 -> 12", int.create(12.7) === 12);

const text = shapeLib.text("дефолт");
ok("1 -> '1'", text.create(1) === "1");
ok("null -> дефолт", text.create(null) === "дефолт");
ok("массив -> дефолт", text.create(["a"]) === "дефолт");
ok("объект -> дефолт", text.create({ a: 1 }) === "дефолт");

const clip = shapeLib.clip(3, "");
ok("clip режет длину", clip.create("длинная подпись") === "дли");

const flag = shapeLib.flag(false);
ok('"yes" -> true', flag.create("yes") === true);
ok('"0" -> false', flag.create("0") === false);
ok('"может быть" -> дефолт', flag.create("может быть") === false);

const list = shapeLib.list(shapeLib.number(0));
ok("не массив -> []", JSON.stringify(list.create("нет")) === "[]");
ok("каждый элемент приводится", JSON.stringify(list.create(["5", {}, null])) === "[5,0,0]");

const lead = amo.amoLead;
const emptyLead = never("amoLead из {}", () => lead.create({}));
ok(
  "пустой объект -> сделка с нулями и пустыми строками",
  emptyLead &&
    emptyLead.id === 0 &&
    emptyLead.name === "" &&
    emptyLead.price === 0 &&
    Array.isArray(emptyLead.custom_fields_values),
  JSON.stringify(emptyLead),
);
const realLead = lead.create({
  id: "7406108",
  price: "40000,00",
  price_with_minor_units: null,
  custom_fields_values: null,
  name: 123,
});
ok(
  "строковые числа сделки приводятся",
  realLead.id === 7406108 && realLead.price === 40000 && realLead.name === "123",
  JSON.stringify(realLead),
);
ok(
  "сумма: мелкая единица приоритетнее",
  amo.leadPrice(lead.create({ price: 10, price_with_minor_units: "20.5" })) === 20.5,
);

for (const junk of [...GARBAGE, "строка вместо ответа"]) {
  const leads = never("amoLeads из мусора", () => amo.amoLeads(junk));
  if (leads && !Array.isArray(leads)) fails.push("amoLeads вернул не массив");
}
const envelope = amo.amoLeads({ _embedded: { leads: [{ id: 1, _embedded: { tags: [{ name: "КП" }] } }, null] } });
ok(
  "конверт HAL разбирается, теги берутся",
  envelope.length === 2 && envelope[0].tags[0].name === "КП" && envelope[1].id === 0,
  JSON.stringify(envelope),
);
ok("голый массив тоже принимается", amo.amoLeads([{ id: 2 }])[0].id === 2);

const statuses = amo.amoStatuses({ _embedded: { statuses: [{ id: "142", name: "Оплачено" }, "нет", null] } });
ok(
  "этапы: id строкой -> число, мусор -> нули",
  statuses[0].id === 142 && statuses[1].id === 0 && statuses.length === 3,
  JSON.stringify(statuses),
);
ok("этапы из пустоты -> []", amo.amoStatuses(null).length === 0);

const fields = amo.amoFields({
  _embedded: {
    custom_fields: [{ id: "551377", name: "Сфера", type: "multiselect", enums: [{ id: "1", value: "Стройка" }] }],
  },
});
ok("перечисление поля приводится", fields[0].enums[0].id === 1 && fields[0].enums[0].value === "Стройка");
ok("у поля без enums массив", amo.amoFields({ _embedded: { custom_fields: [{ id: 1 }] } })[0].enums.length === 0);

const withValues = lead.create({
  id: 1,
  custom_fields_values: [
    { field_id: "551377", field_name: "Сфера", values: [{ value: "АКЦ" }, { value: null }, "мусор"] },
    null,
  ],
});
ok(
  "значения поля: пропуск и мусор не ломают",
  JSON.stringify(amo.fieldValuesById(withValues, 551377)) === '["АКЦ"]',
  JSON.stringify(withValues.custom_fields_values),
);
ok("поля такой сделки нет -> []", amo.fieldValuesById(emptyLead, 1).length === 0);

const polluted = lead.create({ id: 1, __proto__: { polluted: true } });
ok("прототип не пачкается", {}.polluted === undefined && polluted.id === 1);

console.log(`\nпройдено: ${passed}, провалено: ${fails.length}`);
for (const line of fails) console.log("  -", line);
process.exit(fails.length ? 1 : 0);
