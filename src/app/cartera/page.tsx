"use client";

import { useState } from "react";
import Link from "next/link";
import { AddAssetDialog } from "@/components/AddAssetDialog";
import { EmptyPortfolio } from "@/components/EmptyPortfolio";
import { PositionsTable } from "@/components/PositionsTable";
import { QuoteStatus } from "@/components/QuoteStatus";
import { Skeleton } from "@/components/ui";
import { usePortfolio } from "@/lib/client/hooks";

export default function CarteraPage() {
  const { valuation, live, loaded } = usePortfolio();
  const [adding, setAdding] = useState(false);
  const rows = valuation?.rows ?? [];
  const closed = rows.filter((r) => r.quantity === 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Cartera</h1>
          <p className="text-sm text-muted">Tus activos y movimientos. Pulsa uno para ver el detalle o editarlo.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
          + Añadir activo
        </button>
      </div>

      <QuoteStatus live={live} hasAssets={rows.length > 0} />

      {!loaded ? (
        <Skeleton className="h-40 w-full" />
      ) : rows.length === 0 ? (
        <EmptyPortfolio onAdd={() => setAdding(true)} />
      ) : (
        <>
          <PositionsTable rows={rows} quotesLoading={live.isLoading} errors={live.errors} />
          {closed.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted">Posiciones cerradas ({closed.length})</summary>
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
        </>
      )}

      <AddAssetDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
