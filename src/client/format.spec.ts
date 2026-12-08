import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatMoney, formatNumber, formatPercent } from "./format";

// Intl в ru-RU ставит неразрывные пробелы в разрядах — сравниваем после нормализации
const norm = (value: string): string => value.replace(/[\u00A0\u202F]/g, " ");

describe("формат чисел и дат", () => {
  it("суммы — рубли с разделителями и округлением до рубля", () => {
    expect(norm(formatMoney(26100))).toBe("26 100 ₽");
    expect(norm(formatMoney(1234.56))).toBe("1 235 ₽");
    expect(norm(formatNumber(8500))).toBe("8 500");
  });

  it("проценты держат один знак после запятой", () => {
    expect(norm(formatPercent(12.34))).toBe("12,3%");
  });

  it("даты — короткий локальный формат, мусор возвращается как есть", () => {
    expect(formatDate("2026-12-08")).toMatch(/08\.12\.2026|8\.12\.2026/);
    expect(formatDate("не дата")).toBe("не дата");
    expect(formatDateTime("2026-12-08T16:29:00")).toMatch(/16:29/);
    expect(formatDateTime("")).toBe("");
  });
});
