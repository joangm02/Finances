"use client";

import { useId, useState } from "react";
import { today } from "@/lib/dates";
import { firstError, transactionInput, type TransactionInput } from "@/lib/schemas";
import type { Side } from "@/lib/types";
import { Notice, Segmented } from "./ui";

export interface TxDraft {
  side: Side;
  date: string;
  quantity: string;
  price: string;
  fee: string;
  note: string;
}

export const emptyDraft = (over: Partial<TxDraft> = {}): TxDraft => ({
  side: "buy",
  date: today(),
  quantity: "",
  price: "",
  fee: "",
  note: "",
  ...over,
});

/** Acepta coma decimal ("12,5"). */
export const num = (s: string) => s.replace(",", ".").trim();

export function parseDraft(d: TxDraft) {
  return transactionInput.safeParse({
    ...d,
    quantity: num(d.quantity),
    price: num(d.price),
    fee: num(d.fee) || 0,
    note: d.note || undefined,
  });
}

export function TransactionForm({
  initial,
  currency,
  submitLabel,
  onSubmit,
  onCancel,
  allowSell = true,
}: {
  initial?: Partial<TxDraft>;
  currency: string;
  submitLabel: string;
  onSubmit: (t: TransactionInput) => Promise<void> | void;
  onCancel?: () => void;
  allowSell?: boolean;
}) {
  const [d, setD] = useState<TxDraft>(() => emptyDraft(initial));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<TxDraft>) => setD((x) => ({ ...x, ...patch }));

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = parseDraft(d);
        if (!r.success) return setError(firstError(r.error));
        setError(null);
        setBusy(true);
        try {
          await onSubmit(r.data);
        } catch (err) {
          setError(err instanceof Error ? err.message : "No se ha podido guardar");
        } finally {
          setBusy(false);
        }
      }}
    >
      {allowSell && (
        <Segmented
          label="Tipo de movimiento"
          value={d.side}
          onChange={(side) => set({ side })}
          options={[
            { value: "buy", label: "Compra" },
            { value: "sell", label: "Venta" },
          ]}
        />
      )}
      <TxFields draft={d} currency={currency} onChange={set} />
      <div>
        <label className="label" htmlFor="tx-note">
          Nota (opcional)
        </label>
        <input id="tx-note" className="input" value={d.note} onChange={(e) => set({ note: e.target.value })} />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

/** Campos fecha / cantidad / precio / comisión, reutilizados en el alta de activos. */
export function TxFields({
  draft,
  currency,
  onChange,
  priceLabel = "Precio por unidad",
  compact,
}: {
  draft: TxDraft;
  currency: string;
  onChange: (patch: Partial<TxDraft>) => void;
  priceLabel?: string;
  compact?: boolean;
}) {
  const base = useId();
  const id = (s: string) => `${base}-${s}`;
  return (
    <div className={`grid gap-3 ${compact ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"}`}>
      <div>
        <label className="label" htmlFor={id("date")}>
          Fecha
        </label>
        <input
          id={id("date")}
          type="date"
          className="input"
          max={today()}
          value={draft.date}
          onChange={(e) => onChange({ date: e.target.value })}
        />
      </div>
      <div>
        <label className="label" htmlFor={id("qty")}>
          Cantidad
        </label>
        <input
          id={id("qty")}
          inputMode="decimal"
          className="input tabular"
          placeholder="0"
          value={draft.quantity}
          onChange={(e) => onChange({ quantity: e.target.value })}
        />
      </div>
      <div>
        <label className="label" htmlFor={id("price")}>
          {priceLabel} ({currency})
        </label>
        <input
          id={id("price")}
          inputMode="decimal"
          className="input tabular"
          placeholder="0,00"
          value={draft.price}
          onChange={(e) => onChange({ price: e.target.value })}
        />
      </div>
      <div>
        <label className="label" htmlFor={id("fee")}>
          Comisión ({currency})
        </label>
        <input
          id={id("fee")}
          inputMode="decimal"
          className="input tabular"
          placeholder="0,00"
          value={draft.fee}
          onChange={(e) => onChange({ fee: e.target.value })}
        />
      </div>
    </div>
  );
}
