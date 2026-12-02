import { fetchJson } from "./http";
import type { SearchResult } from "./types";

/**
 * Buscador de símbolos de Twelve Data: gratuito, sin clave y con CORS.
 * Sirve para interpretar códigos como "VUAA" y saber en qué bolsas cotiza.
 * Los precios no se piden aquí: el resultado se traduce al símbolo de Yahoo
 * (VUAA + Xetra → VUAA.DE), que es el que usa el feed de precios.
 */
interface TdSymbol {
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

/** Orden de preferencia: bolsas en euros primero (inversor en España), luego EE. UU. y Londres. */
const PREFERENCE = ["XETR", "XMAD", "BMEX", "XAMS", "XPAR", "XMIL", "XNAS", "XNGS", "XNYS", "ARCX", "XLON", "XSWX"];

const SUBUNITS: Record<string, string> = { GBp: "GBP", GBX: "GBP", ZAc: "ZAR", ILA: "ILS" };

export function mapTdResults(data: TdSymbol[]): SearchResult[] {
  const seen = new Set<string>();
  const rank = (mic: string) => {
    const i = PREFERENCE.indexOf(mic);
    return i < 0 ? PREFERENCE.length : i;
  };
  return data
    .filter((x) => MIC_TO_YAHOO[x.mic_code] && /^(ETF|Common Stock|Depositary Receipt|REIT)$/i.test(x.instrument_type))
    .sort((a, b) => rank(a.mic_code) - rank(b.mic_code))
    .flatMap((x) => {
      const ex = MIC_TO_YAHOO[x.mic_code]!;
      const providerId = `${x.symbol.replace(/\s+/g, "-")}${ex.suffix}`.toUpperCase();
      if (seen.has(providerId)) return [];
      seen.add(providerId);
      return [
        {
          provider: "yahoo" as const,
          providerId,
          symbol: x.symbol.toUpperCase(),
          name: x.instrument_name.replace(/\s*\([A-Z0-9]+\)\s*$/, ""),
          type: /ETF/i.test(x.instrument_type) ? ("etf" as const) : ("stock" as const),
          exchange: ex.label,
          currency: SUBUNITS[x.currency] ?? x.currency.toUpperCase(),
        },
      ];
    })
    .slice(0, 8);
}

export async function searchSymbols(q: string): Promise<SearchResult[]> {
  const qs = new URLSearchParams({ symbol: q, outputsize: "30" });
  const res = await fetchJson<{ data?: TdSymbol[]; status?: string }>(
    `https://api.twelvedata.com/symbol_search?${qs}`,
    { retries: 1 },
  );
  return mapTdResults(res.data ?? []);
}
