import { describe, expect, it } from "vitest";
import { applyTradegate, parseTradegate, tgNum } from "./fetch-prices.mjs";

describe("tgNum", () => {
  it("acepta números y texto con coma decimal alemana", () => {
    expect(tgNum(169.4)).toBe(169.4);
    expect(tgNum("169,40")).toBe(169.4);
    expect(tgNum("1.449,20")).toBe(1449.2);
    expect(tgNum("-")).toBeNull();
    expect(tgNum(0)).toBeNull();
  });
});

describe("parseTradegate", () => {
  it("usa el último precio y calcula la variación con el cierre anterior", () => {
    expect(parseTradegate({ bid: "169,38", ask: "169,40", last: "169,40", close: "169,88" })).toEqual({
      price: 169.4,
      changePct: -0.2826,
    });
  });
  it("sin operaciones, usa el punto medio de compra/venta", () => {
    expect(parseTradegate({ bid: 10, ask: 10.2, last: "-", close: null })?.price).toBe(10.1);
  });
  it("sin precios devuelve null", () => {
    expect(parseTradegate({ bid: "-", ask: "-" })).toBeNull();
    expect(parseTradegate(null)).toBeNull();
  });
});

describe("applyTradegate", () => {
  const yahoo = { symbol: "VWCE.DE", name: "VWCE", currency: "EUR", price: 170.06, changePct: 0.1, asOf: "x" };
  it("sustituye el precio de Yahoo por el de Tradegate", () => {
    const r = applyTradegate(yahoo, { price: 169.4, changePct: -0.28 }, "now");
    expect(r.used).toBe(true);
    expect(r.quote).toMatchObject({ price: 169.4, changePct: -0.28, asOf: "now", venue: "Tradegate" });
  });
  it("descarta precios que se alejan más de un 3 % (ISIN erróneo)", () => {
    expect(applyTradegate(yahoo, { price: 120, changePct: 0 }).used).toBe(false);
  });
  it("no toca activos que no cotizan en euros", () => {
    expect(applyTradegate({ ...yahoo, currency: "USD" }, { price: 170, changePct: 0 }).used).toBe(false);
  });
});
