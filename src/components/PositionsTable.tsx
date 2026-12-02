"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { money, pct, price, qty } from "@/lib/format";
import type { PositionValuation } from "@/lib/portfolio";
import { AssetAvatar } from "./AssetAvatar";
import { IconChevronRight } from "./icons";
import { ChangePill, Segmented, Skeleton } from "./ui";

type SortKey = "value" | "pl" | "day";

/** Lista de posiciones: avatar, nombre, valor y rentabilidad. Igual en móvil y escritorio. */
export function PositionsTable({
  rows,
  quotesLoading,
  errors = {},
}: {
  rows: PositionValuation[];
  quotesLoading?: boolean;
  errors?: Record<string, string>;
}) {
  const [sort, setSort] = useState<SortKey>("value");
  const sorted = useMemo(() => {
    const open = rows.filter((r) => r.quantity > 0);
    const key = (r: PositionValuation) =>
      sort === "value" ? r.valueBase : sort === "pl" ? r.unrealizedPct : (r.dayChangeBase / (r.valueBase || 1));
    return [...open].sort((a, b) => key(b) - key(a));
  }, [rows, sort]);

  if (sorted.length === 0) return null;

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="text-sm font-bold">Posiciones</h2>
        <Segmented
          label="Ordenar por"
          value={sort}
          onChange={setSort}
          options={[
            { value: "value", label: "Valor" },
            { value: "pl", label: "Rentab." },
            { value: "day", label: "Hoy" },
          ]}
        />
      </div>
      <ul className="divide-y divide-border">
        {sorted.map((r) => (
          <li key={r.asset.id}>
            <Link
              href={`/cartera/activo?id=${r.asset.id}`}
              className="group flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2"
            >
              <AssetAvatar symbol={r.asset.symbol} logo={r.asset.logo} type={r.asset.type} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate font-semibold">
                  {r.asset.symbol}
                  <span className="hidden truncate text-xs font-normal text-muted sm:inline">{r.asset.name}</span>
                </p>
                <p className="tabular truncate text-xs text-muted">
                  {qty(r.quantity)} · medio {price(r.avgPrice, r.asset.currency)} ·{" "}
                  {r.price != null ? (
                    <>ahora {price(r.price, r.asset.currency)}</>
                  ) : quotesLoading ? (
                    <Skeleton className="inline-block h-3 w-12 align-middle" />
                  ) : (
                    <span title={errors[r.asset.id]}>sin precio</span>
                  )}
                </p>
                <div className="mt-1.5 hidden h-1 w-full max-w-48 overflow-hidden rounded-full bg-surface-2 sm:block">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-accent to-accent-2"
                    style={{ width: `${Math.max(2, r.weight * 100)}%` }}
                  />
                </div>
              </div>
              <div className="tabular shrink-0 text-right">
                <p className="font-bold">{money(r.valueBase)}</p>
                <div className="mt-0.5 flex items-center justify-end gap-1.5">
                  <span className="hidden text-xs text-muted sm:inline">
                    {money(r.unrealizedBase, undefined, { sign: true })}
                  </span>
                  <ChangePill x={r.unrealizedPct} />
                </div>
              </div>
              <span className="hidden text-xs text-muted md:block">{pct(r.weight, { sign: false })}</span>
              <IconChevronRight width={16} height={16} className="hidden text-muted transition group-hover:translate-x-0.5 sm:block" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
