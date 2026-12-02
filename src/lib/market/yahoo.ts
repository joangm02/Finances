import { toISODate } from "../dates";
import type { PricePoint } from "../types";
import { fetchJson } from "./http";
import type { History, Quote, SearchResult } from "./types";
import { UpstreamError } from "./types";

/**
 * Yahoo Finance (API no oficial, sin clave). Cubre acciones, ETFs e índices de
 * EE. UU. y Europa, además de tipos de cambio (p. ej. "USDEUR=X").
 * Al no ser oficial puede cambiar o limitar peticiones: por eso todo pasa por caché.
 */
const BASE = "https://query2.finance.yahoo.com";

interface ChartResponse {
  chart: {
    result:
      | {
          meta: {
            currency: string;
            symbol: string;
            regularMarketPrice?: number;
            regularMarketChangePercent?: number;
            regularMarketTime?: number;
            longName?: string;
            shortName?: string;
          };
          timestamp?: number[];
          indicators: { quote: { close?: (number | null)[] }[] };
        }[]
      | null;
    error: { code: string; description: string } | null;
  };
}

/** Algunas bolsas cotizan en subunidades (peniques, centavos). */
const SUBUNITS: Record<string, { currency: string; factor: number }> = {
  GBp: { currency: "GBP", factor: 0.01 },
  GBX: { currency: "GBP", factor: 0.01 },
  ZAc: { currency: "ZAR", factor: 0.01 },
  ILA: { currency: "ILS", factor: 0.01 },
};

function normalize(currency: string): { currency: string; factor: number } {
  return SUBUNITS[currency] ?? { currency: currency.toUpperCase(), factor: 1 };
}

async function chart(symbol: string, params: Record<string, string>) {
  const qs = new URLSearchParams({ interval: "1d", ...params });
  const data = await fetchJson<ChartResponse>(`${BASE}/v8/finance/chart/${encodeURIComponent(symbol)}?${qs}`);
  const r = data.chart.result?.[0];
  if (!r) throw new UpstreamError(data.chart.error?.description ?? `Símbolo no encontrado: ${symbol}`, 404);
  const { currency, factor } = normalize(r.meta.currency);
  const closes = r.indicators.quote[0]?.close ?? [];
  const points: PricePoint[] = [];
  (r.timestamp ?? []).forEach((t, i) => {
    const c = closes[i];
    if (c != null && Number.isFinite(c)) points.push({ date: toISODate(new Date(t * 1000)), close: c * factor });
  });
  // Si hay varios puntos el mismo día (cotización en curso), se queda el último.
  const dedup = new Map(points.map((p) => [p.date, p]));
  return { meta: r.meta, currency, factor, points: [...dedup.values()] };
}

export async function yahooQuote(symbol: string): Promise<Quote> {
  const { meta, currency, factor, points } = await chart(symbol, { range: "5d" });
  const price = (meta.regularMarketPrice ?? NaN) * factor;
  if (!Number.isFinite(price)) throw new UpstreamError(`Sin precio para ${symbol}`, 404);
  let changePct = meta.regularMarketChangePercent ?? null;
  if (changePct == null && points.length >= 2) {
    const prev = points[points.length - 2]!.close;
    changePct = prev ? ((price - prev) / prev) * 100 : null;
  }
  return {
    key: `yahoo:${symbol}`,
    price,
    currency,
    changePct,
    name: meta.longName ?? meta.shortName,
    asOf: new Date((meta.regularMarketTime ?? Date.now() / 1000) * 1000).toISOString(),
  };
}

export async function yahooHistory(symbol: string, from: string): Promise<History> {
  const period1 = Math.floor(new Date(`${from}T00:00:00Z`).getTime() / 1000) - 7 * 86_400;
  const period2 = Math.floor(Date.now() / 1000);
  const { currency, points } = await chart(symbol, { period1: String(period1), period2: String(period2) });
  return { key: `yahoo:${symbol}`, currency, points };
}

interface SearchResponse {
  quotes?: {
    symbol: string;
    shortname?: string;
    longname?: string;
    quoteType?: string;
    exchDisp?: string;
  }[];
}

export async function yahooSearch(q: string): Promise<SearchResult[]> {
  const qs = new URLSearchParams({ q, quotesCount: "10", newsCount: "0", listsCount: "0" });
  const data = await fetchJson<SearchResponse>(`${BASE}/v1/finance/search?${qs}`);
  return (data.quotes ?? [])
    .filter((x) => x.quoteType === "EQUITY" || x.quoteType === "ETF")
    .map((x) => ({
      provider: "yahoo" as const,
      providerId: x.symbol,
      symbol: x.symbol.split(".")[0] ?? x.symbol,
      name: x.longname ?? x.shortname ?? x.symbol,
      type: x.quoteType === "ETF" ? ("etf" as const) : ("stock" as const),
      exchange: x.exchDisp,
    }));
}
