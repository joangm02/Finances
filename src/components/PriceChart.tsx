"use client";

import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money, price, shortDate } from "@/lib/format";
import type { PricePoint } from "@/lib/types";

/** Cotización histórica de un activo con su precio medio de compra como referencia. */
export function PriceChart({ points, avgPrice, currency }: { points: PricePoint[]; avgPrice?: number; currency: string }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-value)" stopOpacity={0.25} />
            <stop offset="100%" stopColor="var(--chart-value)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="date"
          tickFormatter={(d: string) => shortDate(d).replace(/ \d{4}$/, "")}
          tick={{ fill: "var(--muted)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          minTickGap={40}
        />
        <YAxis
          domain={["auto", "auto"]}
          tickFormatter={(v: number) => (Math.abs(v) >= 1000 ? money(v, currency, { compact: true }) : price(v, currency))}
          tick={{ fill: "var(--muted)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          width={80}
        />
        <Tooltip
          contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }}
          labelFormatter={(d) => shortDate(String(d))}
          formatter={(v) => [price(Number(v), currency), "Cierre"]}
        />
        {avgPrice ? (
          <ReferenceLine
            y={avgPrice}
            stroke="var(--chart-invested)"
            strokeDasharray="4 4"
            ifOverflow="extendDomain"
            label={{ value: "Precio medio", position: "insideTopLeft", fill: "var(--muted)", fontSize: 11 }}
          />
        ) : null}
        <Area type="monotone" dataKey="close" stroke="var(--chart-value)" strokeWidth={2} fill="url(#priceFill)" isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
