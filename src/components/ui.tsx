"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { pct, signClass } from "@/lib/format";
import { IconClose, IconTrend } from "./icons";

/** Diálogo modal; en el móvil aparece como hoja inferior. */
export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      focusFirst(d);
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={`mx-auto mb-0 mt-auto w-full ${wide ? "sm:max-w-xl" : "sm:max-w-md"} max-w-none rounded-t-3xl border border-border bg-surface p-0 text-text shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm sm:m-auto sm:rounded-3xl`}
    >
      {open && (
        <div className="max-h-[88dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden" />
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-full bg-surface-2 text-muted hover:text-text"
              aria-label="Cerrar"
            >
              <IconClose width={16} height={16} />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "sm",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full font-semibold transition ${size === "md" ? "px-3.5 py-1.5 text-sm" : "px-2.5 py-1 text-xs"} ${
            value === o.value ? "bg-surface text-accent shadow-sm" : "text-muted hover:text-text"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Pastilla de variación: verde/rojo con flecha. `x` en tanto por uno. */
export function ChangePill({ x, children }: { x: number; children?: ReactNode }) {
  const up = x > 0.000001;
  const down = x < -0.000001;
  const tone = up ? "bg-gain-soft text-gain" : down ? "bg-loss-soft text-loss" : "bg-surface-2 text-muted";
  return (
    <span className={`pill tabular ${tone}`}>
      {(up || down) && <IconTrend down={down} />}
      {children ?? pct(x)}
    </span>
  );
}

export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
      {children}
    </span>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
      aria-label="Cargando"
    />
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "warn"; children: ReactNode }) {
  const style =
    tone === "error"
      ? "border-loss/30 bg-loss-soft text-loss"
      : tone === "warn"
        ? "border-accent/25 bg-accent-soft text-text"
        : "border-border bg-surface-2 text-muted";
  return <div className={`rounded-2xl border px-4 py-3 text-sm ${style}`}>{children}</div>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-surface-2 ${className}`} />;
}

export function SignedText({ value, children }: { value: number; children: ReactNode }) {
  return <span className={signClass(value)}>{children}</span>;
}

/** Enfoca el campo marcado con data-autofocus y selecciona su texto (para sobrescribirlo). */
export function focusFirst(root: ParentNode = document): void {
  const el = root.querySelector<HTMLElement>("[data-autofocus]");
  el?.focus();
  if (el instanceof HTMLInputElement && el.value) el.select();
}
