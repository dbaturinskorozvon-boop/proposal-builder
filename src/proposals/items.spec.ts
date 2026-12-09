import { describe, expect, it } from "vitest";
import { normalizeItems, compositionNames } from "./items";

describe("normalizeItems — состав КП из тела запроса", () => {
  it("не-массив → null", () => {
    expect(normalizeItems(null)).toBeNull();
    expect(normalizeItems("строка")).toBeNull();
    expect(normalizeItems({ a: 1 })).toBeNull();
    expect(normalizeItems(undefined)).toBeNull();
  });

  it("приводит строки: тримит имя, числа через numberOr, категория по умолчанию product", () => {
    const out = normalizeItems([
      { name: "  А  ", category: "addon", monthly: "100", oneTime: "50", qty: "2", periodMonths: "3", ref: " r " },
      { name: "Б" },
    ]);
    expect(out).toHaveLength(2);
    expect(out![0]).toEqual({
      ref: "r",
      name: "А",
      category: "addon",
      monthly: 100,
      oneTime: 50,
      qty: 2,
      periodMonths: 3,
    });
    expect(out![1]).toEqual({
      ref: null,
      name: "Б",
      category: "product",
      monthly: 0,
      oneTime: 0,
      qty: 1,
      periodMonths: 1,
    });
  });

  it("отбрасывает мусор и строки без имени", () => {
    const out = normalizeItems([null, 42, [], { name: "" }, { name: "   " }, "строка", { name: "ок" }]);
    expect(out).toEqual([
      { ref: null, name: "ок", category: "product", monthly: 0, oneTime: 0, qty: 1, periodMonths: 1 },
    ]);
  });

  it("категория addon только при явном 'addon', иначе product", () => {
    const out = normalizeItems([
      { name: "a", category: "product" },
      { name: "b", category: "мусор" },
    ]);
    expect(out!.map((i) => i.category)).toEqual(["product", "product"]);
  });

  it("qty/periodMonths: 0 и мусор → 1", () => {
    const out = normalizeItems([{ name: "a", qty: 0, periodMonths: "abc" }]);
    expect(out![0].qty).toBe(1);
    expect(out![0].periodMonths).toBe(1);
  });

  it("нет валидных строк → null", () => {
    expect(normalizeItems([null, { name: "" }])).toBeNull();
    expect(normalizeItems([])).toBeNull();
  });

  it("режет список на 200 строк", () => {
    const many = Array.from({ length: 250 }, (_, i) => ({ name: `n${i}` }));
    expect(normalizeItems(many)).toHaveLength(200);
  });
});

describe("compositionNames — имена позиций для реестра и CSV", () => {
  it("строки и объекты → имена, пустые отфильтрованы", () => {
    expect(compositionNames(["а", " б ", { name: "в" }, { name: "" }, null, 5, { name: "  г  " }])).toEqual([
      "а",
      "б",
      "в",
      "г",
    ]);
  });

  it("не-массив → []", () => {
    expect(compositionNames(null)).toEqual([]);
    expect(compositionNames("строка")).toEqual([]);
    expect(compositionNames(undefined)).toEqual([]);
  });
});
