"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { money, pct, price, qty, signClass } from "@/lib/format";
import type { PositionValuation } from "@/lib/portfolio";
import { ASSET_TYPE_LABEL } from "@/lib/types";
import { Badge, Skeleton } from "./ui";

type SortKey = "value" | "pl" | "plPct" | "weight" | "day" | "name";

const columns: { key: SortKey; label: string; align?: "left" }[] = [
  { key: "name", label: "Activo", align: "left" },
  { key: "value", label: "Valor" },
  { key: "pl", label: "Plusvalía" },
  { key: "plPct", label: "Rent. %" },
  { key: "day", label: "Hoy" },
  { key: "weight", label: "Peso" },
];

function sortValue(r: PositionValuation, k: SortKey): number | string {
  switch (k) {
    case "name":
      return r.asset.symbol.toLowerCase();
    case "value":
      return r.valueBase;
    case "pl":
      return r.unrealizedBase;
    case "plPct":
      return r.unrealizedPct;
    case "day":
      return r.dayChangeBase;
    case "weight":
      return r.weight;
  }
}

export function PositionsTable({
  rows,
  quotesLoading,
  errors = {},
  showClosed = false,
}: {
  rows: PositionValuation[];
  quotesLoading?: boolean;
  errors?: Record<string, string>;
  showClosed?: boolean;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "value", dir: -1 });
  const sorted = useMemo(() => {
    const visible = showClosed ? rows : rows.filter((r) => r.quantity > 0);
    return [...visible].sort((a, b) => {
      const x = sortValue(a, sort.key);
      const y = sortValue(b, sort.key);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, sort, showClosed]);

  const toggle = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" ? 1 : -1 }));

  const priceCell = (r: PositionValuation) =>
    r.price != null ? (
      price(r.price, r.asset.currency)
    ) : quotesLoading ? (
      <Skeleton className="ml-auto h-4 w-16" />
    ) : (
      <span className="text-loss" title={errors[r.asset.id]}>
        Sin precio
      </span>
    );

  if (sorted.length === 0) return null;

  return (
    <>
      {/* Escritorio */}
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-xs text-muted">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={`px-3 py-2.5 font-medium ${c.align === "left" ? "text-left" : "text-right"}`}>
                  <button type="button" onClick={() => toggle(c.key)} className="hover:text-text">
                    {c.label}
                    {sort.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular divide-y divide-border">
            {sorted.map((r) => (
              <tr key={r.asset.id} className="hover:bg-surface-2">
                <td className="px-3 py-2.5">
                  <Link href={`/cartera/activo?id=${r.asset.id}`} className="block">
                    <span className="flex items-center gap-2 font-medium">
                      {r.asset.symbol} <Badge>{ASSET_TYPE_LABEL[r.asset.type]}</Badge>
                    </span>
                    <span className="block max-w-96 truncate text-xs text-muted">
                      {qty(r.quantity)} × {price(r.avgPrice, r.asset.currency)} medio · actual {priceCell(r)}
                    </span>
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-right">
                  {money(r.valueBase)}
                  <span className="block text-xs text-muted">coste {money(r.costBase)}</span>
                </td>
                <td className={`px-3 py-2.5 text-right ${signClass(r.unrealizedBase)}`}>
                  {money(r.unrealizedBase, undefined, { sign: true })}
                </td>
                <td className={`px-3 py-2.5 text-right ${signClass(r.unrealizedPct)}`}>{pct(r.unrealizedPct)}</td>
                <td className={`px-3 py-2.5 text-right ${signClass(r.dayChangeBase)}`}>
                  {r.hasQuote ? money(r.dayChangeBase, undefined, { sign: true }) : "—"}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <span className="inline-flex items-center gap-2">
                    <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-surface-2 lg:inline-block">
                      <span className="block h-full bg-accent" style={{ width: `${r.weight * 100}%` }} />
                    </span>
                    {pct(r.weight, { sign: false })}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Móvil */}
      <ul className="space-y-2 md:hidden">
        {sorted.map((r) => (
          <li key={r.asset.id}>
            <Link href={`/cartera/activo?id=${r.asset.id}`} className="card block p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium">
                    {r.asset.symbol} <Badge>{ASSET_TYPE_LABEL[r.asset.type]}</Badge>
                  </p>
                  <p className="truncate text-xs text-muted">{r.asset.name}</p>
                </div>
                <div className="tabular text-right">
                  <p className="font-medium">{money(r.valueBase)}</p>
                  <p className={`text-xs ${signClass(r.unrealizedBase)}`}>
                    {money(r.unrealizedBase, undefined, { sign: true })} · {pct(r.unrealizedPct)}
                  </p>
                </div>
              </div>
              <div className="tabular mt-2 flex justify-between text-xs text-muted">
                <span>
                  {qty(r.quantity)} × {price(r.avgPrice, r.asset.currency)}
                </span>
                <span>Actual {priceCell(r)}</span>
                <span>{pct(r.weight, { sign: false })}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
