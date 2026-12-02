import { addDays, daysBetween, toISODate, today } from "../dates";
import { BASE_CURRENCY } from "../types";
import { fetchJson } from "./http";
import type { History, Quote, SearchResult } from "./types";
import { MarketError } from "./types";

/**
 * CoinGecko (criptomonedas), llamado directamente desde el navegador (permite CORS)
 * y sin clave. Los precios se piden ya en la divisa base.
 */
const BASE = "https://api.coingecko.com/api/v3";
/** El acceso gratuito solo da 365 días de histórico. */
const MAX_DAYS = 365;
const VS = BASE_CURRENCY.toLowerCase();

type SimplePrice = Record<string, Record<string, number | undefined>>;

/** Una sola petición para varias monedas. */
export async function coingeckoQuotes(ids: string[]): Promise<Record<string, Quote>> {
  if (ids.length === 0) return {};
  const qs = new URLSearchParams({
    ids: ids.join(","),
    vs_currencies: VS,
    include_24hr_change: "true",
    include_last_updated_at: "true",
  });
  const data = await fetchJson<SimplePrice>(`${BASE}/simple/price?${qs}`);
  const out: Record<string, Quote> = {};
  for (const id of ids) {
    const d = data[id];
    const price = d?.[VS];
    if (price == null) continue;
    out[id] = {
      key: `coingecko:${id}`,
      price,
      currency: BASE_CURRENCY,
      changePct: d?.[`${VS}_24h_change`] ?? null,
      asOf: new Date((d?.last_updated_at ?? Date.now() / 1000) * 1000).toISOString(),
    };
  }
  return out;
}

export async function coingeckoHistory(id: string, from: string): Promise<History> {
  const days = Math.min(MAX_DAYS, Math.max(1, daysBetween(from, today()) + 2));
  const qs = new URLSearchParams({ vs_currency: VS, days: String(days), interval: "daily" });
  const data = await fetchJson<{ prices?: [number, number][] }>(
    `${BASE}/coins/${encodeURIComponent(id)}/market_chart?${qs}`,
  );
  if (!data.prices) throw new MarketError(`Moneda no encontrada: ${id}`, 404);
  const byDate = new Map<string, number>();
  for (const [ms, price] of data.prices) byDate.set(toISODate(new Date(ms)), price);
  return {
    key: `coingecko:${id}`,
    currency: BASE_CURRENCY,
    points: [...byDate].map(([date, close]) => ({ date, close })),
    availableFrom: addDays(today(), -MAX_DAYS),
  };
}

/** Ranking máximo por capitalización para aparecer en el buscador. */
const MAX_RANK = 500;

export async function coingeckoSearch(q: string): Promise<SearchResult[]> {
  const data = await fetchJson<{
    coins?: { id: string; name: string; symbol: string; large?: string; thumb?: string; market_cap_rank?: number | null }[];
  }>(
    `${BASE}/search?${new URLSearchParams({ query: q })}`,
  );
  // Como en Revolut: solo cripto con capitalización relevante (fuera memecoins y acciones
  // "tokenizadas" tipo Apple xStock).
  const tokenized = /tokeni[sz]ed|xstock|astock|\bbstocks?\b|securities/i;
  return (data.coins ?? [])
    .filter((c) => c.market_cap_rank != null && c.market_cap_rank <= MAX_RANK)
    .filter((c) => !tokenized.test(`${c.id} ${c.name}`))
    .slice(0, 6)
    .map((c) => ({
      provider: "coingecko" as const,
      providerId: c.id,
      symbol: c.symbol.toUpperCase(),
      name: c.name,
      type: "crypto" as const,
      currency: BASE_CURRENCY,
      logo: c.large ?? c.thumb,
    }));
}
