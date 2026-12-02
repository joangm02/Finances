"use client";

import Dexie, { type Table } from "dexie";
import type { Asset, Transaction } from "./types";

/**
 * Persistencia local: IndexedDB del navegador (vía Dexie).
 * Los datos de la cartera nunca se envían al servidor; solo se piden
 * cotizaciones por símbolo.
 */
class FinancesDB extends Dexie {
  assets!: Table<Asset, string>;
  transactions!: Table<Transaction, string>;

  constructor() {
    super("finances");
    this.version(1).stores({
      assets: "id, provider, type, createdAt",
      transactions: "id, assetId, date",
    });
  }
}

export const db = new FinancesDB();
