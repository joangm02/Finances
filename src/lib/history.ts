import { addDays, eachDay } from "./dates";
import { applyTransaction, effectiveDate, emptyState, sortTransactions, type FxAt } from "./portfolio";
import { makeLookup } from "./series";
import type { Asset, PricePoint, Transaction } from "./types";

export interface WealthPoint {
  date: string;
  /** Valor de mercado de la cartera ese día, en divisa base. */
  value: number;
  /** Capital invertido (coste base de lo que había en cartera) ese día, en divisa base. */
  invested: number;
}

export interface WealthSeriesInput {
  assets: Asset[];
  transactions: Transaction[];
  /** Cierres diarios por id de activo, en la divisa del activo, ordenados por fecha. */
  prices: Record<string, PricePoint[] | undefined>;
  fxAt: FxAt;
  from: string;
  to: string;
  /** Precio actual por id de activo; sustituye al cierre del último día. */
  latest?: Record<string, number | undefined>;
}

/**
 * Primera fecha a dibujar. Si hay altas sin fecha, la gráfica puede ir hasta
 * `undatedLookbackDays` atrás (se valoran como si se tuvieran desde entonces).
 */
export function earliestDate(transactions: Transaction[], today: string, undatedLookbackDays = 3 * 365): string | null {
  if (transactions.length === 0) return null;
  let earliest = today;
  for (const t of transactions) {
    const d = t.undated ? addDays(today, -undatedLookbackDays) : t.date;
    if (d < earliest) earliest = d;
  }
  return earliest;
}

/**
 * Reconstruye día a día el valor de la cartera y el capital invertido.
 * Si un día no hay cotización (antes del primer cierre disponible), se usa
 * el precio del último movimiento del activo.
 */
export function buildWealthSeries(input: WealthSeriesInput): WealthPoint[] {
  const { assets, transactions, prices, fxAt, from, to, latest } = input;
  if (from > to) return [];

  const perAsset = assets.map((asset) => {
    const txs = sortTransactions(transactions.filter((t) => t.assetId === asset.id));
    return {
      asset,
      txs,
      next: 0,
      state: emptyState(),
      lastTxPrice: undefined as number | undefined,
      priceAt: makeLookup(prices[asset.id] ?? []),
    };
  });

  const out: WealthPoint[] = [];
  // Se procesan los movimientos anteriores a `from` antes del primer día.
  for (const date of eachDay(from, to)) {
    let value = 0;
    let invested = 0;
    for (const a of perAsset) {
      while (a.next < a.txs.length && effectiveDate(a.txs[a.next]!) <= date) {
        const tx = a.txs[a.next++]!;
        applyTransaction(a.state, tx, tx.fxRate ?? fxAt(a.asset.currency, tx.date));
        a.lastTxPrice = tx.price;
      }
      if (a.state.quantity <= 0) continue;
      const live = date === to ? latest?.[a.asset.id] : undefined;
      const price = live ?? a.priceAt(date) ?? a.lastTxPrice ?? 0;
      value += a.state.quantity * price * fxAt(a.asset.currency, date);
      invested += a.state.costBase;
    }
    out.push({ date, value, invested });
  }
  return out;
}
