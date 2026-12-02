import { BASE_CURRENCY, type Asset, type Transaction } from "./types";

/** Tipo de cambio de `currency` a la divisa base en una fecha (1 si ya es la base). */
export type FxAt = (currency: string, date: string) => number;

export const identityFx: FxAt = () => 1;

const EPS = 1e-9;

/** Lote de compra pendiente de vender (método FIFO). */
export interface Lot {
  date: string;
  quantity: number;
  /** Coste del lote en la divisa del activo (incluye comisión de compra). */
  cost: number;
  /** Coste del lote en divisa base, con el cambio del día de compra. */
  costBase: number;
}

/** Venta con su ganancia o pérdida patrimonial (FIFO, en divisa base). */
export interface RealizedSale {
  /** Movimiento de venta que la origina. */
  txId: string;
  date: string;
  quantity: number;
  /** Importe de la venta menos comisiones. */
  proceedsBase: number;
  /** Coste de adquisición de los lotes vendidos. */
  costBase: number;
  gainBase: number;
}

/**
 * Estado acumulado de una posición con el método **FIFO** (lo primero que se compra es lo
 * primero que se vende), que es el que exige Hacienda en el IRPF para valores homogéneos.
 */
export interface PositionState {
  quantity: number;
  /** Coste de las unidades en cartera (lotes restantes), en la divisa del activo. */
  cost: number;
  /** Coste de los lotes restantes en divisa base, con el cambio de cada fecha de compra. */
  costBase: number;
  /** Plusvalía o minusvalía realizada en ventas, en divisa base. */
  realizedBase: number;
  lots: Lot[];
  sales: RealizedSale[];
}

export const emptyState = (): PositionState => ({ quantity: 0, cost: 0, costBase: 0, realizedBase: 0, lots: [], sales: [] });

/** Fecha a efectos de orden y de la gráfica: las altas rápidas sin fecha van "desde siempre". */
export const UNDATED = "0000-01-01";
export function effectiveDate(tx: Transaction): string {
  return tx.undated ? UNDATED : tx.date;
}

/** Orden estable de movimientos: por fecha y, en el mismo día, por orden de alta. */
export function sortTransactions(txs: Transaction[]): Transaction[] {
  return [...txs].sort(
    (a, b) => effectiveDate(a).localeCompare(effectiveDate(b)) || a.createdAt.localeCompare(b.createdAt),
  );
}

/** Aplica un movimiento al estado (muta y devuelve `s`). Las ventas por encima de lo disponible se limitan. */
export function applyTransaction(s: PositionState, tx: Transaction, fx: number): PositionState {
  if (tx.side === "buy") {
    const gross = tx.quantity * tx.price + tx.fee;
    s.lots.push({ date: tx.date, quantity: tx.quantity, cost: gross, costBase: gross * fx });
    s.quantity += tx.quantity;
    s.cost += gross;
    s.costBase += gross * fx;
    return s;
  }
  if (s.quantity <= EPS) return s;
  const sold = Math.min(tx.quantity, s.quantity);
  // La comisión se reparte en proporción si la venta se ha limitado.
  const fee = tx.fee * (sold / tx.quantity);
  const proceedsBase = (sold * tx.price - fee) * fx;

  // FIFO: se consumen primero los lotes más antiguos.
  let left = sold;
  let cost = 0;
  let costBase = 0;
  while (left > EPS && s.lots.length) {
    const lot = s.lots[0]!;
    const take = Math.min(lot.quantity, left);
    const f = take / lot.quantity;
    cost += lot.cost * f;
    costBase += lot.costBase * f;
    lot.cost -= lot.cost * f;
    lot.costBase -= lot.costBase * f;
    lot.quantity -= take;
    left -= take;
    if (lot.quantity <= EPS) s.lots.shift();
  }

  s.sales.push({ txId: tx.id, date: tx.date, quantity: sold, proceedsBase, costBase, gainBase: proceedsBase - costBase });
  s.realizedBase += proceedsBase - costBase;
  s.cost -= cost;
  s.costBase -= costBase;
  s.quantity -= sold;
  if (s.quantity <= EPS) {
    s.quantity = 0;
    s.cost = 0;
    s.costBase = 0;
    s.lots = [];
  }
  return s;
}

export interface PositionStats extends PositionState {
  assetId: string;
  /** Precio medio de compra de las unidades en cartera, en la divisa del activo. */
  avgPrice: number;
  firstDate: string | null;
  transactionCount: number;
}

export function computePosition(asset: Asset, txs: Transaction[], fxAt: FxAt = identityFx): PositionStats {
  const sorted = sortTransactions(txs.filter((t) => t.assetId === asset.id));
  const s = emptyState();
  for (const tx of sorted) applyTransaction(s, tx, tx.fxRate ?? fxAt(asset.currency, tx.date));
  return {
    ...s,
    assetId: asset.id,
    avgPrice: s.quantity > 0 ? s.cost / s.quantity : 0,
    firstDate: sorted[0]?.date ?? null,
    transactionCount: sorted.length,
  };
}

/** Cotización actual de un activo, en su divisa, más el tipo de cambio actual a la base. */
export interface LiveQuote {
  price: number;
  fx: number;
  /** Variación diaria en %, si el proveedor la da. */
  changePct?: number | null;
  /** Mercado del precio (p. ej. "Tradegate"). */
  venue?: string;
}

export interface PositionValuation extends PositionStats {
  asset: Asset;
  price: number | null;
  /** Valor de mercado en divisa base. Si falta cotización, se usa el coste base. */
  valueBase: number;
  unrealizedBase: number;
  unrealizedPct: number;
  /** Variación de hoy en divisa base. */
  dayChangeBase: number;
  /** Peso sobre el valor total de la cartera (0–1). */
  weight: number;
  hasQuote: boolean;
}

export interface PortfolioTotals {
  valueBase: number;
  costBase: number;
  unrealizedBase: number;
  unrealizedPct: number;
  realizedBase: number;
  dayChangeBase: number;
  dayChangePct: number;
  missingQuotes: number;
}

export function valuePortfolio(
  assets: Asset[],
  txs: Transaction[],
  quotes: Record<string, LiveQuote | undefined>,
  fxAt: FxAt = identityFx,
): { rows: PositionValuation[]; totals: PortfolioTotals } {
  const rows: PositionValuation[] = assets.map((asset) => {
    const stats = computePosition(asset, txs, fxAt);
    const q = quotes[asset.id];
    const hasQuote = q != null && Number.isFinite(q.price);
    const valueBase = hasQuote ? stats.quantity * q.price * q.fx : stats.costBase;
    const unrealizedBase = valueBase - stats.costBase;
    const changePct = hasQuote ? (q.changePct ?? 0) : 0;
    // Valor de ayer = valor hoy / (1 + variación).
    const dayChangeBase = changePct ? valueBase - valueBase / (1 + changePct / 100) : 0;
    return {
      ...stats,
      asset,
      price: hasQuote ? q.price : null,
      valueBase,
      unrealizedBase,
      unrealizedPct: stats.costBase > 0 ? unrealizedBase / stats.costBase : 0,
      dayChangeBase,
      weight: 0,
      hasQuote,
    };
  });

  const valueBase = sum(rows.map((r) => r.valueBase));
  for (const r of rows) r.weight = valueBase > 0 ? r.valueBase / valueBase : 0;
  const costBase = sum(rows.map((r) => r.costBase));
  const unrealizedBase = valueBase - costBase;
  const dayChangeBase = sum(rows.map((r) => r.dayChangeBase));
  const prevValue = valueBase - dayChangeBase;

  return {
    rows,
    totals: {
      valueBase,
      costBase,
      unrealizedBase,
      unrealizedPct: costBase > 0 ? unrealizedBase / costBase : 0,
      realizedBase: sum(rows.map((r) => r.realizedBase)),
      dayChangeBase,
      dayChangePct: prevValue > 0 ? dayChangeBase / prevValue : 0,
      missingQuotes: rows.filter((r) => r.quantity > 0 && !r.hasQuote).length,
    },
  };
}

export function isBase(currency: string): boolean {
  return currency.toUpperCase() === BASE_CURRENCY;
}

function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}
