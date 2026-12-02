#!/usr/bin/env node
/**
 * Descarga de Yahoo Finance la cotización y el histórico diario de los tickers
 * de data/tickers.json y los escribe como JSON estáticos en public/prices/.
 * Lo ejecuta la GitHub Action antes de publicar la web (ver .github/workflows/deploy.yml);
 * en local: `npm run prices`.
 *
 * Si Yahoo falla para un ticker, se reutiliza el último dato publicado
 * (PREVIOUS_FEED_URL) marcándolo como desactualizado.
 *
 * Precio como en Revolut: Revolut (EEE) ejecuta los ETF vía Upvest en Tradegate y muestra el
 * último precio negociado. Para los tickers con ISIN en data/isins.json, el precio actual se
 * toma de Tradegate (el histórico sigue siendo el de Yahoo). Si Tradegate falla o su precio se
 * aleja más de un 3 % del de Yahoo (ISIN erróneo), se mantiene el de Yahoo.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BASE_CURRENCY = "EUR";
const OUT = path.resolve("public/prices");
const HISTORY_RANGE = process.env.HISTORY_RANGE || "10y";
const PREVIOUS_FEED_URL = process.env.PREVIOUS_FEED_URL || "";
const SYMBOL_RE = /^[A-Za-z0-9.^=\-]{1,24}$/;
const TRADEGATE_URL = process.env.TRADEGATE_URL || "https://www.tradegatebsx.com/refresh.php";
const MAX_TRADEGATE_GAP = 0.03;
const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const SUBUNITS = { GBp: ["GBP", 0.01], GBX: ["GBP", 0.01], ZAc: ["ZAR", 0.01], ILA: ["ILS", 0.01] };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Nombre de archivo seguro para un símbolo (USDEUR=X → USDEUR_X). */
export const fileName = (s) => `${s.replace(/[^A-Za-z0-9._-]/g, "_")}.json`;
const warn = (msg) => console.log(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `⚠ ${msg}`);

async function getJson(url, retries = 3, extraHeaders = {}) {
  let last;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; FinancesPriceFeed/1.0)", Accept: "application/json", ...extraHeaders },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return await res.json();
      last = new Error(`HTTP ${res.status}`);
      if (res.status !== 429 && res.status < 500) break;
    } catch (e) {
      last = e;
    }
    await sleep(1500 * 2 ** i);
  }
  throw last;
}

async function fetchSymbol(symbol) {
  const qs = new URLSearchParams({ range: HISTORY_RANGE, interval: "1d" });
  const data = await getJson(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?${qs}`);
  const r = data?.chart?.result?.[0];
  if (!r) throw new Error(data?.chart?.error?.description || "símbolo no encontrado");
  const [currency, factor] = SUBUNITS[r.meta.currency] ?? [String(r.meta.currency).toUpperCase(), 1];
  const closes = r.indicators?.quote?.[0]?.close ?? [];
  const byDate = new Map();
  (r.timestamp ?? []).forEach((t, i) => {
    const c = closes[i];
    if (c != null && Number.isFinite(c)) byDate.set(new Date(t * 1000).toISOString().slice(0, 10), round(c * factor));
  });
  const points = [...byDate];
  const price = round((r.meta.regularMarketPrice ?? NaN) * factor);
  if (!Number.isFinite(price)) throw new Error("sin precio");
  const asOf = new Date((r.meta.regularMarketTime ?? Date.now() / 1000) * 1000).toISOString();
  let changePct = r.meta.regularMarketChangePercent ?? null;
  if (changePct == null) {
    // Cierre anterior = último cierre de un día anterior al de la cotización.
    const day = asOf.slice(0, 10);
    const prev = [...points].reverse().find(([d]) => d < day)?.[1];
    changePct = prev ? round(((price - prev) / prev) * 100, 4) : null;
  }
  return {
    quote: { symbol, name: r.meta.longName ?? r.meta.shortName ?? symbol, currency, price, changePct, asOf },
    history: { symbol, currency, points },
  };
}

async function previous(symbol) {
  if (!PREVIOUS_FEED_URL) return null;
  try {
    const [index, history] = await Promise.all([
      getJson(`${PREVIOUS_FEED_URL}/index.json`, 0),
      getJson(`${PREVIOUS_FEED_URL}/history/${fileName(symbol)}`, 0),
    ]);
    const quote = index?.quotes?.[symbol];
    return quote && history ? { quote: { ...quote, stale: true }, history } : null;
  } catch {
    return null;
  }
}

/** Número de Tradegate: puede venir como número o como texto alemán ("1.234,56"). */
export function tgNum(v) {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s/g, "");
  if (!t || t === "-") return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Interpreta la respuesta de Tradegate (refresh.php?isin=…): último precio negociado
 * (o el punto medio de compra/venta si aún no hay operaciones) y cierre anterior.
 */
export function parseTradegate(data) {
  if (!data || typeof data !== "object") return null;
  const bid = tgNum(data.bid);
  const ask = tgNum(data.ask);
  const price = tgNum(data.last) ?? (bid && ask ? (bid + ask) / 2 : null);
  if (price == null) return null;
  const close = tgNum(data.close);
  return { price: round(price), changePct: close ? round(((price - close) / close) * 100, 4) : null };
}

/** Sustituye el precio de Yahoo por el de Tradegate si es coherente. */
export function applyTradegate(quote, tg, now = new Date().toISOString()) {
  if (!tg || quote.currency !== "EUR") return { quote, used: false, reason: "sin dato o no cotiza en EUR" };
  const gap = Math.abs(tg.price - quote.price) / quote.price;
  if (gap > MAX_TRADEGATE_GAP) return { quote, used: false, reason: `difiere un ${(gap * 100).toFixed(1)} % de Yahoo` };
  return {
    quote: { ...quote, price: tg.price, changePct: tg.changePct ?? quote.changePct, asOf: now, venue: "Tradegate" },
    used: true,
  };
}

async function fetchTradegate(isin) {
  const data = await getJson(`${TRADEGATE_URL}?isin=${encodeURIComponent(isin)}`, 1, {
    Referer: "https://www.tradegatebsx.com/",
  });
  return parseTradegate(data);
}

function round(n, d = 6) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

function loadIsins() {
  try {
    const raw = JSON.parse(readFileSync("data/isins.json", "utf8"));
    return raw.isins ?? {};
  } catch {
    return {};
  }
}

async function main() {
  const raw = JSON.parse(readFileSync("data/tickers.json", "utf8"));
  const list = Array.isArray(raw) ? raw : raw.tickers;
  const tickers = [...new Set((list ?? []).map((s) => String(s).trim()).filter(Boolean))];
  for (const t of tickers.filter((t) => !SYMBOL_RE.test(t))) warn(`Ticker ignorado (formato no válido): ${t}`);

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(path.join(OUT, "history"), { recursive: true });

  const quotes = {};
  const errors = {};
  const write = (symbol, res) => {
    quotes[symbol] = res.quote;
    writeFileSync(path.join(OUT, "history", fileName(symbol)), JSON.stringify(res.history));
  };

  async function fetchOne(symbol) {
    try {
      write(symbol, await fetchSymbol(symbol));
      console.log(`✓ ${symbol}`);
    } catch (e) {
      const prev = await previous(symbol);
      if (prev) {
        write(symbol, prev);
        warn(`${symbol}: ${e.message}; se reutiliza el dato anterior`);
      } else {
        errors[symbol] = String(e.message || e);
        warn(`${symbol}: ${errors[symbol]}`);
      }
    }
    await sleep(400);
  }

  for (const s of tickers.filter((t) => SYMBOL_RE.test(t))) await fetchOne(s);

  // Precio de Tradegate (el que muestra Revolut) para los ETF con ISIN conocido.
  const isins = loadIsins();
  let tgUsed = 0;
  for (const [symbol, isin] of Object.entries(isins)) {
    const q = quotes[symbol];
    if (!q || !ISIN_RE.test(isin)) continue;
    try {
      const r = applyTradegate(q, await fetchTradegate(isin));
      if (r.used) {
        quotes[symbol] = r.quote;
        tgUsed++;
      } else warn(`${symbol} (${isin}): Tradegate descartado, ${r.reason}`);
    } catch (e) {
      warn(`${symbol} (${isin}): Tradegate no responde (${e.message}); se usa Yahoo`);
    }
    await sleep(300);
  }
  console.log(`Tradegate: ${tgUsed}/${Object.keys(isins).length} ETF con el precio de Revolut.`);

  // Tipos de cambio a la divisa base para las divisas que aparezcan.
  const currencies = [...new Set(Object.values(quotes).map((q) => q.currency))].filter((c) => c !== BASE_CURRENCY);
  for (const c of currencies) await fetchOne(`${c}${BASE_CURRENCY}=X`);

  writeFileSync(
    path.join(OUT, "index.json"),
    JSON.stringify({ updatedAt: new Date().toISOString(), baseCurrency: BASE_CURRENCY, quotes, errors }),
  );
  console.log(`\n${Object.keys(quotes).length} símbolos publicados, ${Object.keys(errors).length} con error.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
