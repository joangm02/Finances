import { describe, expect, it } from "vitest";
import { rangeStart } from "./dates";
import { buildWealthSeries, earliestDate } from "./history";
import { identityFx } from "./portfolio";
import type { Asset, Transaction } from "./types";

const asset: Asset = {
  id: "a1",
  provider: "yahoo",
  providerId: "AAA",
  symbol: "AAA",
  name: "AAA",
  type: "stock",
  currency: "EUR",
  createdAt: "2024-01-01T00:00:00Z",
};

const tx = (over: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(),
  assetId: "a1",
  side: "buy",
  date: "2024-01-02",
  quantity: 10,
  price: 10,
  fee: 0,
  createdAt: "2024-01-01T00:00:00Z",
  ...over,
});

describe("buildWealthSeries", () => {
  it("valora cada día con el último cierre conocido (fines de semana incluidos)", () => {
    const s = buildWealthSeries({
      assets: [asset],
      transactions: [tx({})],
      prices: {
        a1: [
          { date: "2024-01-02", close: 10 },
          { date: "2024-01-05", close: 12 }, // viernes
          { date: "2024-01-08", close: 11 }, // lunes
        ],
      },
      fxAt: identityFx,
      from: "2024-01-01",
      to: "2024-01-08",
    });
    expect(s.map((p) => p.value)).toEqual([0, 100, 100, 100, 120, 120, 120, 110]);
    expect(s.map((p) => p.invested)).toEqual([0, 100, 100, 100, 100, 100, 100, 100]);
  });

  it("usa el precio del movimiento si aún no hay cierres y el precio en vivo para el último día", () => {
    const s = buildWealthSeries({
      assets: [asset],
      transactions: [tx({ price: 9 }), tx({ side: "sell", quantity: 5, price: 20, date: "2024-01-03" })],
      prices: {},
      fxAt: identityFx,
      from: "2024-01-02",
      to: "2024-01-04",
      latest: { a1: 30 },
    });
    expect(s).toEqual([
      { date: "2024-01-02", value: 90, invested: 90 },
      { date: "2024-01-03", value: 100, invested: 45 },
      { date: "2024-01-04", value: 150, invested: 45 },
    ]);
  });

  it("tiene en cuenta los movimientos anteriores al inicio del rango", () => {
    const s = buildWealthSeries({
      assets: [asset],
      transactions: [tx({ date: "2023-06-01" })],
      prices: { a1: [{ date: "2023-12-29", close: 15 }] },
      fxAt: identityFx,
      from: "2024-01-01",
      to: "2024-01-01",
    });
    expect(s).toEqual([{ date: "2024-01-01", value: 150, invested: 100 }]);
  });
});

describe("rangeStart", () => {
  it("no empieza antes del primer movimiento", () => {
    expect(rangeStart("1A", "2024-06-15", "2024-03-01")).toBe("2024-03-01");
    expect(rangeStart("1M", "2024-06-15", "2020-01-01")).toBe("2024-05-15");
    expect(rangeStart("YTD", "2024-06-15", "2020-01-01")).toBe("2024-01-01");
  });
});

describe("altas sin fecha (cantidad + precio medio)", () => {
  it("se valoran como si se tuvieran desde el inicio del rango", () => {
    const s = buildWealthSeries({
      assets: [asset],
      transactions: [tx({ date: "2024-01-10", undated: true, quantity: 2, price: 50 })],
      prices: { a1: [{ date: "2024-01-01", close: 40 }] },
      fxAt: identityFx,
      from: "2024-01-01",
      to: "2024-01-02",
      latest: { a1: 60 },
    });
    expect(s).toEqual([
      { date: "2024-01-01", value: 80, invested: 100 },
      { date: "2024-01-02", value: 120, invested: 100 },
    ]);
  });

  it("earliestDate retrocede para altas sin fecha y respeta las fechadas", () => {
    expect(earliestDate([tx({ date: "2024-05-01", undated: true })], "2024-05-01", 30)).toBe("2024-04-01");
    expect(earliestDate([tx({ date: "2020-01-01" }), tx({ undated: true })], "2024-05-01", 30)).toBe("2020-01-01");
    expect(earliestDate([], "2024-05-01")).toBeNull();
  });
});
