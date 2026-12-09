import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatPercent,
  formatDateLong,
  maskPhone,
  normalizeEmail,
  plural,
} from "./format";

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

describe("маски полей", () => {
  it("maskPhone собирает +7 (999) 123-45-67 из набранных цифр", () => {
    expect(maskPhone("")).toBe("");
    expect(maskPhone("9")).toBe("+7 (9");
    expect(maskPhone("912")).toBe("+7 (912");
    expect(maskPhone("9123456789")).toBe("+7 (912) 345-67-89");
    expect(maskPhone("89123456789")).toBe("+7 (912) 345-67-89");
    expect(maskPhone("9123456789012")).toBe("+7 (912) 345-67-89");
  });

  it("normalizeEmail убирает края и регистр", () => {
    expect(normalizeEmail("  Admin@Skorozvon.RU ")).toBe("admin@skorozvon.ru");
  });
});

describe("склонение числительных", () => {
  it("plural подбирает форму по числу", () => {
    expect(plural(1, ["номер", "номера", "номеров"])).toBe("номер");
    expect(plural(3, ["номер", "номера", "номеров"])).toBe("номера");
    expect(plural(5, ["номер", "номера", "номеров"])).toBe("номеров");
    expect(plural(11, ["номер", "номера", "номеров"])).toBe("номеров");
    expect(plural(21, ["номер", "номера", "номеров"])).toBe("номер");
  });
});

describe("длинная дата документа", () => {
  it("formatDateLong пишет «9 декабря 2026 г.» без года в строке", () => {
    expect(formatDateLong("2026-12-09")).toBe("9 декабря 2026");
    expect(formatDateLong("")).toBe("—");
  });
});
