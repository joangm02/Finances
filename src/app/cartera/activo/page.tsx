"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { PriceChart } from "@/components/PriceChart";
import { TransactionForm } from "@/components/TransactionForm";
import { Badge, Modal, Notice, Segmented, Skeleton, Spinner } from "@/components/ui";
import { usePortfolio } from "@/lib/client/hooks";
import { RANGES, rangeStart, today, type RangeKey } from "@/lib/dates";
import { money, pct, price, qty, shortDate, signClass } from "@/lib/format";
import { sortTransactions } from "@/lib/portfolio";
import { addTransaction, deleteAsset, deleteTransaction, updateAsset, updateTransaction } from "@/lib/repo";
import { ASSET_TYPE_LABEL, type AssetType, type Transaction } from "@/lib/types";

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
  const [adding, setAdding] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editingAsset, setEditingAsset] = useState(false);

  const points = useMemo(() => {
    const all = history.prices[id] ?? [];
    if (!all.length) return [];
    const from = rangeStart(range, today(), all[0]!.date);
    return all.filter((p) => p.date >= from);
  }, [history.prices, id, range]);

  if (!loaded) return <Skeleton className="h-64 w-full" />;
  if (!row) {
    return (
      <div className="space-y-3">
        <Notice>Este activo no existe en este dispositivo.</Notice>
        <Link href="/cartera" className="text-sm text-accent hover:underline">
          ← Volver a la cartera
        </Link>
      </div>
    );
  }

  const { asset } = row;
  const quote = live.quotes[asset.id];
  const historyError = history.errors.find((e) => e.id === asset.id)?.error;

  return (
    <div className="space-y-5">
      <Link href="/cartera" className="text-sm text-muted hover:text-text">
        ← Cartera
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            {asset.symbol} <Badge>{ASSET_TYPE_LABEL[asset.type]}</Badge>
          </h1>
          <p className="text-sm text-muted">
            {asset.name} · {asset.providerId}
            {asset.isin ? ` · ${asset.isin}` : ""} · {asset.currency}
          </p>
        </div>
        <div className="tabular text-right">
          {row.price != null ? (
            <>
              <p className="text-2xl font-semibold">{price(row.price, asset.currency)}</p>
              {quote?.changePct != null && (
                <p className={`text-sm ${signClass(quote.changePct)}`}>{pct(quote.changePct / 100)} hoy</p>
              )}
            </>
          ) : live.isLoading ? (
            <Spinner />
          ) : (
            <p className="text-sm text-loss">{live.errors[asset.id] ?? "Sin cotización"}</p>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Cantidad" value={qty(row.quantity)} />
        <Stat label="Precio medio" value={price(row.avgPrice, asset.currency)} />
        <Stat label="Valor" value={money(row.valueBase)} />
        <Stat label="Coste" value={money(row.costBase)} />
        <Stat
          label="Plusvalía latente"
          value={money(row.unrealizedBase, undefined, { sign: true })}
          sub={pct(row.unrealizedPct)}
          tone={row.unrealizedBase}
        />
        <Stat label="Realizada" value={money(row.realizedBase, undefined, { sign: true })} tone={row.realizedBase} />
      </dl>

      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Cotización</h2>
          <Segmented label="Rango" value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r.key, label: r.label }))} />
        </div>
        {historyError ? (
          <Notice tone="error">No se ha podido cargar el histórico: {historyError.message}</Notice>
        ) : points.length > 1 ? (
          <PriceChart points={points} avgPrice={row.quantity > 0 ? row.avgPrice : undefined} currency={asset.currency} />
        ) : history.isLoading ? (
          <Skeleton className="h-60 w-full" />
        ) : (
          <p className="py-10 text-center text-sm text-muted">Sin datos históricos para este rango.</p>
        )}
      </section>

      <section className="card">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold">Movimientos ({txs.length})</h2>
          <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
            + Movimiento
          </button>
        </div>
        {txs.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted">Sin movimientos.</p>
        ) : (
          <ul className="tabular divide-y divide-border text-sm">
            {txs.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p>
                    <span className={t.side === "buy" ? "text-gain" : "text-loss"}>
                      {t.side === "buy" ? "Compra" : "Venta"}
                    </span>{" "}
                    · {qty(t.quantity)} × {price(t.price, asset.currency)}
                  </p>
                  <p className="text-xs text-muted">
                    {shortDate(t.date)}
                    {t.fee ? ` · comisión ${price(t.fee, asset.currency)}` : ""}
                    {t.note ? ` · ${t.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-medium">{price(t.quantity * t.price, asset.currency)}</span>
                  <button type="button" className="text-xs text-accent hover:underline" onClick={() => setEditingTx(t)}>
                    Editar
                  </button>
                  <button
                    type="button"
                    className="text-xs text-loss hover:underline"
                    onClick={() => {
                      if (confirm("¿Eliminar este movimiento?")) void deleteTransaction(t.id);
                    }}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={() => setEditingAsset(true)}>
          Editar activo
        </button>
        <button
          type="button"
          className="btn-danger"
          onClick={async () => {
            if (!confirm(`¿Eliminar ${asset.symbol} y sus ${txs.length} movimientos? No se puede deshacer.`)) return;
            await deleteAsset(asset.id);
            router.push("/cartera");
          }}
        >
          Eliminar activo
        </button>
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title={`Nuevo movimiento · ${asset.symbol}`}>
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

      <Modal open={editingAsset} onClose={() => setEditingAsset(false)} title="Editar activo">
        <EditAssetForm
          initial={{ name: asset.name, symbol: asset.symbol, type: asset.type, isin: asset.isin ?? "" }}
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

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: number }) {
  return (
    <div className="card px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`tabular mt-0.5 font-medium ${tone != null ? signClass(tone) : ""}`}>
        {value}
        {sub && <span className="ml-1 text-xs">{sub}</span>}
      </dd>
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
        await onSave({ name: v.name.trim(), symbol: v.symbol.trim(), type: v.type, isin: v.isin || undefined });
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
          <input id="e-symbol" className="input" value={v.symbol} onChange={(e) => setV({ ...v, symbol: e.target.value })} />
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
