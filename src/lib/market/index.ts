import { cached } from "./cache";
import { coingeckoHistory, coingeckoQuotes, coingeckoSearch } from "./coingecko";
import { env } from "./env";
import { parseKey, type History, type Quote, type SearchResult } from "./types";
import { yahooHistory, yahooQuote, yahooSearch } from "./yahoo";

/**
 * Punto único de acceso a datos de mercado. Para cambiar de proveedor basta con
 * añadir un módulo con la misma forma (quote/history/search) y enrutarlo aquí.
 */
export async function getQuotes(keys: string[]): Promise<{ quotes: Record<string, Quote>; errors: Record<string, string> }> {
  const quotes: Record<string, Quote> = {};
  const errors: Record<string, string> = {};
  const crypto: string[] = [];

  await Promise.all(
    keys.map(async (key) => {
      const k = parseKey(key);
      if (!k) {
        errors[key] = "Clave no válida";
        return;
      }
      if (k.provider === "coingecko") {
        crypto.push(k.id);
        return;
      }
      try {
        quotes[key] = await cached(`q:${key}`, env.quoteCacheSeconds, () => yahooQuote(k.id));
      } catch (e) {
        errors[key] = message(e);
      }
    }),
  );

  if (crypto.length) {
    // Se agrupan las criptos en una sola petición, con caché por lote.
    const ids = [...new Set(crypto)].sort();
    try {
      const res = await cached(`q:coingecko:${ids.join(",")}`, env.quoteCacheSeconds, () => coingeckoQuotes(ids));
      for (const id of ids) {
        const q = res[id];
        if (q) quotes[`coingecko:${id}`] = q;
        else errors[`coingecko:${id}`] = "Moneda no encontrada";
      }
    } catch (e) {
      for (const id of ids) errors[`coingecko:${id}`] = message(e);
    }
  }
  return { quotes, errors };
}

export async function getHistory(key: string, from: string): Promise<History> {
  const k = parseKey(key);
  if (!k) throw new Error("Clave no válida");
  return cached(`h:${key}:${from}`, env.historyCacheSeconds, () =>
    k.provider === "yahoo" ? yahooHistory(k.id, from) : coingeckoHistory(k.id, from),
  );
}

export async function search(q: string): Promise<SearchResult[]> {
  return cached(`s:${q.toLowerCase()}`, 3_600, async () => {
    const [y, c] = await Promise.allSettled([yahooSearch(q), coingeckoSearch(q)]);
    const out = [...(y.status === "fulfilled" ? y.value : []), ...(c.status === "fulfilled" ? c.value : [])];
    if (out.length === 0 && y.status === "rejected" && c.status === "rejected") throw y.reason;
    return out;
  });
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : "Error desconocido";
}
