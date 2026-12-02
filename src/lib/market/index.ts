import { cached } from "./cache";
import { coingeckoHistory, coingeckoQuotes, coingeckoSearch } from "./coingecko";
import { feedQuoteToQuote, loadFeedHistory, loadFeedIndex, searchFeed, type FeedIndex } from "./feed";
import { parseKey, type History, type Quote, type SearchResult } from "./types";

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

export async function search(q: string): Promise<SearchResult[]> {
  const [feed, crypto] = await Promise.allSettled([
    getFeedIndex().then((i) => searchFeed(i, q)),
    cached(`s:${q.toLowerCase()}`, 3600, () => coingeckoSearch(q)),
  ]);
  const out = [...(feed.status === "fulfilled" ? feed.value : []), ...(crypto.status === "fulfilled" ? crypto.value : [])];
  if (out.length === 0 && feed.status === "rejected" && crypto.status === "rejected") throw crypto.reason;
  return out;
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : "Error desconocido";
}
