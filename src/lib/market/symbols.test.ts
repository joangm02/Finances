import { describe, expect, it } from "vitest";
import { mapTdResults } from "./symbols";

const row = (over: Record<string, string>) => ({
  symbol: "VUAA",
  instrument_name: "Vanguard S&P 500 UCITS ETF (USD) Accumulating (VUAA)",
  exchange: "",
  mic_code: "XLON",
  instrument_type: "ETF",
  country: "",
  currency: "USD",
  ...over,
});

describe("mapTdResults", () => {
  it("ETFs: una sola cotización por fondo, la de Xetra en EUR (como en Revolut)", () => {
    const r = mapTdResults([
      row({ mic_code: "XLON", currency: "USD" }),
      row({ symbol: "VUAG", mic_code: "XLON", currency: "GBP" }),
      row({ mic_code: "XMIL", currency: "EUR" }),
      row({ mic_code: "BCXE" }), // Cboe Europe: sin equivalente en Yahoo
      row({ mic_code: "XETR", currency: "EUR" }),
    ]);
    expect(r.map((x) => x.providerId)).toEqual(["VUAA.DE"]);
    expect(r[0]).toMatchObject({ type: "etf", currency: "EUR", exchange: "Xetra", name: "Vanguard S&P 500 UCITS ETF (USD) Accumulating" });
  });

  it("acciones: la bolsa principal y no réplicas ni ADR", () => {
    const stock = (symbol: string, name: string, mic: string, currency: string, type = "Common Stock") =>
      row({ symbol, instrument_name: name, mic_code: mic, currency, instrument_type: type });
    const r = mapTdResults([
      stock("SAP", "SAP SE Sponsored ADR", "XNYS", "USD", "American Depositary Receipt"),
      stock("SAP", "SAP SE", "XETR", "EUR"),
      stock("SAP", "SAP SE", "XFRA", "EUR"),
      stock("0R2V", "Apple Inc.", "XLON", "USD"),
      stock("APC", "Apple Inc.", "XETR", "EUR"),
      stock("AAPL", "Apple Inc.", "XNGS", "USD"),
      stock("IXD1", "Industria de Diseño Textil, S.A.", "XETR", "EUR"),
      stock("ITX", "Industria de Diseño Textil, S.A.", "XMAD", "EUR"),
    ]);
    expect(r.map((x) => x.providerId)).toEqual(["SAP.DE", "AAPL", "ITX.MC"]);
  });

  it("oculta lo que no se suele comprar en Revolut si hay alternativas", () => {
    const r = mapTdResults([
      row({ symbol: "3SWP", instrument_name: "GraniteShares 3x Short Apple", mic_code: "XLON", currency: "GBp" }),
      row({ symbol: "AAPL", instrument_name: "Apple Inc.", mic_code: "XNGS", instrument_type: "Common Stock" }),
    ]);
    expect(r.map((x) => x.providerId)).toEqual(["AAPL"]);
    // Si no hay nada más, se muestra igualmente.
    expect(mapTdResults([row({ mic_code: "XLON", currency: "USD" })]).map((x) => x.providerId)).toEqual(["VUAA.L"]);
  });

  it("acciones de EE. UU. sin sufijo y peniques convertidos a libras", () => {
    const r = mapTdResults([
      row({ symbol: "AAPL", instrument_name: "Apple Inc", mic_code: "XNGS", instrument_type: "Common Stock" }),
      row({ symbol: "SHEL", instrument_name: "Shell", mic_code: "XLON", instrument_type: "Common Stock", currency: "GBp" }),
    ]);
    expect(r.map((x) => [x.providerId, x.type, x.currency])).toEqual([
      ["AAPL", "stock", "USD"],
      ["SHEL.L", "stock", "GBP"],
    ]);
  });
});
