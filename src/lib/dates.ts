const DAY_MS = 86_400_000;

/** Fecha de hoy en formato YYYY-MM-DD (hora local). */
export function today(): string {
  const d = new Date();
  return toISODate(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
}

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseISODate(s: string): Date {
  return new Date(`${s}T00:00:00Z`);
}

export function addDays(date: string, days: number): string {
  return toISODate(new Date(parseISODate(date).getTime() + days * DAY_MS));
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / DAY_MS);
}

/** Todas las fechas entre `from` y `to`, ambas incluidas. */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export type RangeKey = "1M" | "3M" | "6M" | "YTD" | "1A" | "MAX";

export const RANGES: { key: RangeKey; label: string }[] = [
  { key: "1M", label: "1M" },
  { key: "3M", label: "3M" },
  { key: "6M", label: "6M" },
  { key: "YTD", label: "Año" },
  { key: "1A", label: "1A" },
  { key: "MAX", label: "Todo" },
];

/** Fecha de inicio de un rango; nunca antes de `earliest` (primer movimiento). */
export function rangeStart(range: RangeKey, end: string, earliest: string): string {
  const e = parseISODate(end);
  let start: string;
  switch (range) {
    case "1M":
      start = toISODate(new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - 1, e.getUTCDate())));
      break;
    case "3M":
      start = toISODate(new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - 3, e.getUTCDate())));
      break;
    case "6M":
      start = toISODate(new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - 6, e.getUTCDate())));
      break;
    case "YTD":
      start = `${e.getUTCFullYear()}-01-01`;
      break;
    case "1A":
      start = toISODate(new Date(Date.UTC(e.getUTCFullYear() - 1, e.getUTCMonth(), e.getUTCDate())));
      break;
    case "MAX":
      start = earliest;
      break;
  }
  return start < earliest ? earliest : start;
}
