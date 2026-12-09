/**
 * Скоринг базы контактов: стоимость попытки, отсечка номеров, экономия и ROI — формулы оригинала.
 */
import type { CalcInput } from "./calc-input";
import { asInt, num } from "./parse";
/* --- Скоринг базы контактов: формулы оригинала. --- */

export interface ScoringRow {
  name: string;
  value: string;
}

export interface ScoringDetails {
  rows: ScoringRow[];
  note: string;
  netSavings: number;
}

export function scoringDetails(calc: CalcInput): ScoringDetails | null {
  const base = asInt(calc.scoringBaseSize);
  if (base <= 0) return null;
  const attempts = num(calc.scoringAttempts);
  const regulatoryPerAttempt = num(calc.scoringMavPrice) + num(calc.scoringMarkingPrice);
  const attemptMinutes = num(calc.scoringAttemptDuration) / 60;
  const telephonyPerAttempt = num(calc.scoringTelephonyRate) * attemptMinutes;
  const attemptCost = regulatoryPerAttempt + telephonyPerAttempt;
  const numberCost = attempts * attemptCost;
  const cutPercent = num(calc.scoringCutPercent);
  const cutNumbers = Math.round((base * cutPercent) / 100);
  const savings = cutNumbers * numberCost;
  const numberPrice = num(calc.scoringNumberPrice);
  const scoringCost = base * numberPrice;
  const netSavings = savings - scoringCost;
  const roi = scoringCost > 0 ? netSavings / scoringCost : 0;
  const round2 = (value: number): string => (Math.round(value * 100) / 100).toFixed(2);
  return {
    rows: [
      {
        name: `Стоимость 1 попытки (МАВ + маркировка ${round2(regulatoryPerAttempt)} ₽ + телефония ${round2(telephonyPerAttempt)} ₽)`,
        value: `${round2(attemptCost)} ₽`,
      },
      { name: `Обработка 1 номера без скоринга (${attempts} попытки)`, value: `${round2(numberCost)} ₽` },
      { name: `Отсечено номеров (${cutPercent}% от ${base})`, value: String(cutNumbers) },
      { name: "Экономия на недозвонах", value: String(Math.round(savings)) },
      { name: `Затраты на скоринг базы (${base} × ${numberPrice} ₽)`, value: String(Math.round(scoringCost)) },
    ],
    note: `ROI скоринга: ${round2(roi)} — рублей чистой экономии на 1 ₽ затрат`,
    netSavings,
  };
}
