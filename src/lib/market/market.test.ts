import { afterEach, describe, expect, it, vi } from "vitest";
import { cached, clearCache } from "./cache";
import { feedFileName, searchFeed, type FeedIndex } from "./feed";
import { parseKey } from "./types";

afterEach(() => clearCache());

describe("cached", () => {
  it("reutiliza el valor dentro del TTL y agrupa peticiones simultáneas", async () => {
    const load = vi.fn(async () => 42);
    const [a, b] = await Promise.all([cached("k", 60, load), cached("k", 60, load)]);
    expect([a, b]).toEqual([42, 42]);
    expect(await cached("k", 60, load)).toBe(42);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("devuelve el valor anterior si el proveedor falla al refrescar", async () => {
    vi.useFakeTimers();
    await cached("k2", 1, async () => "viejo");
    vi.advanceTimersByTime(2_000);
    vi.useRealTimers();
    expect(await cached("k2", 1, async () => Promise.reject(new Error("caído")))).toBe("viejo");
  });
});

describe("feed", () => {
  const index: FeedIndex = {
    updatedAt: "2026-12-02T10:00:00Z",
    baseCurrency: "EUR",
    errors: {},
    quotes: {
      "VWCE.DE": {
        symbol: "VWCE.DE",
        name: "Vanguard FTSE All-World UCITS ETF",
        currency: "EUR",
        price: 170,
        changePct: 0.1,
        asOf: "2026-12-02T10:00:00Z",
      },
      "USDEUR=X": { symbol: "USDEUR=X", name: "USD/EUR", currency: "EUR", price: 0.92, changePct: 0, asOf: "" },
    },
  };

  it("nombre de archivo seguro igual que el script", () => {
    expect(feedFileName("USDEUR=X")).toBe("USDEUR_X.json");
    expect(feedFileName("VWCE.DE")).toBe("VWCE.DE.json");
  });

  it("busca por nombre o símbolo, sin tipos de cambio", () => {
    expect(searchFeed(index, "vanguard").map((r) => r.providerId)).toEqual(["VWCE.DE"]);
    expect(searchFeed(index, "usd")).toEqual([]);
    expect(searchFeed(index, "vwce")[0]?.type).toBe("etf");
  });
});

describe("parseKey", () => {
  it("separa proveedor e id", () => {
    expect(parseKey("yahoo:USDEUR=X")).toEqual({ provider: "yahoo", id: "USDEUR=X" });
    expect(parseKey("coingecko:bitcoin")).toEqual({ provider: "coingecko", id: "bitcoin" });
    expect(parseKey("otro:x")).toBeNull();
  });
});

describe("exchangeLabel", () => {
  it("traduce el sufijo de Yahoo a la bolsa", async () => {
    const { exchangeLabel } = await import("./feed");
    expect(exchangeLabel("VUAA.DE")).toBe("Xetra");
    expect(exchangeLabel("SAN.MC")).toBe("Madrid");
    expect(exchangeLabel("AAPL")).toBe("EE. UU.");
    expect(exchangeLabel("BRK-B")).toBe("EE. UU.");
  });
});
