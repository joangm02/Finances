"use client";

import { useMemo, useState } from "react";
import { AllocationChart } from "@/components/AllocationChart";
import { EmptyPortfolio } from "@/components/EmptyPortfolio";
import { HeroCard } from "@/components/HeroCard";
import { PositionsTable } from "@/components/PositionsTable";
import { QuoteStatus } from "@/components/QuoteStatus";
import { TaxSummary } from "@/components/TaxSummary";
import { Notice, Segmented, Skeleton } from "@/components/ui";
import { WealthChart } from "@/components/WealthChart";
import { usePortfolio } from "@/lib/client/hooks";
import { RANGES, rangeStart, today, type RangeKey } from "@/lib/dates";
import { money, pct, signClass } from "@/lib/format";
import { buildWealthSeries, earliestDate } from "@/lib/history";
import { valuePortfolio } from "@/lib/portfolio";
import type { AssetType } from "@/lib/types";

type TypeFilter = "all" | AssetType;

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "Todo" },
  { value: "etf", label: "ETFs" },
  { value: "stock", label: "Acciones" },
  { value: "crypto", label: "Cripto" },
];

export default function Dashboard() {
  const { assets, transactions, live, history, fxAt, loaded } = usePortfolio();
  const [range, setRange] = useState<RangeKey>("1A");
  const [type, setType] = useState<TypeFilter>("all");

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
    const to = today();
    const latest: Record<string, number> = {};
    for (const [id, q] of Object.entries(live.quotes)) if (q) latest[id] = q.price;
    return buildWealthSeries({
      assets: filteredAssets,
      transactions: txs,
      prices: history.prices,
      fxAt,
      from: rangeStart(range, to, earliestDate(txs, to)!),
      to,
      latest,
    });
  }, [filteredAssets, transactions, history.prices, fxAt, range, live.quotes]);

  const first = series[0];
  const last = series[series.length - 1];
  // Rendimiento del periodo: cambio de valor descontando aportaciones/retiradas.
  const periodGain = first && last ? last.value - first.value - (last.invested - first.invested) : 0;
  const periodBase = first ? first.value + Math.max(0, (last?.invested ?? 0) - first.invested) : 0;
  const hasUndated = (transactions ?? []).some((t) => t.undated);

  if (!loaded) return <Skeleton className="h-96 w-full rounded-3xl" />;
  if ((assets ?? []).length === 0) return <EmptyPortfolio />;

  return (
    <div className="space-y-5">
      {presentTypes.size > 1 && (
        <div className="flex justify-end">
          <Segmented
            size="md"
            label="Filtrar por tipo de activo"
            value={type}
            onChange={setType}
            options={TYPE_OPTIONS.filter((o) => o.value === "all" || presentTypes.has(o.value))}
          />
        </div>
      )}

      <HeroCard totals={valuation.totals} loading={live.isLoading} />
      <QuoteStatus live={live} hasAssets />

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card p-4 sm:p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Evolución</h2>
              {first && last && (
                <p className="tabular mt-0.5 text-sm">
                  <span className={`font-semibold ${signClass(periodGain)}`}>
                    {money(periodGain, undefined, { sign: true })}
                    {periodBase > 0 ? ` (${pct(periodGain / periodBase)})` : ""}
                  </span>{" "}
                  <span className="text-muted">en el periodo</span>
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
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span className="flex items-center gap-1.5">
                  <span className="h-1 w-4 rounded-full bg-[var(--chart-value)]" /> Valor
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-0 w-4 border-t-2 border-dashed border-[var(--chart-invested)]" /> Invertido
                </span>
                {hasUndated && <span>Posiciones sin fecha: como si las tuvieras desde el inicio del rango</span>}
              </div>
            </>
          ) : (
            <p className="py-16 text-center text-sm text-muted">Aún no hay suficiente historia para este rango.</p>
          )}
          {history.errors.length > 0 && (
            <div className="mt-3">
              <Notice>Falta el histórico de {history.errors.length} activo(s); esos días se valoran a precio medio.</Notice>
            </div>
          )}
        </section>
        <AllocationChart rows={valuation.rows} />
      </div>

      <PositionsTable rows={valuation.rows} quotesLoading={live.isLoading} errors={live.errors} />
      <TaxSummary rows={valuation.rows} />
    </div>
  );
}
