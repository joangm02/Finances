"use client";

import { useMemo, useState } from "react";
import { money, qty, shortDate, signClass } from "@/lib/format";
import type { PositionValuation, RealizedSale } from "@/lib/portfolio";
import type { Asset } from "@/lib/types";
import { AssetAvatar } from "./AssetAvatar";
import { IconChevronRight } from "./icons";
import { Segmented } from "./ui";

type Sale = RealizedSale & { asset: Asset };

/**
 * Ganancias y pérdidas patrimoniales por año, calculadas con FIFO como en la
 * declaración de la renta (art. 37.2 de la Ley del IRPF).
 */
export function TaxSummary({ rows }: { rows: PositionValuation[] }) {
  const sales = useMemo<Sale[]>(
    () =>
      rows
        .flatMap((r) => r.sales.map((s) => ({ ...s, asset: r.asset })))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [rows],
  );
  const years = useMemo(() => [...new Set(sales.map((s) => s.date.slice(0, 4)))].sort().reverse(), [sales]);
  const [picked, setPicked] = useState<string | null>(null);
  const year = picked && years.includes(picked) ? picked : years[0];
  if (!year) return null;

  const list = sales.filter((s) => s.date.startsWith(year));
  const gains = list.reduce((a, s) => a + Math.max(0, s.gainBase), 0);
  const losses = list.reduce((a, s) => a + Math.min(0, s.gainBase), 0);
  const net = gains + losses;

  return (
    <section className="card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold">Plusvalías realizadas · IRPF</h2>
          <p className="text-xs text-muted">Ventas calculadas por FIFO, como en la declaración de la renta</p>
        </div>
        {years.length > 1 && (
          <Segmented
            label="Ejercicio"
            value={year}
            onChange={setPicked}
            options={years.slice(0, 4).map((y) => ({ value: y, label: y }))}
          />
        )}
      </div>

      <dl className="tabular grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-surface-2 px-2 py-2.5">
          <dt className="text-[11px] text-muted">Ganancias</dt>
          <dd className="font-bold text-gain">{money(gains)}</dd>
        </div>
        <div className="rounded-2xl bg-surface-2 px-2 py-2.5">
          <dt className="text-[11px] text-muted">Pérdidas</dt>
          <dd className="font-bold text-loss">{money(losses)}</dd>
        </div>
        <div className="rounded-2xl bg-surface-2 px-2 py-2.5">
          <dt className="text-[11px] text-muted">Neto {year}</dt>
          <dd className={`font-bold ${signClass(net)}`}>{money(net, undefined, { sign: true })}</dd>
        </div>
      </dl>

      <details className="group mt-3">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-muted hover:text-text">
          <IconChevronRight width={14} height={14} className="transition group-open:rotate-90" />
          {list.length} {list.length === 1 ? "venta" : "ventas"} en {year}
        </summary>
        <ul className="tabular mt-2 divide-y divide-border text-sm">
          {list.map((s) => (
            <li key={s.txId} className="flex items-center gap-3 py-2.5">
              <AssetAvatar symbol={s.asset.symbol} logo={s.asset.logo} type={s.asset.type} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {s.asset.symbol} <span className="font-normal text-muted">· {qty(s.quantity)}</span>
                </p>
                <p className="truncate text-[11px] text-muted">
                  {shortDate(s.date)} · transmisión {money(s.proceedsBase)} · adquisición {money(s.costBase)}
                </p>
              </div>
              <span className={`font-bold ${signClass(s.gainBase)}`}>{money(s.gainBase, undefined, { sign: true })}</span>
            </li>
          ))}
        </ul>
      </details>

      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        Importes en euros con el cambio de cada fecha; las comisiones de compra suman al coste y las de venta lo
        restan. Las posiciones sin fecha cuentan como las compras más antiguas. No aplica la regla de los dos
        meses para pérdidas ni incluye dividendos. Orientativo: contrástalo con el informe fiscal de Revolut.
      </p>
    </section>
  );
}
