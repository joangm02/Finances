import { describe, expect, it } from "vitest";
import { computePosition, valuePortfolio } from "./portfolio";
import type { Asset, Transaction } from "./types";

const asset = (over: Partial<Asset> = {}): Asset => ({
  id: "a1",
  provider: "yahoo",
  providerId: "VWCE.DE",
  symbol: "VWCE",
  name: "Vanguard FTSE All-World",
  type: "etf",
  currency: "EUR",
  createdAt: "2024-01-01T00:00:00Z",
  ...over,
});

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`,
  assetId: "a1",
  side: "buy",
  date: "2024-01-10",
  quantity: 1,
  price: 100,
  fee: 0,
  createdAt: `2024-01-01T00:00:${String(n).padStart(2, "0")}Z`,
  ...over,
});

describe("computePosition", () => {
  it("una sola compra (modo cantidad + precio medio)", () => {
    const p = computePosition(asset(), [tx({ quantity: 10, price: 100 })]);
    expect(p.quantity).toBe(10);
    expect(p.avgPrice).toBe(100);
    expect(p.costBase).toBe(1000);
  });

  it("precio medio ponderado con varias compras y comisiones", () => {
    const p = computePosition(asset(), [
      tx({ quantity: 10, price: 100, fee: 2 }),
      tx({ quantity: 10, price: 120, fee: 2, date: "2024-02-01" }),
    ]);
    expect(p.quantity).toBe(20);
    expect(p.avgPrice).toBeCloseTo(2204 / 20);
  });

  it("una venta consume primero las compras más antiguas (FIFO)", () => {
    const p = computePosition(asset(), [
      tx({ quantity: 10, price: 100 }),
      tx({ quantity: 10, price: 200, date: "2024-02-01" }),
      tx({ side: "sell", quantity: 5, price: 180, fee: 1, date: "2024-03-01" }),
    ]);
    expect(p.quantity).toBe(15);
    // Quedan 5 a 100 y 10 a 200.
    expect(p.costBase).toBeCloseTo(2500);
    expect(p.avgPrice).toBeCloseTo(2500 / 15);
    // Se venden 5 del primer lote (a 100).
    expect(p.realizedBase).toBeCloseTo(5 * 180 - 1 - 5 * 100);
    expect(p.sales).toHaveLength(1);
    expect(p.sales[0]).toMatchObject({ date: "2024-03-01", quantity: 5 });
  });

  it("una venta que cruza varios lotes", () => {
    const p = computePosition(asset(), [
      tx({ quantity: 10, price: 100 }),
      tx({ quantity: 10, price: 200, date: "2024-02-01" }),
      tx({ side: "sell", quantity: 15, price: 250, date: "2024-03-01" }),
    ]);
    expect(p.quantity).toBe(5);
    expect(p.costBase).toBeCloseTo(1000);
    expect(p.realizedBase).toBeCloseTo(15 * 250 - (10 * 100 + 5 * 200));
  });

  it("en otra divisa: coste al cambio de la compra y venta al cambio de la venta", () => {
    const usd = asset({ currency: "USD" });
    const fxAt = (_c: string, d: string) => (d < "2024-02-01" ? 0.9 : 0.8);
    const p = computePosition(
      usd,
      [tx({ quantity: 10, price: 100 }), tx({ side: "sell", quantity: 10, price: 120, date: "2024-03-01" })],
      fxAt,
    );
    // Vende 1200 $ × 0,8 = 960 € con coste 1000 $ × 0,9 = 900 € → +60 € (aunque en $ se ganan 200).
    expect(p.realizedBase).toBeCloseTo(60);
  });

  it("vender todo deja la posición a cero; vender de más se limita", () => {
    const p = computePosition(asset(), [
      tx({ quantity: 2, price: 100 }),
      tx({ side: "sell", quantity: 5, price: 110, date: "2024-02-01" }),
    ]);
    expect(p.quantity).toBe(0);
    expect(p.costBase).toBe(0);
    expect(p.realizedBase).toBeCloseTo(20);
  });

  it("convierte el coste a la divisa base con el tipo de cambio de la fecha de compra", () => {
    const usd = asset({ currency: "USD" });
    const fxAt = (_c: string, d: string) => (d < "2024-02-01" ? 0.9 : 0.8);
    const p = computePosition(
      usd,
      [tx({ quantity: 1, price: 100 }), tx({ quantity: 1, price: 100, date: "2024-03-01" })],
      fxAt,
    );
    expect(p.cost).toBe(200);
    expect(p.costBase).toBeCloseTo(170);
  });
});

describe("valuePortfolio", () => {
  it("calcula valor, plusvalía latente, pesos y variación diaria", () => {
    const a = asset();
    const b = asset({ id: "b1", provider: "coingecko", providerId: "bitcoin", type: "crypto" });
    const { rows, totals } = valuePortfolio(
      [a, b],
      [tx({ quantity: 10, price: 100 }), tx({ assetId: "b1", quantity: 1, price: 1000 })],
      { a1: { price: 110, fx: 1, changePct: 10 }, b1: { price: 900, fx: 1 } },
    );
    expect(totals.valueBase).toBe(2000);
    expect(totals.costBase).toBe(2000);
    expect(totals.unrealizedBase).toBe(0);
    expect(rows[0]!.unrealizedPct).toBeCloseTo(0.1);
    expect(rows[1]!.unrealizedPct).toBeCloseTo(-0.1);
    expect(rows[0]!.weight).toBeCloseTo(0.55);
    expect(rows[0]!.dayChangeBase).toBeCloseTo(100);
  });

  it("sin cotización usa el coste base y lo marca", () => {
    const { rows, totals } = valuePortfolio([asset()], [tx({ quantity: 2, price: 50 })], {});
    expect(rows[0]!.hasQuote).toBe(false);
    expect(totals.valueBase).toBe(100);
    expect(totals.missingQuotes).toBe(1);
  });
});

describe("precio medio en euros de un activo en USD", () => {
  it("usa el cambio fijado (fxRate) en vez del cambio del día", () => {
    const usd = asset({ currency: "USD" });
    // 10 acciones a 100 € → guardado como 100/0,8 = 125 USD con fxRate 0,8
    const txs = [tx({ quantity: 10, price: 125, fxRate: 0.8 })];
    const s = computePosition(usd, txs, () => 0.9);
    expect(s.costBase).toBeCloseTo(1000);
    expect(s.cost).toBeCloseTo(1250);
  });
});
