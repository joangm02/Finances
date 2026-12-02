import { parseISODate, toISODate } from "./dates";

/**
 * Fechas de compra de una posición dada por cantidad + precio medio:
 * - "one": una sola fecha.
 * - "many": varias fechas (p. ej. una aportación cada mes).
 * - "none": sin fecha.
 */
export type DateMode = "one" | "many" | "none";

export interface PurchaseDates {
  mode: DateMode;
  date: string;
  dates: string[];
}

/** Fechas de compra, ordenadas y sin repetir. Vacío si no hay fecha. */
export function datesOf(v: PurchaseDates): string[] {
  if (v.mode === "none") return [];
  if (v.mode === "one") return [v.date];
  return [...new Set(v.dates.filter(Boolean))].sort();
}

/**
 * Una fecha al mes desde `start` hasta `end` (incluidas), el mismo día del mes.
 * Si el mes es más corto (p. ej. día 31 en febrero), se usa su último día.
 */
export function monthlyDates(start: string, end: string): string[] {
  const s = parseISODate(start);
  const day = s.getUTCDate();
  const out: string[] = [];
  for (let i = 0; ; i++) {
    const y = s.getUTCFullYear();
    const m = s.getUTCMonth() + i;
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const d = toISODate(new Date(Date.UTC(y, m, Math.min(day, last))));
    if (d > end) break;
    out.push(d);
    if (out.length > 600) break; // 50 años: salvaguarda
  }
  return out;
}

/**
 * Reparte `quantity` en `n` partes iguales; la última absorbe el redondeo para que
 * la suma sea exactamente `quantity`.
 */
export function splitQuantity(quantity: number, n: number): number[] {
  if (n <= 1) return [quantity];
  const part = Math.floor((quantity / n) * 1e8) / 1e8;
  const parts = Array.from({ length: n - 1 }, () => part);
  parts.push(Math.round((quantity - part * (n - 1)) * 1e8) / 1e8);
  return parts;
}
