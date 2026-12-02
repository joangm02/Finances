/** Divisa en la que se muestra el patrimonio total. */
export const BASE_CURRENCY = "EUR";

import type { MonthlyPlan } from "./purchases";

export type AssetType = "stock" | "etf" | "crypto";
export type Provider = "yahoo" | "coingecko";

export const ASSET_TYPE_LABEL: Record<AssetType, string> = {
  stock: "Acción",
  etf: "ETF",
  crypto: "Cripto",
};

/** Un activo de la cartera. Las cantidades y precios viven en sus movimientos. */
export interface Asset {
  id: string;
  provider: Provider;
  /** Identificador en el proveedor: símbolo de Yahoo (p. ej. "VWCE.DE") o id de CoinGecko (p. ej. "bitcoin"). */
  providerId: string;
  /** Ticker que se muestra (p. ej. "VWCE", "BTC"). */
  symbol: string;
  name: string;
  type: AssetType;
  /** Divisa en la que cotiza el activo y en la que se expresan los precios de sus movimientos. */
  currency: string;
  isin?: string;
  /** Logo (las cripto lo traen de CoinGecko). */
  logo?: string;
  /** Plan de inversión mensual: sus compras se calculan con el precio de cada fecha. */
  plan?: MonthlyPlan;
  createdAt: string;
}

export type Side = "buy" | "sell";

/**
 * Un movimiento (compra o venta). El modo "cantidad + precio medio" se guarda
 * como una única compra, así que ambos modos usan el mismo modelo.
 */
export interface Transaction {
  id: string;
  assetId: string;
  side: Side;
  /** Fecha del movimiento, formato YYYY-MM-DD. */
  date: string;
  quantity: number;
  /** Precio por unidad, en la divisa del activo. */
  price: number;
  /** Comisiones, en la divisa del activo. */
  fee: number;
  note?: string;
  /**
   * Alta rápida (cantidad + precio medio) sin fecha de compra. En la gráfica de
   * evolución se trata como si la posición se tuviera desde el inicio del rango.
   */
  undated?: boolean;
  /**
   * EUR por unidad de la divisa del activo, fijado cuando el precio medio se dio en euros
   * (p. ej. una acción en USD comprada con euros). Si existe, sustituye al cambio del día.
   */
  fxRate?: number;
  /** Compra generada por el plan mensual del activo (se recalcula al cambiar el plan). */
  fromPlan?: boolean;
  createdAt: string;
}

/** Punto de una serie temporal diaria. */
export interface PricePoint {
  date: string;
  close: number;
}

/** Clave única de un activo en el proveedor de datos de mercado. */
export function marketKey(a: Pick<Asset, "provider" | "providerId">): string {
  return `${a.provider}:${a.providerId}`;
}

/** Símbolo de Yahoo para el tipo de cambio de `currency` a la divisa base. */
export function fxSymbol(currency: string): string {
  return `${currency}${BASE_CURRENCY}=X`;
}
