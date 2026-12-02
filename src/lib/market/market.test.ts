import { afterEach, describe, expect, it, vi } from "vitest";
import { cached, clearCache } from "./cache";
import { checkRateLimit } from "./rateLimit";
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

describe("checkRateLimit", () => {
  it("bloquea al superar el límite por IP", () => {
    expect(checkRateLimit("1.1.1.1", 2).ok).toBe(true);
    expect(checkRateLimit("1.1.1.1", 2).ok).toBe(true);
    expect(checkRateLimit("1.1.1.1", 2).ok).toBe(false);
    expect(checkRateLimit("2.2.2.2", 2).ok).toBe(true);
  });
});

describe("parseKey", () => {
  it("separa proveedor e id", () => {
    expect(parseKey("yahoo:USDEUR=X")).toEqual({ provider: "yahoo", id: "USDEUR=X" });
    expect(parseKey("coingecko:bitcoin")).toEqual({ provider: "coingecko", id: "bitcoin" });
    expect(parseKey("otro:x")).toBeNull();
  });
});
