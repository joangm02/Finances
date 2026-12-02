"use client";

import { today } from "./dates";
import { db } from "./db";
import { lastSynced, splitQuantity, type MonthlyPlan, type PlannedBuy } from "./purchases";
import type { AssetInput, TransactionInput } from "./schemas";
import type { Asset, Transaction } from "./types";

const now = () => new Date().toISOString();
/**
 * `crypto.randomUUID` solo existe en contextos seguros (HTTPS o localhost);
 * en http://IP-local (p. ej. probando desde el móvil) se genera con getRandomValues.
 */
const uid = (): string => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

export async function createAsset(
  input: AssetInput & { logo?: string; plan?: MonthlyPlan },
  firstTxs: (TransactionInput & { undated?: boolean; fxRate?: number })[] = [],
): Promise<Asset> {
  const asset: Asset = { ...input, id: uid(), createdAt: now() };
  await db.transaction("rw", db.assets, db.transactions, async () => {
    await db.assets.add(asset);
    await db.transactions.bulkAdd(firstTxs.map((t) => toTransaction(asset.id, t)));
  });
  return asset;
}

/** Movimientos de un plan mensual (compras al precio de cada fecha; el coste en EUR es el importe). */
export function planTransactions(buys: PlannedBuy[], currency: string) {
  return buys.map((b) => ({
    side: "buy" as const,
    date: b.date,
    quantity: b.quantity,
    price: b.price,
    fee: 0,
    fxRate: currency === "EUR" ? undefined : b.fx,
    fromPlan: true,
  }));
}

/**
 * Guarda el plan del activo y recalcula sus compras. Las compras y ventas añadidas a mano se
 * conservan, salvo que `replaceOthers` pida sustituirlas (p. ej. al pasar de precio medio a plan).
 */
export async function savePlan(
  asset: Pick<Asset, "id" | "currency">,
  plan: MonthlyPlan,
  buys: PlannedBuy[],
  { replaceOthers = false } = {},
): Promise<void> {
  const txs = planTransactions(buys, asset.currency).map((t) => toTransaction(asset.id, t));
  await db.transaction("rw", db.assets, db.transactions, async () => {
    await db.assets.update(asset.id, { plan: { ...plan, syncedUntil: lastSynced(buys) } });
    await db.transactions
      .where("assetId")
      .equals(asset.id)
      .filter((t) => replaceOthers || t.fromPlan === true)
      .delete();
    await db.transactions.bulkAdd(txs);
  });
}

/** Quita el plan mensual del activo (sus movimientos se mantienen). */
export async function clearPlan(id: string): Promise<void> {
  await db.assets.update(id, { plan: undefined });
}

export async function updateAsset(id: string, patch: Partial<AssetInput>): Promise<void> {
  await db.assets.update(id, patch);
}

/** Elimina el activo y todos sus movimientos. */
export async function deleteAsset(id: string): Promise<void> {
  await db.transaction("rw", db.assets, db.transactions, async () => {
    await db.transactions.where("assetId").equals(id).delete();
    await db.assets.delete(id);
  });
}

/** Borra toda la cartera de este dispositivo (activos y movimientos). No se puede deshacer. */
export async function deleteAll(): Promise<void> {
  await db.transaction("rw", db.assets, db.transactions, async () => {
    await db.transactions.clear();
    await db.assets.clear();
  });
}

export async function addTransaction(assetId: string, input: TransactionInput): Promise<void> {
  await db.transactions.add(toTransaction(assetId, input));
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<void> {
  // Al editar a mano un movimiento, su fecha pasa a ser real y el precio va en la divisa del activo.
  await db.transactions.update(id, { ...input, note: input.note || undefined, undated: undefined, fxRate: undefined });
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.delete(id);
}

/**
 * Sustituye todos los movimientos del activo por una posición (cantidad + precio medio).
 * Con varias fechas, la cantidad se reparte a partes iguales entre ellas al precio medio;
 * sin fechas, queda como una compra sin fecha.
 */
export async function setPosition(
  assetId: string,
  p: { quantity: number; price: number; dates: string[]; fxRate?: number },
): Promise<void> {
  const dates = [...new Set(p.dates)].sort();
  const qs = splitQuantity(p.quantity, Math.max(dates.length, 1));
  const base = { side: "buy" as const, price: p.price, fee: 0, fxRate: p.fxRate };
  const txs = dates.length
    ? dates.map((date, i) => toTransaction(assetId, { ...base, quantity: qs[i]!, date, undated: false }))
    : [toTransaction(assetId, { ...base, quantity: p.quantity, date: today(), undated: true })];
  await db.transaction("rw", db.assets, db.transactions, async () => {
    await db.assets.update(assetId, { plan: undefined });
    await db.transactions.where("assetId").equals(assetId).delete();
    await db.transactions.bulkAdd(txs);
  });
}

function toTransaction(
  assetId: string,
  t: TransactionInput & { undated?: boolean; fxRate?: number; fromPlan?: boolean },
): Transaction {
  const tx: Transaction = { ...t, note: t.note || undefined, id: uid(), assetId, createdAt: now() };
  if (tx.fxRate == null) delete tx.fxRate;
  if (!tx.fromPlan) delete tx.fromPlan;
  return tx;
}
