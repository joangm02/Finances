import { BASE_CURRENCY } from "./types";

const moneyFmt = new Map<string, Intl.NumberFormat>();

export function money(n: number, currency = BASE_CURRENCY, opts: { sign?: boolean; compact?: boolean } = {}): string {
  const k = `${currency}|${opts.sign}|${opts.compact}`;
  let f = moneyFmt.get(k);
  if (!f) {
    f = new Intl.NumberFormat("es-ES", {
      style: "currency",
      currency,
      signDisplay: opts.sign ? "exceptZero" : "auto",
      notation: opts.compact ? "compact" : "standard",
      maximumFractionDigits: opts.compact ? 1 : 2,
    });
    moneyFmt.set(k, f);
  }
  return f.format(n);
}

/** Precio unitario: más decimales para importes pequeños (cripto pequeñas, peniques…). */
export function price(n: number, currency = BASE_CURRENCY): string {
  const digits = Math.abs(n) >= 1 ? 2 : Math.abs(n) >= 0.01 ? 4 : 8;
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: digits,
  }).format(n);
}

/** `x` en tanto por uno (0.1 = 10 %). */
export function pct(x: number, opts: { sign?: boolean } = { sign: true }): string {
  return new Intl.NumberFormat("es-ES", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: opts.sign ? "exceptZero" : "auto",
  }).format(x);
}

export function qty(n: number): string {
  return new Intl.NumberFormat("es-ES", { maximumFractionDigits: 8 }).format(n);
}

export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

export function time(iso: string | number): string {
  return new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** Clase de color según el signo. */
export function signClass(n: number): string {
  if (n > 0.000001) return "text-gain";
  if (n < -0.000001) return "text-loss";
  return "text-muted";
}
