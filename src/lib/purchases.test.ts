import { describe, expect, it } from "vitest";
import { datesOf, monthlyDates, splitQuantity } from "./purchases";

describe("monthlyDates", () => {
  it("genera una fecha al mes hasta el final", () => {
    expect(monthlyDates("2026-09-05", "2026-12-02")).toEqual(["2026-09-05", "2026-10-05", "2026-11-05"]);
  });
  it("incluye el último mes si el día ya ha llegado", () => {
    expect(monthlyDates("2026-10-02", "2026-12-02")).toEqual(["2026-10-02", "2026-11-02", "2026-12-02"]);
  });
  it("usa el último día en meses cortos y vuelve al día original", () => {
    expect(monthlyDates("2026-01-31", "2026-04-30")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });
  it("cruza de año", () => {
    expect(monthlyDates("2025-11-15", "2026-01-20")).toEqual(["2025-11-15", "2025-12-15", "2026-01-15"]);
  });
});

describe("splitQuantity", () => {
  it("reparte en partes que suman el total", () => {
    const parts = splitQuantity(10, 3);
    expect(parts).toHaveLength(3);
    expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(10, 10);
  });
  it("una sola parte devuelve el total", () => {
    expect(splitQuantity(4.5, 1)).toEqual([4.5]);
  });
});

describe("datesOf", () => {
  it("ordena y quita duplicados", () => {
    expect(datesOf({ mode: "many", date: "", dates: ["2026-03-01", "2026-01-01", "2026-03-01", ""] })).toEqual([
      "2026-01-01",
      "2026-03-01",
    ]);
  });
  it("sin fecha devuelve vacío", () => {
    expect(datesOf({ mode: "none", date: "2026-01-01", dates: [] })).toEqual([]);
  });
});
