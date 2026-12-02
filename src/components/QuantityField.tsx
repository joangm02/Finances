"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { money, price as fmtPrice } from "@/lib/format";
import { Segmented } from "./ui";

type Mode = "shares" | "value" | "invested";

const MODES: { value: Mode; label: string }[] = [
  { value: "shares", label: "Acciones" },
  { value: "value", label: "Valor actual" },
  { value: "invested", label: "Invertido" },
];

/** Acepta coma decimal ("12,5"). */
const toNum = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));
const fmtQty = (n: number) => String(Math.round(n * 1e6) / 1e6).replace(".", ",");

/**
 * Cantidad de una posición. Se puede escribir directamente o calcular:
 * - «Valor actual»: valor de la posición ÷ precio actual (como lo muestra el broker).
 * - «Invertido»: total aportado ÷ precio medio.
 * Los importes van en la misma divisa que el precio medio (`currency`).
 */
export function QuantityField({
  id,
  quantity,
  onQuantity,
  avg,
  livePrice,
  currency,
  priceField,
  autoFocus,
}: {
  id: string;
  quantity: string;
  onQuantity: (q: string) => void;
  /** Precio medio escrito, en `currency`. */
  avg: number;
  /** Precio actual de mercado, en `currency`, si se conoce. */
  livePrice?: number;
  currency: string;
  /** Campo de precio medio, que se coloca al lado. */
  priceField: ReactNode;
  autoFocus?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("shares");
  const [amount, setAmount] = useState("");
  const [current, setCurrent] = useState("");
  const currentPrice = current.trim() ? toNum(current) : (livePrice ?? NaN);

  const onQ = useRef(onQuantity);
  useEffect(() => {
    onQ.current = onQuantity;
  });

  // En los modos calculados, la cantidad se recalcula al cambiar el importe, el precio actual o el medio.
  useEffect(() => {
    if (mode === "shares") return;
    const a = toNum(amount);
    const p = mode === "value" ? currentPrice : avg;
    const q = a / p;
    onQ.current(Number.isFinite(q) && q > 0 ? fmtQty(q) : "");
  }, [mode, amount, currentPrice, avg]);

  const qn = toNum(quantity);
  const amountLabel = mode === "value" ? "Valor actual" : "Total invertido";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label mb-0">Indica tu posición con</span>
        <Segmented
          label="Cómo indicar la cantidad"
          value={mode}
          onChange={(m) => {
            setMode(m);
            if (m !== "shares") setAmount("");
          }}
          options={MODES}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        {mode === "shares" ? (
          <div>
            <label className="label" htmlFor={id}>
              Acciones
            </label>
            <input
              id={id}
              data-autofocus={autoFocus ? true : undefined}
              inputMode="decimal"
              className="input tabular h-12 text-lg font-semibold"
              placeholder="0"
              value={quantity}
              onChange={(e) => onQuantity(e.target.value)}
            />
          </div>
        ) : (
          <div>
            <label className="label" htmlFor={`${id}-amount`}>
              {amountLabel} ({currency})
            </label>
            <input
              id={`${id}-amount`}
              data-autofocus={autoFocus ? true : undefined}
              inputMode="decimal"
              className="input tabular h-12 text-lg font-semibold"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
        )}
        {priceField}
      </div>

      {mode === "value" && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor={`${id}-current`}>
              Precio actual ({currency})
            </label>
            <input
              id={`${id}-current`}
              inputMode="decimal"
              className="input tabular"
              placeholder={livePrice != null ? fmtQty(livePrice) : "0,00"}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <p className="self-end pb-2 text-xs text-muted">
            {livePrice != null && !current.trim()
              ? `Cotización de ahora: ${fmtPrice(livePrice, currency)}. Cámbiala si tu broker muestra otra.`
              : "El precio con el que tu broker calcula el valor."}
          </p>
        </div>
      )}

      {mode !== "shares" && (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
          {qn > 0 ? (
            <>
              = <b className="tabular">{quantity}</b> acciones
              <span className="text-muted">
                {" "}
                ({money(toNum(amount), currency)} ÷ {fmtPrice(mode === "value" ? currentPrice : avg, currency)})
              </span>
            </>
          ) : (
            <span className="text-muted">
              {mode === "value"
                ? "Escribe el valor de tu posición" + (Number.isFinite(currentPrice) ? "" : " y el precio actual")
                : "Escribe el total invertido y el precio medio"}{" "}
              y calculo cuántas acciones tienes.
            </span>
          )}
        </p>
      )}
    </div>
  );
}
