import { money, pct, signClass } from "@/lib/format";
import type { PortfolioTotals } from "@/lib/portfolio";
import { Skeleton } from "./ui";

export function SummaryCards({ totals, loading }: { totals: PortfolioTotals; loading?: boolean }) {
  const cards = [
    { label: "Patrimonio", value: money(totals.valueBase), big: true },
    { label: "Capital invertido", value: money(totals.costBase) },
    {
      label: "Plusvalía latente",
      value: money(totals.unrealizedBase, undefined, { sign: true }),
      sub: pct(totals.unrealizedPct),
      tone: totals.unrealizedBase,
    },
    {
      label: "Hoy",
      value: money(totals.dayChangeBase, undefined, { sign: true }),
      sub: pct(totals.dayChangePct),
      tone: totals.dayChangeBase,
    },
    {
      label: "Plusvalía realizada",
      value: money(totals.realizedBase, undefined, { sign: true }),
      tone: totals.realizedBase,
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {cards.map((c) => (
        <div key={c.label} className={`card px-4 py-3 ${c.big ? "col-span-2 lg:col-span-1" : ""}`}>
          <dt className="text-xs text-muted">{c.label}</dt>
          <dd className={`tabular mt-1 ${c.big ? "text-2xl" : "text-lg"} font-semibold ${c.tone != null ? signClass(c.tone) : ""}`}>
            {loading ? <Skeleton className="h-7 w-28" /> : c.value}
            {!loading && c.sub && <span className="ml-1.5 text-sm font-medium">{c.sub}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
