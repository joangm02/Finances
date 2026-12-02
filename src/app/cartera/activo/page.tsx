"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type ReactNode } from "react";
import { PriceChart } from "@/components/PriceChart";
import { TransactionForm } from "@/components/TransactionForm";
import { AssetAvatar } from "@/components/AssetAvatar";
import { IconArrowLeft, IconChevronRight } from "@/components/icons";
import { Badge, ChangePill, Modal, Notice, Segmented, Skeleton, Spinner } from "@/components/ui";
import { useFxRate, usePortfolio } from "@/lib/client/hooks";
import { AvgPriceField, fxHint, toAssetPrice } from "@/components/AvgPriceField";
import { QuantityField } from "@/components/QuantityField";
import { DateField, datesError, purchaseDates } from "@/components/DateField";
import { datesOf, type MonthlyPlan, type PurchaseDates } from "@/lib/purchases";
import { RANGES, rangeStart, today, type RangeKey } from "@/lib/dates";
import { money, pct, price, qty, shortDate, signClass } from "@/lib/format";
import { sortTransactions } from "@/lib/portfolio";
import {
  addTransaction,
  deleteAsset,
  deleteTransaction,
  savePlan,
  setPosition,
  updateAsset,
  updateTransaction,
} from "@/lib/repo";
import { MonthlyPlanForm } from "@/components/MonthlyPlanForm";
import { ASSET_TYPE_LABEL, marketKey, type AssetType, type Transaction } from "@/lib/types";

/** /cartera/activo?id=… (los ids viven solo en el navegador, así que no hay rutas estáticas por activo). */
export default function AssetPageWrapper() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <AssetPage />
    </Suspense>
  );
}

function AssetPage() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { valuation, transactions, history, live, loaded } = usePortfolio();
  const row = valuation?.rows.find((r) => r.asset.id === id);
  const txs = useMemo(
    () => sortTransactions((transactions ?? []).filter((t) => t.assetId === id)).reverse(),
    [transactions, id],
  );
  const [range, setRange] = useState<RangeKey>("1A");
  const [editingPosition, setEditingPosition] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editingAsset, setEditingAsset] = useState(false);

  const points = useMemo(() => {
    const all = history.prices[id] ?? [];
    if (!all.length) return [];
    const from = rangeStart(range, today(), all[0]!.date);
    return all.filter((p) => p.date >= from);
  }, [history.prices, id, range]);

  if (!loaded) return <Skeleton className="h-64 w-full rounded-3xl" />;
  if (!row) {
    return (
      <div className="space-y-3">
        <Notice>Este activo no existe en este dispositivo.</Notice>
        <Link href="/cartera" className="text-sm font-medium text-accent hover:underline">
          ← Volver a la cartera
        </Link>
      </div>
    );
  }

  const { asset } = row;
  const hasHistory = asset.provider === "coingecko" || !live.missingTickers.includes(asset.providerId);
  const quote = live.quotes[asset.id];
  const historyError = history.errors.find((e) => e.id === asset.id)?.error;
  const gainByTx = new Map(row.sales.map((s) => [s.txId, s.gainBase]));
  // La posición es «simple» si solo son compras al mismo precio (cantidad + precio medio,
  // con una o varias fechas): editarla no pierde información.
  const simple = txs.length > 0 && txs.every((t) => t.side === "buy" && t.price === txs[0]!.price && !t.fee);
  const buyDates = [...new Set(txs.filter((t) => t.side === "buy" && !t.undated).map((t) => t.date))].sort();
  const initialDates: PurchaseDates =
    buyDates.length === 0
      ? purchaseDates({ mode: "none" })
      : buyDates.length === 1
        ? purchaseDates({ mode: "one", date: buyDates[0]! })
        : purchaseDates({ mode: "many", date: buyDates[0]!, dates: buyDates });

  return (
    <div className="space-y-5">
      <Link href="/cartera" className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-text">
        <IconArrowLeft width={16} height={16} /> Cartera
      </Link>

      <section className="card p-5">
        <div className="flex items-center gap-4">
          <AssetAvatar symbol={asset.symbol} logo={asset.logo} type={asset.type} size={52} />
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
              {asset.symbol} <Badge>{ASSET_TYPE_LABEL[asset.type]}</Badge>
            </h1>
            <p className="truncate text-sm text-muted">
              {asset.name} · {asset.providerId}
            </p>
          </div>
          <div className="tabular text-right">
            {row.price != null ? (
              <>
                <p className="text-xl font-extrabold">{price(row.price, asset.currency)}</p>
                {quote?.changePct != null && (
                  <ChangePill x={quote.changePct / 100}>{pct(quote.changePct / 100)} hoy</ChangePill>
                )}
                {quote?.venue && <p className="mt-0.5 text-[11px] text-muted">Precio de {quote.venue}, como Revolut</p>}
              </>
            ) : live.isLoading ? (
              <Spinner />
            ) : (
              <p className="text-sm text-muted">{live.errors[asset.id] ?? "Sin precio"}</p>
            )}
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Valor" value={money(row.valueBase)} />
          <Stat
            label="Rentabilidad"
            value={money(row.unrealizedBase, undefined, { sign: true })}
            pill={row.unrealizedPct}
            tone={row.unrealizedBase}
          />
          <Stat label="Cantidad" value={qty(row.quantity)} />
          <Stat
            label="Precio medio"
            value={price(row.avgPrice, asset.currency)}
            sub={
              asset.currency !== "EUR" && row.quantity > 0
                ? `${price(row.costBase / row.quantity, "EUR")} de coste`
                : undefined
            }
          />
        </dl>

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={() => setEditingPosition(true)}>
            Editar posición
          </button>
          <button type="button" className="btn-ghost" onClick={() => setEditingAsset(true)}>
            Editar datos
          </button>
        </div>
        {asset.plan && (
          <p className="mt-3 text-xs text-muted">
            <b className="text-text">Plan mensual:</b> {planSummary(asset.plan)}
          </p>
        )}
      </section>

      <section className="card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Cotización</h2>
          <Segmented
            label="Rango"
            value={range}
            onChange={setRange}
            options={RANGES.map((r) => ({ value: r.key, label: r.label }))}
          />
        </div>
        {historyError ? (
          <Notice tone="error">No se ha podido cargar el histórico: {historyError.message}</Notice>
        ) : points.length > 1 ? (
          <PriceChart
            points={points}
            avgPrice={row.quantity > 0 ? row.avgPrice : undefined}
            currency={asset.currency}
          />
        ) : history.isLoading ? (
          <Skeleton className="h-60 w-full" />
        ) : (
          <p className="py-10 text-center text-sm text-muted">Sin datos históricos todavía.</p>
        )}
      </section>

      <details className="card group">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-bold">
          <span>
            Compras y ventas <span className="font-normal text-muted">({txs.length})</span>
          </span>
          <IconChevronRight width={16} height={16} className="text-muted transition group-open:rotate-90" />
        </summary>
        <div className="border-t border-border">
          <ul className="tabular divide-y divide-border text-sm">
            {txs.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div className="min-w-0">
                  <p>
                    <span className={`font-semibold ${t.side === "buy" ? "text-gain" : "text-loss"}`}>
                      {t.side === "buy" ? "Compra" : "Venta"}
                    </span>{" "}
                    · {qty(t.quantity)} × {price(t.price, asset.currency)}
                  </p>
                  {gainByTx.has(t.id) && (
                    <p className={`text-xs font-semibold ${signClass(gainByTx.get(t.id)!)}`}>
                      Resultado FIFO {money(gainByTx.get(t.id)!, undefined, { sign: true })}
                    </p>
                  )}
                  <p className="text-xs text-muted">
                    {t.undated ? (
                      <button
                        type="button"
                        className="font-medium text-accent hover:underline"
                        onClick={() => setEditingTx(t)}
                      >
                        Sin fecha · añadir fecha
                      </button>
                    ) : (
                      shortDate(t.date)
                    )}
                    {t.fee ? ` · comisión ${price(t.fee, asset.currency)}` : ""}
                    {t.note ? ` · ${t.note}` : ""}
                    {t.fromPlan ? " · plan mensual" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold">{price(t.quantity * t.price, asset.currency)}</span>
                  {t.fromPlan ? (
                    <button
                      type="button"
                      className="text-xs font-medium text-accent hover:underline"
                      onClick={() => setEditingPosition(true)}
                    >
                      Editar plan
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="text-xs font-medium text-accent hover:underline"
                        onClick={() => setEditingTx(t)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="text-xs font-medium text-loss hover:underline"
                        onClick={() => {
                          if (confirm("¿Eliminar este movimiento?")) void deleteTransaction(t.id);
                        }}
                      >
                        Eliminar
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 border-t border-border px-5 py-4">
            <button type="button" className="btn-ghost" onClick={() => setAdding(true)}>
              + Compra o venta
            </button>
            <button
              type="button"
              className="btn-danger ml-auto"
              onClick={async () => {
                if (!confirm(`¿Eliminar ${asset.symbol} y todos sus movimientos? No se puede deshacer.`)) return;
                await deleteAsset(asset.id);
                router.push("/cartera");
              }}
            >
              Eliminar activo
            </button>
          </div>
        </div>
      </details>

      <Modal open={editingPosition} onClose={() => setEditingPosition(false)} title={`Editar ${asset.symbol}`}>
        <EditPosition
          key={String(editingPosition)}
          initialMode={asset.plan ? "plan" : "avg"}
          plan={
            hasHistory ? (
              <MonthlyPlanForm
                marketKey={marketKey(asset)}
                currency={asset.currency}
                livePrice={row.price ?? undefined}
                initial={asset.plan}
                otherCount={txs.filter((t) => !t.fromPlan).length}
                defaultReplaceOthers={!asset.plan}
                footerLeft={
                  <button type="button" className="btn-ghost" onClick={() => setEditingPosition(false)}>
                    Cancelar
                  </button>
                }
                onSave={async (plan, buys, opts) => {
                  await savePlan(asset, plan, buys, opts);
                  setEditingPosition(false);
                }}
              />
            ) : (
              <Notice>
                Para calcularlo con el precio de cada mes, primero activa los precios de {asset.providerId} (aviso en
                Resumen o Cartera). Mientras, usa «Precio medio».
              </Notice>
            )
          }
        >
          <PositionForm
            key={String(editingPosition)}
            currency={asset.currency}
            initialQty={row.quantity}
            initialAvg={row.avgPrice}
            initialAvgEur={row.quantity > 0 ? row.costBase / row.quantity : 0}
            initialInEur={txs.length === 1 && txs[0]!.fxRate != null}
            initialDates={initialDates}
            livePrice={row.price ?? undefined}
            replaces={simple ? 0 : txs.length}
            onCancel={() => setEditingPosition(false)}
            onSave={async (p) => {
              await setPosition(asset.id, p);
              setEditingPosition(false);
            }}
          />
        </EditPosition>
      </Modal>

      <Modal open={adding} onClose={() => setAdding(false)} title={`Compra o venta · ${asset.symbol}`}>
        <TransactionForm
          currency={asset.currency}
          initial={row.price != null ? { price: String(row.price) } : undefined}
          submitLabel="Guardar"
          onCancel={() => setAdding(false)}
          onSubmit={async (t) => {
            if (t.side === "sell" && t.quantity > row.quantity + 1e-9) {
              throw new Error(`Solo tienes ${qty(row.quantity)} unidades para vender`);
            }
            await addTransaction(asset.id, t);
            setAdding(false);
          }}
        />
      </Modal>

      <Modal open={editingTx != null} onClose={() => setEditingTx(null)} title="Editar movimiento">
        {editingTx && (
          <TransactionForm
            key={editingTx.id}
            currency={asset.currency}
            initial={{
              side: editingTx.side,
              date: editingTx.date,
              quantity: String(editingTx.quantity),
              price: String(editingTx.price),
              fee: editingTx.fee ? String(editingTx.fee) : "",
              note: editingTx.note ?? "",
            }}
            submitLabel="Guardar cambios"
            onCancel={() => setEditingTx(null)}
            onSubmit={async (t) => {
              await updateTransaction(editingTx.id, t);
              setEditingTx(null);
            }}
          />
        )}
      </Modal>

      <Modal open={editingAsset} onClose={() => setEditingAsset(false)} title="Editar datos">
        <EditAssetForm
          initial={{
            name: asset.name,
            symbol: asset.symbol,
            type: asset.type,
            isin: asset.isin ?? "",
          }}
          onCancel={() => setEditingAsset(false)}
          onSave={async (patch) => {
            await updateAsset(asset.id, patch);
            setEditingAsset(false);
          }}
        />
      </Modal>
    </div>
  );
}

function PositionForm({
  currency,
  initialQty,
  initialAvg,
  initialAvgEur,
  initialInEur,
  initialDates,
  livePrice,
  replaces,
  onSave,
  onCancel,
}: {
  currency: string;
  initialQty: number;
  initialAvg: number;
  initialAvgEur: number;
  initialInEur: boolean;
  initialDates: PurchaseDates;
  /** Precio actual, en la divisa del activo. */
  livePrice?: number;
  replaces: number;
  onSave: (p: { quantity: number; price: number; fxRate?: number; dates: string[] }) => Promise<void>;
  onCancel: () => void;
}) {
  const fmt = (n: number, d = 6) => (n ? String(Math.round(n * 10 ** d) / 10 ** d).replace(".", ",") : "");
  const fx = useFxRate(currency);
  const [inEur, setInEurState] = useState(initialInEur);
  const eur = inEur && fx != null;
  const [q, setQ] = useState(fmt(initialQty));
  const [a, setA] = useState(fmt(initialInEur ? initialAvgEur : initialAvg, initialInEur ? 4 : 6));
  // Al cambiar de divisa se muestra el precio medio actual en la nueva divisa.
  const setInEur = (v: boolean) => {
    setInEurState(v);
    setA(fmt(v ? initialAvgEur : initialAvg, v ? 4 : 6));
  };
  const [dates, setDates] = useState(initialDates);
  const [error, setError] = useState<string | null>(null);
  const toNum = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const quantity = toNum(q);
        const avg = toNum(a);
        if (!(quantity > 0 && avg > 0)) return setError("Indica una cantidad y un precio medio mayores que 0");
        const dateErr = datesError(dates);
        if (dateErr) return setError(dateErr);
        await onSave({
          quantity,
          ...toAssetPrice(avg, eur, fx),
          dates: datesOf(dates),
        });
      }}
    >
      <QuantityField
        id="p-qty"
        autoFocus
        quantity={q}
        onQuantity={setQ}
        avg={toNum(a)}
        livePrice={livePrice != null ? livePrice * (eur ? fx! : 1) : undefined}
        currency={eur ? "EUR" : currency}
        priceField={
          <AvgPriceField
            id="p-avg"
            currency={currency}
            value={a}
            onChange={setA}
            inEur={eur}
            onInEurChange={setInEur}
            fx={fx}
          />
        }
      />
      {eur && <p className="-mt-2 text-xs text-muted">{fxHint(currency, fx!)}</p>}
      <DateField
        id="p-date"
        label="Fechas de compra"
        value={dates}
        quantity={toNum(q) || undefined}
        onChange={setDates}
      />
      {replaces > 0 && <Notice>Tus {replaces} compras y ventas se sustituirán por esta posición única.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="btn-primary">
          Guardar
        </button>
      </div>
    </form>
  );
}

function Stat({
  label,
  value,
  pill,
  tone,
  sub,
}: {
  label: string;
  value: string;
  pill?: number;
  tone?: number;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
      <dt className="text-[11px] font-medium text-muted">{label}</dt>
      <dd
        className={`tabular mt-0.5 flex flex-wrap items-center gap-1.5 font-bold ${tone != null ? signClass(tone) : ""}`}
      >
        {value}
        {pill != null && <ChangePill x={pill} />}
      </dd>
      {sub && <dd className="tabular mt-0.5 text-[11px] text-muted">{sub}</dd>}
    </div>
  );
}

function EditAssetForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: { name: string; symbol: string; type: AssetType; isin: string };
  onSave: (p: { name: string; symbol: string; type: AssetType; isin?: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!v.name.trim() || !v.symbol.trim()) return setError("Nombre y ticker son obligatorios");
        if (v.isin && !/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(v.isin)) return setError("ISIN no válido");
        await onSave({
          name: v.name.trim(),
          symbol: v.symbol.trim(),
          type: v.type,
          isin: v.isin || undefined,
        });
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label" htmlFor="e-name">
            Nombre
          </label>
          <input id="e-name" className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="e-symbol">
            Ticker
          </label>
          <input
            id="e-symbol"
            className="input"
            value={v.symbol}
            onChange={(e) => setV({ ...v, symbol: e.target.value })}
          />
        </div>
        <div>
          <label className="label" htmlFor="e-type">
            Tipo
          </label>
          <select
            id="e-type"
            className="input"
            value={v.type}
            onChange={(e) => setV({ ...v, type: e.target.value as AssetType })}
          >
            <option value="stock">Acción</option>
            <option value="etf">ETF</option>
            <option value="crypto">Cripto</option>
          </select>
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor="e-isin">
            ISIN
          </label>
          <input
            id="e-isin"
            className="input uppercase"
            value={v.isin}
            onChange={(e) => setV({ ...v, isin: e.target.value.toUpperCase() })}
          />
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="btn-primary">
          Guardar
        </button>
      </div>
    </form>
  );
}

/** «Editar posición»: elegir entre plan mensual y precio medio. */
function EditPosition({
  initialMode,
  plan,
  children,
}: {
  initialMode: "plan" | "avg";
  plan: ReactNode;
  children: ReactNode;
}) {
  const [mode, setMode] = useState(initialMode);
  return (
    <div className="space-y-4">
      <Segmented
        label="Cómo inviertes"
        size="md"
        value={mode}
        onChange={setMode}
        options={[
          { value: "plan", label: "Invierto cada mes" },
          { value: "avg", label: "Precio medio" },
        ]}
      />
      {mode === "plan" ? plan : children}
    </div>
  );
}

/** «100 €/mes desde mar 2024 · 200 €/mes desde ene 2025 · sigue activo» */
function planSummary(plan: MonthlyPlan): string {
  const parts = [...plan.periods]
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((p) =>
      p.amount > 0 ? `${money(p.amount)}/mes desde ${shortDate(p.from)}` : `pausa desde ${shortDate(p.from)}`,
    );
  return `${parts.join(" · ")} · ${plan.end ? `hasta ${shortDate(plan.end)}` : "sigue activo"}`;
}
