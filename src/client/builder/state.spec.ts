import { describe, expect, it } from "vitest";
import {
  asNumberRecord,
  asStringList,
  builderState,
  catalog,
  compositionOf,
  emptyCalc,
  parseCatalogView,
  setCatalog,
  totals,
} from "./state";

describe("состояние конструктора", () => {
  it("пустой расчёт стартует с дефолтов концепта: pro, 3 оператора, 3 месяца", () => {
    const calc = emptyCalc();
    expect(calc.tariff).toBe("pro");
    expect(calc.operatorsCount).toBe(3);
    expect(calc.period).toBe("3");
  });

  it("списки и рекорды приводятся к рабочим типам, мусор отбрасывается", () => {
    expect(asStringList(["a", "b", 3, null])).toEqual(["a", "b"]);
    expect(asStringList("a")).toEqual([]);
    expect(asStringList(null)).toEqual([]);
    expect(asNumberRecord({ x: "12", y: "abc", z: 3 })).toEqual({ x: 12, z: 3 });
    expect(asNumberRecord(null)).toEqual({});
  });

  it("состав записи берёт выбранные фичи с количеством из расчёта", () => {
    setCatalog(
      parseCatalogView({
        features: [
          { id: "ats", price: 1000, period: "month" },
          { id: "extra", price: 500, period: "month" },
        ],
      }),
      "sha",
    );
    builderState.calc.selectedFeatures = ["ats"] as never;
    builderState.calc.featureQuantities = { ats: 2 } as never;
    expect(compositionOf()).toEqual([{ category: "addon", id: "ats", name: "ats", quantity: 2, price: 1000 }]);
    catalog.value = null;
  });

  it("итоги без справочника не считаются, с справочником — пересчёт lib/pricing", () => {
    catalog.value = null;
    expect(totals.value).toBe(null);
    setCatalog(
      parseCatalogView({
        tariffs: { operatorLicense: { pro: { daily: 450, "3": 2900, "6": 2600, "12": 2400 } } },
        features: [],
      }),
      "sha",
    );
    builderState.calc.tariff = "pro";
    builderState.calc.operatorsCount = 3;
    builderState.calc.period = "3";
    expect(totals.value?.licenseTotal).toBe(26100);
    expect(totals.value?.total).toBe(26100);
    catalog.value = null;
  });
});
