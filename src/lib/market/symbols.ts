import { fetchJson } from "./http";
import type { SearchResult } from "./types";

/**
 * Buscador de símbolos de Twelve Data: gratuito, sin clave y con CORS.
 * Sirve para interpretar códigos como "VUAA" y saber en qué bolsas cotiza.
 * Los precios no se piden aquí: el resultado se traduce al símbolo de Yahoo
 * (VUAA + Xetra → VUAA.DE), que es el que usa el feed de precios.
 */
export interface TdSymbol {
  symbol: string;
  instrument_name: string;
  exchange: string;
  mic_code: string;
  instrument_type: string;
  country: string;
  currency: string;
}

/** Código MIC de la bolsa → sufijo de Yahoo y nombre corto. */
export const MIC_TO_YAHOO: Record<string, { suffix: string; label: string }> = {
  XETR: { suffix: ".DE", label: "Xetra" },
  XFRA: { suffix: ".F", label: "Fráncfort" },
  XAMS: { suffix: ".AS", label: "Ámsterdam" },
  XPAR: { suffix: ".PA", label: "París" },
  XMIL: { suffix: ".MI", label: "Milán" },
  XMAD: { suffix: ".MC", label: "Madrid" },
  BMEX: { suffix: ".MC", label: "Madrid" },
  XBRU: { suffix: ".BR", label: "Bruselas" },
  XLIS: { suffix: ".LS", label: "Lisboa" },
  XDUB: { suffix: ".IR", label: "Dublín" },
  XMSM: { suffix: ".IR", label: "Dublín" },
  XWBO: { suffix: ".VI", label: "Viena" },
  XSWX: { suffix: ".SW", label: "Suiza" },
  XVTX: { suffix: ".SW", label: "Suiza" },
  XLON: { suffix: ".L", label: "Londres" },
  XCSE: { suffix: ".CO", label: "Copenhague" },
  XSTO: { suffix: ".ST", label: "Estocolmo" },
  XHEL: { suffix: ".HE", label: "Helsinki" },
  XOSL: { suffix: ".OL", label: "Oslo" },
  XNAS: { suffix: "", label: "Nasdaq" },
  XNGS: { suffix: "", label: "Nasdaq" },
  XNYS: { suffix: "", label: "NYSE" },
  ARCX: { suffix: "", label: "NYSE Arca" },
  BATS: { suffix: "", label: "Cboe US" },
  XASE: { suffix: "", label: "NYSE American" },
  XTSE: { suffix: ".TO", label: "Toronto" },
  XASX: { suffix: ".AX", label: "Sídney" },
  XHKG: { suffix: ".HK", label: "Hong Kong" },
  XTKS: { suffix: ".T", label: "Tokio" },
};

/**
 * Orden pensado para un inversor en España que opera con Revolut:
 * - ETFs: Revolut (EEE) solo ofrece ETFs UCITS en euros → primero Xetra y otras bolsas en EUR.
 * - Acciones: la cotización principal (Apple en Nasdaq en USD, SAP en Xetra, Inditex en Madrid),
 *   no las réplicas en bolsas secundarias ni los ADR.
 */
const ETF_EUR_VENUES = ["XETR", "XAMS", "XPAR", "XMIL", "XMAD", "BMEX", "XBRU"];
const US_VENUES = ["XNGS", "XNAS", "XNYS", "ARCX", "BATS", "XASE"];
const EU_PRIMARY = ["XMAD", "BMEX", "XETR", "XPAR", "XAMS", "XMIL", "XBRU", "XLIS", "XDUB", "XMSM", "XHEL", "XWBO", "XCSE", "XSTO", "XOSL", "XSWX", "XVTX", "XLON"];
/** A partir de este rango, el resultado no es algo que normalmente se compre en Revolut. */
const UNLIKELY = 100;

const SUBUNITS: Record<string, string> = { GBp: "GBP", GBX: "GBP", ZAc: "ZAR", ILA: "ILS" };

const isEtf = (x: TdSymbol) => /ETF/i.test(x.instrument_type);
const isReceipt = (x: TdSymbol) => /Depositary Receipt/i.test(x.instrument_type);

/**
 * Réplicas de acciones extranjeras que no interesan: Borsa Italiana las codifica con un dígito
 * delante (4AAPL, 1NVDA), Fráncfort duplica casi todo y algunos símbolos son series raras.
 */
function isCrossListing(x: TdSymbol): boolean {
  if (isEtf(x)) return false;
  return (x.mic_code === "XMIL" && /^\d/.test(x.symbol)) || x.mic_code === "XFRA" || (x.symbol.match(/\./g)?.length ?? 0) > 1;
}

export function listingRank(x: TdSymbol): number {
  const at = (list: string[]) => list.indexOf(x.mic_code);
  if (isEtf(x)) {
    const i = at(ETF_EUR_VENUES);
    return x.currency === "EUR" && i >= 0 ? i : UNLIKELY + Math.max(at(EU_PRIMARY), 0);
  }
  let r: number;
  if (at(US_VENUES) >= 0) r = 0;
  else if (at(EU_PRIMARY) >= 0) r = 1 + at(EU_PRIMARY);
  else r = UNLIKELY;
  // Un ADR es una réplica: se prefiere la acción en su bolsa de origen.
  return isReceipt(x) ? r + 50 : r;
}

/** Nombre normalizado para agrupar las distintas cotizaciones de un mismo producto. */
function productKey(x: TdSymbol): string {
  return x.instrument_name
    .replace(/\s*\([A-Z0-9]+\)\s*$/, "")
    .replace(/\b(un)?sponsored\b|\bADR\b|\bAmerican Depositary (Receipt|Shares?)\b/gi, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9&]+/g, " ")
    .trim();
}

export function mapTdResults(data: TdSymbol[]): SearchResult[] {
  // Se conserva el orden de relevancia de Twelve Data y, de cada producto, la mejor cotización.
  const best = new Map<string, { x: TdSymbol; rank: number; order: number }>();
  data
    .filter((x) => MIC_TO_YAHOO[x.mic_code] && /^(ETF|Common Stock|(American )?Depositary Receipt|REIT)$/i.test(x.instrument_type))
    .filter((x) => !isCrossListing(x))
    .forEach((x, order) => {
      const key = `${isEtf(x) ? "etf" : "stock"}:${productKey(x)}`;
      const rank = listingRank(x);
      const prev = best.get(key);
      if (!prev) best.set(key, { x, rank, order });
      else if (rank < prev.rank) best.set(key, { x, rank, order: prev.order });
    });
  // Lo que no se suele poder comprar en Revolut (p. ej. ETFs de Londres en GBP) solo se
  // muestra si no hay nada mejor.
  const all = [...best.values()];
  const likely = all.filter((r) => r.rank < UNLIKELY);
  return (likely.length ? likely : all)
    .sort((a, b) => a.order - b.order)
    .slice(0, 8)
    .map(({ x }) => {
      const ex = MIC_TO_YAHOO[x.mic_code]!;
      return {
        provider: "yahoo" as const,
        providerId: `${x.symbol.replace(/\s+/g, "-")}${ex.suffix}`.toUpperCase(),
        symbol: x.symbol.toUpperCase(),
        name: x.instrument_name.replace(/\s*\([A-Z0-9]+\)\s*$/, ""),
        type: isEtf(x) ? ("etf" as const) : ("stock" as const),
        exchange: ex.label,
        currency: SUBUNITS[x.currency] ?? x.currency.toUpperCase(),
      };
    });
}

export async function searchSymbols(q: string): Promise<SearchResult[]> {
  const qs = new URLSearchParams({ symbol: q, outputsize: "30" });
  const res = await fetchJson<{ data?: TdSymbol[]; status?: string }>(
    `https://api.twelvedata.com/symbol_search?${qs}`,
    { retries: 1 },
  );
  return mapTdResults(res.data ?? []);
}
