"use client";

import { db } from "./db";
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

export async function createAsset(input: AssetInput, firstTxs: TransactionInput[] = []): Promise<Asset> {
  const asset: Asset = { ...input, id: uid(), createdAt: now() };
  await db.transaction("rw", db.assets, db.transactions, async () => {
    await db.assets.add(asset);
    await db.transactions.bulkAdd(firstTxs.map((t) => toTransaction(asset.id, t)));
  });
  return asset;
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

export async function addTransaction(assetId: string, input: TransactionInput): Promise<void> {
  await db.transactions.add(toTransaction(assetId, input));
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<void> {
  await db.transactions.update(id, { ...input, note: input.note || undefined });
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.delete(id);
}

function toTransaction(assetId: string, t: TransactionInput): Transaction {
  return { ...t, note: t.note || undefined, id: uid(), assetId, createdAt: now() };
}
