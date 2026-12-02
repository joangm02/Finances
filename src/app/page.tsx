"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AddAssetDialog } from "@/components/AddAssetDialog";
import { AllocationChart } from "@/components/AllocationChart";
import { EmptyPortfolio } from "@/components/EmptyPortfolio";
import { PositionsTable } from "@/components/PositionsTable";
import { QuoteStatus } from "@/components/QuoteStatus";
import { SummaryCards } from "@/components/SummaryCards";
import { Notice, Segmented, Skeleton } from "@/components/ui";
import { WealthChart } from "@/components/WealthChart";
import { usePortfolio } from "@/lib/client/hooks";
import { RANGES, rangeStart, today, type RangeKey } from "@/lib/dates";
import { money, pct, signClass } from "@/lib/format";
import { buildWealthSeries } from "@/lib/history";
import { valuePortfolio } from "@/lib/portfolio";
import type { AssetType } from "@/lib/types";

type TypeFilter = "all" | AssetType;

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "Todo" },
  { value: "stock", label: "Acciones" },
  { value: "etf", label: "ETFs" },
  { value: "crypto", label: "Cripto" },
];

export default function Dashboard() {
  const { assets, transactions, live, history, fxAt, loaded } = usePortfolio();
  const [range, setRange] = useState<RangeKey>("1A");
  const [type, setType] = useState<TypeFilter>("all");
  const [adding, setAdding] = useState(false);

  const filteredAssets = useMemo(
    () => (assets ?? []).filter((a) => type === "all" || a.type === type),
    [assets, type],
  );
  const presentTypes = new Set((assets ?? []).map((a) => a.type));

  const valuation = useMemo(
    () => valuePortfolio(filteredAssets, transactions ?? [], live.quotes, fxAt),
    [filteredAssets, transactions, live.quotes, fxAt],
  );

  const series = useMemo(() => {
    const ids = new Set(filteredAssets.map((a) => a.id));
    const txs = (transactions ?? []).filter((t) => ids.has(t.assetId));
    if (txs.length === 0) return [];
    const earliest = txs.reduce((m, t) => (t.date < m ? t.date : m), txs[0]!.date);
    const to = today();
    const latest: Record<string, number> = {};
    for (const [id, q] of Object.entries(live.quotes)) if (q) latest[id] = q.price;
    return buildWealthSeries({
      assets: filteredAssets,
      transactions: txs,
      prices: history.prices,
      fxAt,
      from: rangeStart(range, to, earliest),
      to,
      latest,
    });
  }, [filteredAssets, transactions, history.prices, fxAt, range, live.quotes]);

  const first = series[0];
  const last = series[series.length - 1];
  // Rendimiento del periodo: cambio de valor descontando aportaciones/retiradas.
  const periodGain = first && last ? last.value - first.value - (last.invested - first.invested) : 0;
  const periodBase = first ? first.value + Math.max(0, (last?.invested ?? 0) - first.invested) : 0;

  if (!loaded) return <Skeleton className="h-96 w-full" />;
  if ((assets ?? []).length === 0) {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-semibold tracking-tight">Resumen</h1>
        <EmptyPortfolio onAdd={() => setAdding(true)} />
        <AddAssetDialog open={adding} onClose={() => setAdding(false)} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Resumen</h1>
        <Segmented
          label="Filtrar por tipo de activo"
          value={type}
          onChange={setType}
          options={TYPE_OPTIONS.filter((o) => o.value === "all" || presentTypes.has(o.value))}
        />
      </div>

      <QuoteStatus live={live} hasAssets />
      <SummaryCards totals={valuation.totals} loading={live.isLoading} />

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card p-4 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Evolución del patrimonio</h2>
              {first && last && (
                <p className="tabular text-xs text-muted">
                  Rendimiento en el periodo:{" "}
                  <span className={signClass(periodGain)}>
                    {money(periodGain, undefined, { sign: true })}
                    {periodBase > 0 ? ` (${pct(periodGain / periodBase)})` : ""}
                  </span>
                </p>
              )}
            </div>
            <Segmented
              label="Rango temporal"
              value={range}
              onChange={setRange}
              options={RANGES.map((r) => ({ value: r.key, label: r.label }))}
            />
          </div>
          {history.isLoading && series.length === 0 ? (
            <Skeleton className="h-72 w-full" />
          ) : series.length > 1 ? (
            <>
              <WealthChart data={series} />
              <div className="mt-2 flex gap-4 text-xs text-muted">
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 bg-[var(--chart-value)]" /> Patrimonio
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-0 w-4 border-t border-dashed border-[var(--chart-invested)]" /> Capital invertido
                </span>
              </div>
            </>
          ) : (
            <p className="py-16 text-center text-sm text-muted">
              Aún no hay suficiente historia para este rango. Prueba con “Todo”.
            </p>
          )}
          {history.errors.length > 0 && (
            <div className="mt-3">
              <Notice tone="warn">
                Falta el histórico de {history.errors.length} activo(s); esos días se valoran con el precio de compra.
              </Notice>
            </div>
          )}
        </section>
        <AllocationChart rows={valuation.rows} />
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Posiciones</h2>
          <Link href="/cartera" className="text-sm text-accent hover:underline">
            Gestionar cartera →
          </Link>
        </div>
        <PositionsTable rows={valuation.rows} quotesLoading={live.isLoading} errors={live.errors} />
      </section>
    </div>
  );
}
