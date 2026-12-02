import type { AssetType, PricePoint, Provider } from "../types";

export interface Quote {
  key: string;
  price: number;
  currency: string;
  /** Variación respecto al cierre anterior, en %. */
  changePct: number | null;
  name?: string;
  /** Momento de la cotización (ISO). */
  asOf: string;
  /** El dato no se ha podido refrescar en la última actualización. */
  stale?: boolean;
  /** Mercado del precio (p. ej. "Tradegate", donde Revolut ejecuta los ETF). */
  venue?: string;
}

export interface History {
  key: string;
  currency: string;
  points: PricePoint[];
  /** Primera fecha que el proveedor puede dar (p. ej. CoinGecko gratis: 365 días). */
  availableFrom?: string;
}

export interface SearchResult {
  provider: Provider;
  providerId: string;
  symbol: string;
  name: string;
  type: AssetType;
  exchange?: string;
  /** Si el proveedor la conoce de antemano (cripto: siempre EUR). */
  currency?: string;
  logo?: string;
  /** Precio actual si ya está disponible (ticker en la lista de precios o cripto). */
  price?: number;
  /** Tiene precios publicados en el feed. */
  inFeed?: boolean;
}

export class MarketError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export function parseKey(key: string): { provider: Provider; id: string } | null {
  const i = key.indexOf(":");
  if (i < 0) return null;
  const provider = key.slice(0, i);
  const id = key.slice(i + 1);
  if ((provider !== "yahoo" && provider !== "coingecko") || !id) return null;
  return { provider, id };
}
