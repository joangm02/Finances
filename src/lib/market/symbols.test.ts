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
  it("traduce la bolsa al sufijo de Yahoo, prioriza bolsas en euros y quita duplicados", () => {
    const r = mapTdResults([
      row({ mic_code: "XLON", currency: "USD" }),
      row({ mic_code: "XETR", currency: "EUR" }),
      row({ mic_code: "XMIL", currency: "EUR" }),
      row({ mic_code: "BCXE" }), // Cboe Europe: sin equivalente en Yahoo
      row({ mic_code: "XETR", currency: "EUR" }),
    ]);
    expect(r.map((x) => x.providerId)).toEqual(["VUAA.DE", "VUAA.MI", "VUAA.L"]);
    expect(r[0]).toMatchObject({ type: "etf", currency: "EUR", exchange: "Xetra", name: "Vanguard S&P 500 UCITS ETF (USD) Accumulating" });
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
