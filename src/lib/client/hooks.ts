"use client";

import { useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useMemo } from "react";
import { today } from "../dates";
import { db } from "../db";
import { earliestDate } from "../history";
import { isBase, valuePortfolio, type FxAt, type LiveQuote } from "../portfolio";
import { makeLookup } from "../series";
import { fxSymbol, marketKey, type Asset, type PricePoint, type Transaction } from "../types";
import type { History } from "../market/types";
import { NOT_IN_FEED } from "../market";
import { fetchFxRate, fetchHistory, fetchQuotes } from "./api";

const QUOTE_STALE = 60_000;
const QUOTE_REFRESH = 5 * 60_000;
const HISTORY_STALE = 6 * 60 * 60_000;

/** Datos locales (IndexedDB). `undefined` mientras cargan. */
export function useLocalData(): { assets?: Asset[]; transactions?: Transaction[] } {
  const assets = useLiveQuery(() => db.assets.orderBy("createdAt").toArray(), []);
  const transactions = useLiveQuery(() => db.transactions.toArray(), []);
  return { assets, transactions };
}

const fxKey = (currency: string) => `yahoo:${fxSymbol(currency)}`;

function foreignCurrencies(assets: Asset[]): string[] {
  return [...new Set(assets.map((a) => a.currency).filter((c) => !isBase(c)))].sort();
}

/** Cotizaciones actuales de los activos + tipos de cambio a la divisa base. */
export function useQuotes(assets: Asset[] | undefined) {
  const keys = useMemo(() => {
    if (!assets) return [];
    const k = new Set(assets.map(marketKey));
    for (const c of foreignCurrencies(assets)) k.add(fxKey(c));
    return [...k].sort();
  }, [assets]);

  const q = useQuery({
    queryKey: ["quotes", keys],
    queryFn: () => fetchQuotes(keys),
    enabled: keys.length > 0,
    staleTime: QUOTE_STALE,
    refetchInterval: QUOTE_REFRESH,
    placeholderData: (prev) => prev,
  });

  const fxNow = useMemo(() => {
    const m: Record<string, number> = {};
    for (const [k, v] of Object.entries(q.data?.quotes ?? {})) {
      if (k.endsWith("=X")) m[k] = v.price;
    }
    return m;
  }, [q.data]);

  const quotes = useMemo(() => {
    const out: Record<string, LiveQuote | undefined> = {};
    for (const a of assets ?? []) {
      const quote = q.data?.quotes[marketKey(a)];
      if (!quote) continue;
      const fx = isBase(quote.currency) ? 1 : fxNow[fxKey(quote.currency)];
      if (fx == null) continue;
      out[a.id] = { price: quote.price, fx, changePct: quote.changePct, venue: quote.venue };
    }
    return out;
  }, [assets, q.data, fxNow]);

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    for (const a of assets ?? []) {
      const msg = q.data?.errors[marketKey(a)];
      if (msg) e[a.id] = msg;
    }
    return e;
  }, [assets, q.data]);

  /** Símbolos de Yahoo de la cartera que aún no están en data/tickers.json. */
  const missingTickers = useMemo(
    () =>
      (assets ?? [])
        .filter((a) => a.provider === "yahoo" && q.data?.errors[marketKey(a)] === NOT_IN_FEED)
        .map((a) => a.providerId),
    [assets, q.data],
  );

  return {
    quotes,
    fxNow,
    errors,
    missingTickers,
    feedUpdatedAt: q.data?.feedUpdatedAt,
    isLoading: q.isLoading,
    isFetching: q.isFetching,
    error: q.error,
    updatedAt: q.dataUpdatedAt,
    refetch: q.refetch,
  };
}

/** Primera fecha con movimientos de cada activo (las altas sin fecha piden histórico de 3 años). */
export function firstDates(transactions: Transaction[]): Record<string, string> {
  const out: Record<string, string> = {};
  const t0 = today();
  for (const t of transactions) {
    const d = earliestDate([t], t0)!;
    const cur = out[t.assetId];
    if (!cur || d < cur) out[t.assetId] = d;
  }
  return out;
}

/**
 * Históricos diarios de cada activo desde su primer movimiento, y de los tipos
 * de cambio necesarios. Se piden una vez y se reutilizan para cualquier rango.
 */
export function useHistories(assets: Asset[] | undefined, transactions: Transaction[] | undefined) {
  const specs = useMemo(() => {
    if (!assets || !transactions) return [];
    const first = firstDates(transactions);
    const list: { id: string; key: string; from: string }[] = [];
    let earliestForeign: Record<string, string> = {};
    for (const a of assets) {
      const from = first[a.id];
      if (!from) continue;
      list.push({ id: a.id, key: marketKey(a), from });
      if (!isBase(a.currency)) {
        const cur = earliestForeign[a.currency];
        if (!cur || from < cur) earliestForeign = { ...earliestForeign, [a.currency]: from };
      }
    }
    for (const [c, from] of Object.entries(earliestForeign)) list.push({ id: fxKey(c), key: fxKey(c), from });
    return list;
  }, [assets, transactions]);

  const combine = useCallback(
    (results: UseQueryResult<History, Error>[]) => {
      const prices: Record<string, PricePoint[] | undefined> = {};
      const errors: { id: string; error: Error }[] = [];
      specs.forEach((s, i) => {
        const r = results[i];
        prices[s.id] = r?.data?.points;
        if (r?.error) errors.push({ id: s.id, error: r.error });
      });
      return { prices, errors, isLoading: results.some((r) => r.isLoading) };
    },
    [specs],
  );

  return useQueries({
    queries: specs.map((s) => ({
      queryKey: ["history", s.key, s.from],
      queryFn: () => fetchHistory(s.key, s.from),
      staleTime: HISTORY_STALE,
      gcTime: HISTORY_STALE,
    })),
    combine,
  });
}

/** Función de tipo de cambio por fecha a partir de los históricos (con el actual como respaldo). */
export function useFxAt(prices: Record<string, PricePoint[] | undefined>, fxNow: Record<string, number>): FxAt {
  return useMemo(() => {
    const lookups = new Map<string, (d: string) => number | undefined>();
    for (const [key, points] of Object.entries(prices)) {
      if (!key.endsWith("=X") || !points?.length) continue;
      const lookup = makeLookup(points);
      const first = points[0]!.close;
      // Antes del primer dato disponible se usa el más antiguo conocido.
      lookups.set(key, (d) => lookup(d) ?? first);
    }
    const t = today();
    return (currency, date) => {
      if (isBase(currency)) return 1;
      const key = fxKey(currency);
      if (date >= t && fxNow[key]) return fxNow[key];
      return lookups.get(key)?.(date) ?? fxNow[key] ?? 1;
    };
  }, [prices, fxNow]);
}

/** Todo lo necesario para pintar la cartera valorada. */
export function usePortfolio() {
  const { assets, transactions } = useLocalData();
  const live = useQuotes(assets);
  const history = useHistories(assets, transactions);
  const fxAt = useFxAt(history.prices, live.fxNow);

  const valuation = useMemo(() => {
    if (!assets || !transactions) return undefined;
    return valuePortfolio(assets, transactions, live.quotes, fxAt);
  }, [assets, transactions, live.quotes, fxAt]);

  return { assets, transactions, live, history, fxAt, valuation, loaded: assets != null && transactions != null };
}

/** Tipo de cambio actual (EUR por unidad de `currency`), para introducir precios en euros. */
export function useFxRate(currency: string | undefined): number | undefined {
  const q = useQuery({
    queryKey: ["fx-rate", currency],
    queryFn: () => fetchFxRate(currency!),
    enabled: !!currency && !isBase(currency),
    staleTime: 5 * 60_000,
  });
  if (!currency) return undefined;
  return isBase(currency) ? 1 : q.data;
}

/**
 * Histórico de un activo (y del tipo de cambio si no cotiza en EUR) para calcular un plan
 * mensual: precio de cada fecha y EUR por unidad de su divisa ese día.
 */
export function usePlanPrices(key: string | undefined, currency: string, from: string | undefined) {
  const foreign = !isBase(currency);
  const [h, f] = useQueries({
    queries: [
      {
        queryKey: ["history", key, from],
        queryFn: () => fetchHistory(key!, from!),
        enabled: !!key && !!from,
        staleTime: HISTORY_STALE,
        gcTime: HISTORY_STALE,
      },
      {
        queryKey: ["history", fxKey(currency), from],
        queryFn: () => fetchHistory(fxKey(currency), from!),
        enabled: foreign && !!from,
        staleTime: HISTORY_STALE,
        gcTime: HISTORY_STALE,
      },
    ],
  });
  const points = h.data?.points;
  const fxPoints = f.data?.points;
  const fxAt = !foreign ? identityFxAt : fxPoints?.length ? fxLookup(fxPoints) : undefined;
  return {
    points,
    fxAt,
    isLoading: h.isLoading || (foreign && f.isLoading),
    error: h.error ?? (foreign ? f.error : null),
  };
}

const identityFxAt = () => 1;
const fxLookups = new WeakMap<PricePoint[], (d: string) => number>();
/** Cambio por fecha (el más antiguo conocido antes del primer dato), cacheado por serie. */
function fxLookup(points: PricePoint[]): (d: string) => number {
  let fn = fxLookups.get(points);
  if (!fn) {
    const lookup = makeLookup(points);
    const first = points[0]!.close;
    fn = (d: string) => lookup(d) ?? first;
    fxLookups.set(points, fn);
  }
  return fn;
}
