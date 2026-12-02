"use client";

import { BASE_CURRENCY } from "@/lib/types";

/**
 * Campo "Precio medio" que, si el activo cotiza en otra divisa (p. ej. una acción de
 * EE. UU. en USD), deja escribirlo en esa divisa o en euros.
 */
export function AvgPriceField({
  id,
  label = "Precio medio",
  currency,
  value,
  onChange,
  inEur,
  onInEurChange,
  fx,
}: {
  id: string;
  label?: string;
  currency: string;
  value: string;
  onChange: (v: string) => void;
  inEur: boolean;
  onInEurChange: (v: boolean) => void;
  /** EUR por unidad de `currency`; sin él no se ofrece la opción en euros. */
  fx?: number;
}) {
  const foreign = currency !== BASE_CURRENCY;
  const canSwitch = foreign && fx != null && fx > 0;
  const shown = inEur && canSwitch ? BASE_CURRENCY : currency;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}{canSwitch ? "" : ` (${currency})`}
      </label>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          className={`input tabular h-12 text-lg font-semibold ${canSwitch ? "pr-[5.5rem]" : ""}`}
          placeholder="0,00"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {canSwitch && (
          <div
            role="radiogroup"
            aria-label="Divisa del precio medio"
            className="absolute top-1/2 right-1.5 inline-flex -translate-y-1/2 rounded-full bg-surface-2 p-0.5"
          >
            {[currency, BASE_CURRENCY].map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={shown === c}
                onClick={() => onInEurChange(c === BASE_CURRENCY)}
                className={`rounded-full px-2 py-1 text-[11px] font-bold transition ${
                  shown === c ? "bg-accent text-white shadow-sm" : "text-muted hover:text-text"
                }`}
              >
                {c === BASE_CURRENCY ? "€" : c === "USD" ? "$" : c}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Convierte el precio introducido a la divisa del activo y fija el cambio si se dio en euros. */
export function toAssetPrice(avg: number, inEur: boolean, fx?: number): { price: number; fxRate?: number } {
  return inEur && fx ? { price: avg / fx, fxRate: fx } : { price: avg };
}

/** Texto de ayuda con el cambio usado. */
export function fxHint(currency: string, fx: number): string {
  return `Se guarda en ${currency} al cambio de hoy: 1 ${currency} = ${fx.toLocaleString("es-ES", { maximumFractionDigits: 4 })} €. Tu coste en euros queda exactamente como lo escribes.`;
}
