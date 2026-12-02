"use client";

import { useState } from "react";
import { shortDate } from "@/lib/format";
import { today } from "@/lib/dates";
import { datesOf, monthlyDates, type DateMode, type PurchaseDates } from "@/lib/purchases";
import { isoDate } from "@/lib/schemas";
import { IconClose } from "./icons";
import { Segmented } from "./ui";

/** Fecha YYYY-MM-DD válida y no futura. */
export const isValidDate = (d: string) => isoDate.safeParse(d).success && d <= today();

export const purchaseDates = (over: Partial<PurchaseDates> = {}): PurchaseDates => ({
  mode: "one",
  date: today(),
  dates: [],
  ...over,
});

/** Mensaje de error si las fechas no son válidas; `null` si lo son. */
export function datesError(v: PurchaseDates): string | null {
  const ds = datesOf(v);
  if (v.mode === "many" && ds.length === 0) return "Añade al menos una fecha de compra";
  if (ds.some((d) => !isValidDate(d))) return "Revisa las fechas: no pueden estar vacías ni ser futuras";
  return null;
}

const MODES: { value: DateMode; label: string }[] = [
  { value: "one", label: "Una fecha" },
  { value: "many", label: "Varias" },
  { value: "none", label: "No la sé" },
];

/**
 * Fechas de compra de una posición (cantidad + precio medio). Con «Varias», la cantidad
 * se reparte a partes iguales entre las fechas, todas al precio medio. Sin fecha, la
 * posición se dibuja en la evolución como si se tuviera desde el inicio del rango.
 */
export function DateField({
  id,
  value,
  onChange,
  quantity,
  label = "Fecha de compra",
  allowMany = true,
}: {
  id: string;
  value: PurchaseDates;
  onChange: (v: PurchaseDates) => void;
  /** Cantidad total, para mostrar cuánto toca en cada fecha. */
  quantity?: number;
  label?: string;
  allowMany?: boolean;
}) {
  const set = (patch: Partial<PurchaseDates>) => onChange({ ...value, ...patch });
  const [from, setFrom] = useState(() => value.dates[0] ?? value.date);
  const ds = datesOf(value);
  const each = quantity && quantity > 0 && ds.length > 1 ? quantity / ds.length : undefined;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label mb-0" id={`${id}-label`}>
          {label}
        </span>
        <Segmented
          label={label}
          value={value.mode}
          onChange={(mode) =>
            set(mode === "many" && value.dates.length === 0 ? { mode, dates: [value.date] } : { mode })
          }
          options={allowMany ? MODES : MODES.filter((m) => m.value !== "many")}
        />
      </div>

      {value.mode === "one" && (
        <input
          id={id}
          aria-labelledby={`${id}-label`}
          type="date"
          className="input"
          max={today()}
          value={value.date}
          onChange={(e) => set({ date: e.target.value })}
        />
      )}

      {value.mode === "many" && (
        <div className="space-y-3 rounded-2xl border border-border p-3">
          <div>
            <p className="mb-1.5 text-xs text-muted">¿Inviertes cada mes? Pon la primera compra y se rellenan todas:</p>
            <div className="flex gap-2">
              <input
                id={`${id}-from`}
                aria-label="Primera compra"
                type="date"
                className="input min-w-0 flex-1"
                max={today()}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
              <button
                type="button"
                className="btn-ghost shrink-0"
                disabled={!isValidDate(from)}
                onClick={() => set({ dates: monthlyDates(from, today()) })}
              >
                Cada mes
              </button>
            </div>
          </div>

          <ul className="grid grid-cols-2 gap-2">
            {value.dates.map((d, i) => (
              <li key={i} className="relative">
                <input
                  aria-label={`Compra ${i + 1}`}
                  type="date"
                  className="input pr-8 text-sm"
                  max={today()}
                  value={d}
                  onChange={(e) => set({ dates: value.dates.map((x, j) => (j === i ? e.target.value : x)) })}
                />
                <button
                  type="button"
                  aria-label={`Quitar ${d ? shortDate(d) : "fecha"}`}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-muted hover:text-loss"
                  onClick={() => set({ dates: value.dates.filter((_, j) => j !== i) })}
                >
                  <IconClose width={14} height={14} />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className="text-sm font-medium text-accent hover:underline"
              onClick={() => set({ dates: [...value.dates, today()] })}
            >
              + Añadir fecha
            </button>
            {value.dates.length > 0 && (
              <button type="button" className="text-xs text-muted hover:text-loss" onClick={() => set({ dates: [] })}>
                Quitar todas
              </button>
            )}
          </div>
          <p className="text-xs text-muted">
            {ds.length} {ds.length === 1 ? "compra" : "compras"}
            {each != null ? ` · ${each.toLocaleString("es-ES", { maximumFractionDigits: 6 })} ${each === 1 ? "unidad" : "unidades"} en cada una` : ""}, todas
            al precio medio.
          </p>
        </div>
      )}
    </div>
  );
}
