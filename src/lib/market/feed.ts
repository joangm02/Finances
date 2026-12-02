import { BASE_PATH } from "../config";
import type { PricePoint } from "../types";
import { fetchJson } from "./http";
import { MIC_TO_YAHOO } from "./symbols";
import type { History, Quote, SearchResult } from "./types";

/**
 * Precios de acciones, ETFs y tipos de cambio publicados por la GitHub Action
 * (scripts/fetch-prices.mjs) como JSON estáticos junto a la web.
 */
export interface FeedQuote {
  symbol: string;
  name: string;
  currency: string;
  price: number;
  changePct: number | null;
  asOf: string;
  /** El último intento de actualizar falló y se reutilizó el dato anterior. */
  stale?: boolean;
  /** Mercado del precio actual si no es el de Yahoo (p. ej. "Tradegate"). */
  venue?: string;
}

export interface FeedIndex {
  updatedAt: string;
  baseCurrency: string;
  quotes: Record<string, FeedQuote>;
  errors: Record<string, string>;
}

const FEED = `${BASE_PATH}/prices`;

/** Mismo criterio que el script: USDEUR=X → USDEUR_X.json */
export const feedFileName = (s: string) => `${s.replace(/[^A-Za-z0-9._-]/g, "_")}.json`;

export function loadFeedIndex(): Promise<FeedIndex> {
  // Cache-busting por bloques de 5 min: GitHub Pages cachea ~10 min por defecto.
  return fetchJson<FeedIndex>(`${FEED}/index.json?t=${Math.floor(Date.now() / 300_000)}`, { retries: 1 });
}

export function feedQuoteToQuote(q: FeedQuote): Quote {
  return {
    key: `yahoo:${q.symbol}`,
    price: q.price,
    currency: q.currency,
    changePct: q.changePct,
    name: q.name,
    asOf: q.asOf,
    stale: q.stale,
    venue: q.venue,
  };
}

export async function loadFeedHistory(symbol: string): Promise<History> {
  const h = await fetchJson<{ symbol: string; currency: string; points: [string, number][] }>(
    `${FEED}/history/${feedFileName(symbol)}`,
    { retries: 1 },
  );
  const points: PricePoint[] = h.points.map(([date, close]) => ({ date, close }));
  return { key: `yahoo:${symbol}`, currency: h.currency, points };
}

/** Nombre de la bolsa a partir del sufijo de Yahoo (.DE → Xetra; sin sufijo → EE. UU.). */
export function exchangeLabel(symbol: string): string {
  const dot = symbol.lastIndexOf(".");
  if (dot < 0) return "EE. UU.";
  const suffix = symbol.slice(dot);
  return Object.values(MIC_TO_YAHOO).find((e) => e.suffix === suffix)?.label ?? suffix.slice(1);
}

/** Minúsculas y sin tildes: "Telefonica" encuentra "Telefónica". */
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Nombres comerciales que no aparecen en el nombre oficial. */
const ALIASES: Record<string, string> = {
  "ITX.MC": "Inditex Zara",
  "BBVA.MC": "BBVA",
  "ACS.MC": "ACS",
  "MC.PA": "LVMH",
  "IAG.MC": "Iberia British Airways",
  "RED.MC": "Red Electrica REE",
  "ANA.MC": "Acciona",
  "OR.PA": "L'Oreal",
  "GOOGL": "Google",
  "META": "Facebook",
};

/** Busca entre los tickers publicados (por símbolo o nombre). */
export function searchFeed(index: FeedIndex, q: string): SearchResult[] {
  const needle = fold(q);
  return Object.values(index.quotes)
    .filter((x) => !x.symbol.endsWith("=X"))
    .filter((x) => fold(`${x.symbol} ${x.name} ${ALIASES[x.symbol] ?? ""}`).includes(needle))
    .sort((a, b) => Number(!fold(a.symbol).startsWith(needle)) - Number(!fold(b.symbol).startsWith(needle)))
    .slice(0, 6)
    .map((x) => ({
      provider: "yahoo" as const,
      providerId: x.symbol,
      symbol: x.symbol.split(".")[0] ?? x.symbol,
      name: x.name,
      type: /\b(ETF|UCITS|Index|Fund)\b/i.test(x.name) ? ("etf" as const) : ("stock" as const),
      currency: x.currency,
      exchange: exchangeLabel(x.symbol),
      price: x.price,
      inFeed: true,
    }));
}
