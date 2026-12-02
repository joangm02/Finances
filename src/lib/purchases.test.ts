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

import { planPurchases, planSchedule, planTotals } from "./purchases";

describe("planSchedule", () => {
  it("cada tramo dura hasta el inicio del siguiente; 0 € es una pausa", () => {
    const s = planSchedule(
      {
        periods: [
          { from: "2026-01-05", amount: 100 },
          { from: "2026-03-05", amount: 0 },
          { from: "2026-05-05", amount: 200 },
        ],
      },
      "2026-06-30",
    );
    expect(s).toEqual([
      { date: "2026-01-05", amount: 100 },
      { date: "2026-02-05", amount: 100 },
      { date: "2026-05-05", amount: 200 },
      { date: "2026-06-05", amount: 200 },
    ]);
  });
  it("respeta la fecha de fin", () => {
    expect(planSchedule({ periods: [{ from: "2026-01-10", amount: 50 }], end: "2026-02-20" }, "2026-12-01")).toHaveLength(2);
  });
});

describe("planPurchases", () => {
  // Sábado 2026-01-03 → se ejecuta el lunes 2026-01-05.
  const points = [
    { date: "2026-01-02", close: 100 },
    { date: "2026-01-05", close: 110 },
    { date: "2026-02-03", close: 125 },
  ];
  it("ejecuta en el siguiente día con cotización y calcula las acciones", () => {
    const { buys, missing } = planPurchases(
      { periods: [{ from: "2026-01-03", amount: 220 }] },
      points,
      () => 1,
      "2026-02-03",
    );
    expect(missing).toEqual([]);
    expect(buys.map((b) => [b.date, b.price, b.quantity])).toEqual([
      ["2026-01-05", 110, 2],
      ["2026-02-03", 125, 1.76],
    ]);
    expect(planTotals(buys)).toMatchObject({ invested: 440, quantity: 3.76 });
  });
  it("convierte con el cambio del día si el activo cotiza en otra divisa", () => {
    const { buys } = planPurchases({ periods: [{ from: "2026-01-05", amount: 100 }] }, points, () => 0.5, "2026-01-20");
    expect(buys[0]!.quantity).toBeCloseTo(100 / 55, 6);
  });
  it("sin cotización posterior usa la última conocida; antes del histórico, la marca como pendiente", () => {
    const r = planPurchases({ periods: [{ from: "2025-12-03", amount: 100 }] }, points, () => 1, "2026-03-04");
    expect(r.missing).toEqual(["2025-12-03"]);
    expect(r.buys.at(-1)).toMatchObject({ scheduled: "2026-03-03", date: "2026-03-03", price: 125 });
  });
});
