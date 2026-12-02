import type { PricePoint } from "./types";

/**
 * Devuelve una función que da el último valor conocido en o antes de una fecha
 * (forward-fill: fines de semana y festivos usan el cierre anterior).
 * `points` debe estar ordenado por fecha ascendente.
 */
export function makeLookup(points: PricePoint[]): (date: string) => number | undefined {
  return (date) => {
    let lo = 0;
    let hi = points.length - 1;
    let found: number | undefined;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const p = points[mid]!;
      if (p.date <= date) {
        found = p.close;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return found;
  };
}
