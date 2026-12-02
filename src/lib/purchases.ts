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

/** Tramo de un plan mensual: desde `from` se invierte `amount` € cada mes (0 = pausa). */
export interface PlanPeriod {
  from: string;
  amount: number;
}

/** Plan de inversión mensual de un activo (aportaciones en la divisa base, EUR). */
export interface MonthlyPlan {
  periods: PlanPeriod[];
  /** Último día del plan; sin él, el plan sigue activo hasta hoy (y se amplía solo cada mes). */
  end?: string;
  /** Última aportación calculada con su cotización real (para ampliar el plan cuando toque). */
  syncedUntil?: string;
}

/** Última fecha prevista ya calculada con cotización real. */
export function lastSynced(buys: PlannedBuy[]): string | undefined {
  return buys.filter((b) => !b.estimated).at(-1)?.scheduled;
}

/** ¿Hay aportaciones nuevas (o estimadas) que recalcular? */
export function planNeedsSync(plan: MonthlyPlan, today: string): boolean {
  const last = planSchedule(plan, today).at(-1)?.date;
  return last != null && (!plan.syncedUntil || last > plan.syncedUntil);
}

/** Una aportación del plan, con la fecha y el precio de ejecución. */
export interface PlannedBuy {
  /** Fecha prevista (el día del mes del plan). */
  scheduled: string;
  /** Primer día con cotización en o después de la fecha prevista. */
  date: string;
  /** Importe en EUR. */
  amount: number;
  /** Precio en la divisa del activo. */
  price: number;
  /** EUR por unidad de la divisa del activo ese día (1 si cotiza en EUR). */
  fx: number;
  quantity: number;
  /** Aún no hay cotización de ese día: se ha usado la última conocida. */
  estimated?: boolean;
}

/** Fechas previstas de un plan, ordenadas, con el importe de cada una. */
export function planSchedule(plan: MonthlyPlan, today: string): { date: string; amount: number }[] {
  const periods = [...plan.periods].filter((p) => p.from).sort((a, b) => a.from.localeCompare(b.from));
  const end = plan.end && plan.end < today ? plan.end : today;
  const out: { date: string; amount: number }[] = [];
  periods.forEach((p, i) => {
    const next = periods[i + 1]?.from;
    for (const d of monthlyDates(p.from, end)) {
      if (next && d >= next) break;
      if (p.amount > 0) out.push({ date: d, amount: p.amount });
    }
  });
  return out;
}

/** Índice del primer punto con fecha >= `date` (o `points.length`). */
function firstOnOrAfter(points: { date: string }[], date: string): number {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid]!.date < date) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Convierte un plan en compras: cada aportación se ejecuta al cierre del primer día con
 * cotización en o después de la fecha prevista (fines de semana y festivos → siguiente día
 * hábil). Si aún no hay cotización de ese día (p. ej. hoy), se usa la última conocida.
 * Las fechas anteriores al primer dato del histórico se devuelven en `missing`.
 */
export function planPurchases(
  plan: MonthlyPlan,
  points: { date: string; close: number }[],
  fxAt: (date: string) => number,
  today: string,
): { buys: PlannedBuy[]; missing: string[] } {
  const buys: PlannedBuy[] = [];
  const missing: string[] = [];
  if (!points.length) return { buys, missing: planSchedule(plan, today).map((s) => s.date) };
  for (const s of planSchedule(plan, today)) {
    if (s.date < points[0]!.date) {
      missing.push(s.date);
      continue;
    }
    const i = firstOnOrAfter(points, s.date);
    const p = points[Math.min(i, points.length - 1)]!;
    const date = i < points.length ? p.date : s.date;
    const fx = fxAt(date);
    const quantity = Math.round((s.amount / (p.close * fx)) * 1e8) / 1e8;
    buys.push({ scheduled: s.date, date, amount: s.amount, price: p.close, fx, quantity, ...(i < points.length ? {} : { estimated: true }) });
  }
  return { buys, missing };
}

/** Totales de un plan: invertido (EUR), acciones y precio medio (EUR). */
export function planTotals(buys: PlannedBuy[]): { invested: number; quantity: number; avgEur: number } {
  const invested = buys.reduce((s, b) => s + b.amount, 0);
  const quantity = buys.reduce((s, b) => s + b.quantity, 0);
  return { invested, quantity, avgEur: quantity > 0 ? invested / quantity : 0 };
}
