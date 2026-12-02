"use client";

import { today } from "@/lib/dates";
import { isoDate } from "@/lib/schemas";

/** Fecha YYYY-MM-DD válida y no futura. */
export const isValidDate = (d: string) => isoDate.safeParse(d).success && d <= today();

/**
 * Fecha de una compra con la opción «No recuerdo la fecha». Sin fecha, la posición se
 * dibuja en la evolución como si se tuviera desde el inicio del rango elegido.
 */
export function DateField({
  id,
  date,
  undated,
  onChange,
  label = "Fecha de compra",
  hint,
}: {
  id: string;
  date: string;
  undated: boolean;
  onChange: (patch: { date?: string; undated?: boolean }) => void;
  label?: string;
  hint?: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label className="label" htmlFor={id}>
          {label}
        </label>
        <label className="mb-1.5 inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted">
          <input
            type="checkbox"
            className="accent-accent"
            checked={undated}
            onChange={(e) => onChange({ undated: e.target.checked })}
          />
          No recuerdo la fecha
        </label>
      </div>
      <input
        id={id}
        type="date"
        className="input disabled:opacity-50"
        max={today()}
        value={date}
        disabled={undated}
        onChange={(e) => onChange({ date: e.target.value })}
      />
      {hint && !undated && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
