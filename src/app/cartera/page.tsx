"use client";

import Link from "next/link";
import { useAddAsset } from "@/components/AddAssetContext";
import { DeleteAllButton } from "@/components/DeleteAllButton";
import { EmptyPortfolio } from "@/components/EmptyPortfolio";
import { IconPlus } from "@/components/icons";
import { PositionsTable } from "@/components/PositionsTable";
import { QuoteStatus } from "@/components/QuoteStatus";
import { Skeleton } from "@/components/ui";
import { usePortfolio } from "@/lib/client/hooks";
import { money } from "@/lib/format";

export default function CarteraPage() {
  const { valuation, live, loaded } = usePortfolio();
  const add = useAddAsset();
  const rows = valuation?.rows ?? [];
  const closed = rows.filter((r) => r.quantity === 0);

  if (!loaded) return <Skeleton className="h-64 w-full rounded-3xl" />;
  if (rows.length === 0) return <EmptyPortfolio />;

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Cartera</h1>
          <p className="tabular text-sm text-muted">
            {rows.length - closed.length} activos · {money(valuation?.totals.valueBase ?? 0)}
          </p>
        </div>
        <button type="button" className="btn-primary hidden rounded-full sm:inline-flex" onClick={add}>
          <IconPlus width={16} height={16} /> Añadir
        </button>
      </div>

      <QuoteStatus live={live} hasAssets />
      <PositionsTable rows={rows} quotesLoading={live.isLoading} errors={live.errors} />

      {closed.length > 0 && (
        <details className="card px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold text-muted">Posiciones cerradas ({closed.length})</summary>
          <ul className="mt-2 space-y-1">
            {closed.map((r) => (
              <li key={r.asset.id}>
                <Link href={`/cartera/activo?id=${r.asset.id}`} className="text-accent hover:underline">
                  {r.asset.symbol} · {r.asset.name}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      <DeleteAllButton count={rows.length} />
    </div>
  );
}
