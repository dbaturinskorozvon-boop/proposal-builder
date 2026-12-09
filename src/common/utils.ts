import { createHash, randomBytes } from "crypto";

/** Тюмень: +5 к UTC. Отчётные периоды считают по местному дню, а не по UTC. */
const TYUMEN_OFFSET_MS = 5 * 60 * 60 * 1000;

export const nowIso = (date = new Date()): string => date.toISOString();

export const dayLocal = (date = new Date()): string =>
  new Date(date.getTime() + TYUMEN_OFFSET_MS).toISOString().slice(0, 10);

export const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

/** пароль без неоднозначных символов (0/O, 1/l/I), чтобы можно было продиктовать по телефону */
export function readablePassword(length = 12): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(length * 2);
  let out = "";
  for (const byte of bytes) {
    if (out.length < length) out += alphabet[byte % alphabet.length];
  }
  return out;
}

/** Компания для ключа группы версий: регистр, пробелы и кавычки значения не имеют. */
export function normalizeCompany(company: string | null | undefined): string {
  return String(company || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[«»"]/g, "");
}

export function dealKeyOf(row: { dealId?: number | null; company?: string | null }): string | null {
  if (row.dealId) return "deal:" + row.dealId;
  const company = normalizeCompany(row.company);
  return company ? "co:" + company : null;
}

export const parseJsonArray = (text: string | null | undefined): string[] => {
  try {
    const value = JSON.parse(String(text || "[]"));
    return Array.isArray(value) ? value.map(String) : [];
  } catch {
    return [];
  }
};

/** Имена из JSON-снимка вида [{id, fullName}]: «РОП КОР-2» и т.п.; мусор — пустой список. */
export const snapshotNames = (text: string | null | undefined): string[] => {
  try {
    const value: unknown = JSON.parse(String(text || "null"));
    if (!Array.isArray(value)) return [];
    return value
      .map((entry) =>
        entry && typeof entry === "object" ? String((entry as { fullName?: unknown }).fullName ?? "").trim() : "",
      )
      .filter(Boolean);
  } catch {
    return [];
  }
};
