import { money, pct } from "@/lib/format";
import type { PortfolioTotals } from "@/lib/portfolio";
import { IconTrend } from "./icons";
import { Skeleton } from "./ui";

/** Tarjeta principal: patrimonio total con variación de hoy y rentabilidad total. */
export function HeroCard({ totals, loading }: { totals: PortfolioTotals; loading?: boolean }) {
  const stats = [
    { label: "Invertido", value: money(totals.costBase) },
    { label: "Plusvalía", value: money(totals.unrealizedBase, undefined, { sign: true }) },
    { label: "Realizada", value: money(totals.realizedBase, undefined, { sign: true }) },
  ];
  return (
    <section className="hero-gradient relative overflow-hidden rounded-3xl p-5 text-white shadow-xl shadow-indigo-900/20 sm:p-7">
      <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
      <p className="text-sm font-medium text-white/75">Patrimonio total</p>
      {loading ? (
        <Skeleton className="mt-2 h-11 w-56 bg-white/20" />
      ) : (
        <p className="tabular mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl">{money(totals.valueBase)}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <HeroPill x={totals.dayChangePct}>
          {money(totals.dayChangeBase, undefined, { sign: true })} ({pct(totals.dayChangePct)}) hoy
        </HeroPill>
        <HeroPill x={totals.unrealizedPct}>{pct(totals.unrealizedPct)} total</HeroPill>
      </div>
      <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-white/15 pt-4">
        {stats.map((s) => (
          <div key={s.label} className="min-w-0">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-white/60">{s.label}</dt>
            <dd className="tabular truncate text-sm font-semibold sm:text-base">{s.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function HeroPill({ x, children }: { x: number; children: React.ReactNode }) {
  const down = x < -0.000001;
  const up = x > 0.000001;
  return (
    <span
      className={`pill tabular bg-white/15 px-2.5 py-1 text-white backdrop-blur ${down ? "ring-1 ring-rose-300/40" : up ? "ring-1 ring-emerald-300/40" : ""}`}
    >
      {(up || down) && <IconTrend down={down} />}
      {children}
    </span>
  );
}
