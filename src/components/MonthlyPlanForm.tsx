"use client";

import { useMemo, useState, type ReactNode } from "react";
import { usePlanPrices } from "@/lib/client/hooks";
import { today } from "@/lib/dates";
import { money, pct, price as fmtPrice, qty, shortDate } from "@/lib/format";
import { planPurchases, planTotals, type MonthlyPlan, type PlannedBuy } from "@/lib/purchases";
import { IconClose } from "./icons";
import { ChangePill, Notice, Segmented, Spinner } from "./ui";
import { isValidDate } from "./DateField";

/** Acepta coma decimal ("12,5"). */
const toNum = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

interface Row {
  key: number;
  from: string;
  amount: string;
}
let rowKey = 0;
const firstOfMonth = (d: string) => `${d.slice(0, 8)}01`;

/**
 * Plan de inversión mensual: «desde tal fecha, X € al mes». Cada aportación se compra al
 * precio real de ese día (o del siguiente día hábil), así que las acciones, lo invertido y
 * el precio medio salen exactos.
 */
export function MonthlyPlanForm({
  marketKey,
  currency,
  livePrice,
  initial,
  otherCount = 0,
  defaultReplaceOthers = true,
  onSave,
  footerLeft,
  submitLabel = "Guardar",
}: {
  /** Clave del activo en el proveedor (yahoo:VWCE.DE, coingecko:bitcoin). */
  marketKey: string;
  currency: string;
  /** Precio actual en la divisa del activo. */
  livePrice?: number;
  initial?: MonthlyPlan;
  /** Compras y ventas que no son del plan (para ofrecer sustituirlas). */
  otherCount?: number;
  defaultReplaceOthers?: boolean;
  onSave: (plan: MonthlyPlan, buys: PlannedBuy[], opts: { replaceOthers: boolean }) => Promise<void>;
  footerLeft?: ReactNode;
  submitLabel?: string;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    initial?.periods.length
      ? initial.periods.map((p) => ({ key: ++rowKey, from: p.from, amount: String(p.amount).replace(".", ",") }))
      : [{ key: ++rowKey, from: "", amount: "" }],
  );
  const [ongoing, setOngoing] = useState(!initial?.end);
  const [end, setEnd] = useState(initial?.end ?? today());
  const [replaceOthers, setReplaceOthers] = useState(defaultReplaceOthers);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const t = today();

  const plan: MonthlyPlan | null = useMemo(() => {
    const periods = rows.map((r) => ({ from: r.from, amount: toNum(r.amount) }));
    if (periods.some((p) => !isValidDate(p.from) || !(p.amount >= 0) || Number.isNaN(p.amount))) return null;
    if (!periods.some((p) => p.amount > 0)) return null;
    if (!ongoing && !isValidDate(end)) return null;
    return { periods, ...(ongoing ? {} : { end }) };
  }, [rows, ongoing, end]);

  const from = useMemo(() => {
    const ds = rows.map((r) => r.from).filter(isValidDate).sort();
    return ds[0];
  }, [rows]);
  const prices = usePlanPrices(marketKey, currency, from);

  const result = useMemo(() => {
    if (!plan || !prices.points || !prices.fxAt) return null;
    return planPurchases(plan, prices.points, prices.fxAt, t);
  }, [plan, prices.points, prices.fxAt, t]);
  const totals = result ? planTotals(result.buys) : null;
  const fxNow = result?.buys.at(-1)?.fx ?? 1;
  const value = totals && livePrice != null ? totals.quantity * livePrice * (currency === "EUR" ? 1 : fxNow) : null;

  async function save() {
    if (!plan) return setError("Pon desde qué fecha y cuánto inviertes al mes");
    if (!result) return setError("Aún no tengo los precios para calcularlo");
    if (!result.buys.length) return setError("Con estas fechas no hay ninguna aportación hasta hoy");
    setBusy(true);
    try {
      await onSave(plan, result.buys, { replaceOthers });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido guardar");
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={r.key} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <div>
              <label className="label" htmlFor={`plan-from-${r.key}`}>
                {i === 0 ? "Empecé el" : "Desde el"}
              </label>
              <input
                id={`plan-from-${r.key}`}
                data-autofocus={i === 0 ? true : undefined}
                type="date"
                className="input"
                max={t}
                value={r.from}
                onChange={(e) => set(r.key, { from: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor={`plan-amount-${r.key}`}>
                € al mes
              </label>
              <input
                id={`plan-amount-${r.key}`}
                inputMode="decimal"
                className="input tabular font-semibold"
                placeholder={i === 0 ? "100" : "0 = pausa"}
                value={r.amount}
                onChange={(e) => set(r.key, { amount: e.target.value })}
              />
            </div>
            {rows.length > 1 ? (
              <button
                type="button"
                aria-label="Quitar este tramo"
                className="mb-3 text-muted hover:text-loss"
                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              >
                <IconClose width={16} height={16} />
              </button>
            ) : (
              <span className="w-4" />
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="text-sm font-medium text-accent hover:underline"
        onClick={() => setRows((rs) => [...rs, { key: ++rowKey, from: firstOfMonth(t), amount: "" }])}
      >
        + Cambié el importe (o lo pausé)
      </button>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label mb-0">¿Sigues invirtiendo?</span>
        <Segmented
          label="¿Sigues invirtiendo?"
          value={ongoing ? "yes" : "no"}
          onChange={(v) => setOngoing(v === "yes")}
          options={[
            { value: "yes", label: "Sí, cada mes" },
            { value: "no", label: "Lo dejé" },
          ]}
        />
      </div>
      {!ongoing && (
        <div>
          <label className="label" htmlFor="plan-end">
            Última aportación
          </label>
          <input id="plan-end" type="date" className="input" max={t} value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      )}
      {ongoing && <p className="-mt-2 text-xs text-muted">Cada mes se añadirá sola la nueva aportación.</p>}

      {plan &&
        (prices.error ? (
          <Notice tone="error">No se han podido cargar los precios: {prices.error.message}</Notice>
        ) : !result ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner /> Buscando el precio de cada fecha…
          </p>
        ) : (
          <div className="space-y-3 rounded-2xl border border-border p-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Mini label="Invertido" value={money(totals!.invested)} />
              <Mini label="Acciones" value={qty(totals!.quantity)} />
              <Mini label="Precio medio" value={fmtPrice(totals!.avgEur, "EUR")} />
            </div>
            {value != null && totals!.invested > 0 && (
              <p className="flex items-center justify-center gap-2 text-sm">
                Valor hoy <b className="tabular">{money(value)}</b>
                <ChangePill x={(value - totals!.invested) / totals!.invested}>
                  {pct((value - totals!.invested) / totals!.invested)}
                </ChangePill>
              </p>
            )}
            <details className="text-sm">
              <summary className="cursor-pointer text-xs font-semibold text-muted">
                Ver las {result.buys.length} aportaciones
              </summary>
              <ul className="tabular mt-2 max-h-56 divide-y divide-border overflow-y-auto">
                {[...result.buys].reverse().map((b) => (
                  <li key={b.scheduled} className="flex justify-between gap-2 py-1.5 text-xs">
                    <span>
                      {shortDate(b.date)}
                      {b.estimated ? " · precio provisional" : ""}
                    </span>
                    <span className="text-muted">
                      {money(b.amount)} a {fmtPrice(b.price, currency)}
                    </span>
                    <span className="font-semibold">{qty(b.quantity)}</span>
                  </li>
                ))}
              </ul>
            </details>
            {result.missing.length > 0 && (
              <Notice tone="warn">
                No hay precios antes del {shortDate(prices.points![0]!.date)}: {result.missing.length}{" "}
                {result.missing.length === 1 ? "aportación no se cuenta" : "aportaciones no se cuentan"}.
              </Notice>
            )}
          </div>
        ))}

      {otherCount > 0 && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1 accent-accent"
            checked={replaceOthers}
            onChange={(e) => setReplaceOthers(e.target.checked)}
          />
          <span>
            Sustituir mis otras {otherCount} compras y ventas por este plan
            <span className="block text-xs text-muted">Desmárcalo si son compras o ventas aparte del plan.</span>
          </span>
        </label>
      )}

      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-between gap-2">
        {footerLeft ?? <span />}
        <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={busy || !result}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-muted">{label}</p>
      <p className="tabular text-sm font-bold">{value}</p>
    </div>
  );
}
