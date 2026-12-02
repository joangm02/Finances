import { cached } from "./cache";
import { coingeckoHistory, coingeckoQuotes, coingeckoSearch } from "./coingecko";
import { searchSymbols } from "./symbols";
import { feedQuoteToQuote, loadFeedHistory, loadFeedIndex, searchFeed, type FeedIndex } from "./feed";
import { parseKey, type History, type Quote, type SearchResult } from "./types";
import { BASE_CURRENCY, fxSymbol } from "../types";

/**
 * Punto único de acceso a datos de mercado (se ejecuta en el navegador):
 * - yahoo:*      → feed estático publicado por la GitHub Action (acciones, ETFs, divisas).
 * - coingecko:*  → API de CoinGecko en directo (cripto).
 */
const QUOTE_TTL = 60;
const FEED_TTL = 5 * 60;
const HISTORY_TTL = 6 * 60 * 60;

export const NOT_IN_FEED = "Sin precios todavía: añade el ticker a data/tickers.json";

export function getFeedIndex(): Promise<FeedIndex> {
  return cached("feed:index", FEED_TTL, loadFeedIndex);
}

/** EUR por unidad de `currency` según el último feed publicado (undefined si no está). */
export async function getFxRate(currency: string): Promise<number | undefined> {
  if (currency.toUpperCase() === BASE_CURRENCY) return 1;
  const index = await getFeedIndex();
  return index.quotes[fxSymbol(currency.toUpperCase())]?.price;
}

export async function getQuotes(keys: string[]): Promise<{
  quotes: Record<string, Quote>;
  errors: Record<string, string>;
  feedUpdatedAt?: string;
}> {
  const quotes: Record<string, Quote> = {};
  const errors: Record<string, string> = {};
  const yahoo: string[] = [];
  const crypto: string[] = [];
  for (const key of keys) {
    const k = parseKey(key);
    if (!k) errors[key] = "Clave no válida";
    else if (k.provider === "yahoo") yahoo.push(k.id);
    else crypto.push(k.id);
  }

  let feedUpdatedAt: string | undefined;
  await Promise.all([
    (async () => {
      if (!yahoo.length) return;
      try {
        const index = await getFeedIndex();
        feedUpdatedAt = index.updatedAt;
        for (const s of yahoo) {
          const q = index.quotes[s];
          if (q) quotes[`yahoo:${s}`] = feedQuoteToQuote(q);
          else errors[`yahoo:${s}`] = index.errors[s] ? `Error al descargar: ${index.errors[s]}` : NOT_IN_FEED;
        }
      } catch (e) {
        for (const s of yahoo) errors[`yahoo:${s}`] = message(e);
      }
    })(),
    (async () => {
      if (!crypto.length) return;
      const ids = [...new Set(crypto)].sort();
      try {
        const res = await cached(`q:coingecko:${ids.join(",")}`, QUOTE_TTL, () => coingeckoQuotes(ids));
        for (const id of ids) {
          const q = res[id];
          if (q) quotes[`coingecko:${id}`] = q;
          else errors[`coingecko:${id}`] = "Moneda no encontrada";
        }
      } catch (e) {
        for (const id of ids) errors[`coingecko:${id}`] = message(e);
      }
    })(),
  ]);
  return { quotes, errors, feedUpdatedAt };
}

export async function getHistory(key: string, from: string): Promise<History> {
  const k = parseKey(key);
  if (!k) throw new Error("Clave no válida");
  if (k.provider === "yahoo") {
    // El feed trae el histórico completo; se filtra en el cliente.
    return cached(`h:${key}`, FEED_TTL, () => loadFeedHistory(k.id));
  }
  return cached(`h:${key}:${from}`, HISTORY_TTL, () => coingeckoHistory(k.id, from), { persist: true });
}

/**
 * Búsqueda combinada:
 * 1. tickers con precios publicados (instantáneo),
 * 2. códigos de acciones/ETFs en cualquier bolsa (Twelve Data → símbolo de Yahoo),
 * 3. cripto (CoinGecko).
 * Los resultados que ya tienen precios en el feed se marcan con `inFeed` y `price`.
 */
export async function search(q: string): Promise<SearchResult[]> {
  const term = q.trim();
  const [feed, symbols, crypto] = await Promise.allSettled([
    getFeedIndex(),
    cached(`s:td2:${term.toUpperCase()}`, 24 * 3600, () => searchSymbols(term), { persist: true }),
    cached(`s:cg2:${term.toLowerCase()}`, 3600, () => coingeckoSearch(term)),
  ]);
  const index = feed.status === "fulfilled" ? feed.value : undefined;
  const out: SearchResult[] = [];
  const seen = new Set<string>();
  const push = (r: SearchResult) => {
    const k = `${r.provider}:${r.providerId}`;
    if (seen.has(k)) return;
    seen.add(k);
    const fq = r.provider === "yahoo" ? index?.quotes[r.providerId] : undefined;
    out.push(fq ? { ...r, inFeed: true, price: fq.price, currency: fq.currency } : r);
  };
  if (index) searchFeed(index, term).forEach(push);
  if (symbols.status === "fulfilled") symbols.value.forEach(push);
  if (crypto.status === "fulfilled") crypto.value.slice(0, 5).forEach(push);
  if (out.length === 0 && [feed, symbols, crypto].every((r) => r.status === "rejected")) {
    throw (crypto as PromiseRejectedResult).reason;
  }
  return out;
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : "Error desconocido";
}
