"use client";

import { Area, ComposedChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money, shortDate } from "@/lib/format";
import type { WealthPoint } from "@/lib/history";

/** Evolución del patrimonio (área) frente al capital invertido (línea discontinua). */
export function WealthChart({ data }: { data: WealthPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="wealthFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-value)" stopOpacity={0.28} />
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
          tickFormatter={(v: number) => money(v, undefined, { compact: true })}
          tick={{ fill: "var(--muted)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          width={64}
          domain={["auto", "auto"]}
        />
        <Tooltip
          contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
          labelFormatter={(d) => shortDate(String(d))}
          formatter={(v, name) => [money(Number(v)), name === "value" ? "Patrimonio" : "Invertido"]}
        />
        <Area
          type="monotone"
          dataKey="value"
          stroke="var(--chart-value)"
          strokeWidth={2}
          fill="url(#wealthFill)"
          isAnimationActive={false}
        />
        <Line
          type="stepAfter"
          dataKey="invested"
          stroke="var(--chart-invested)"
          strokeWidth={1.5}
          strokeDasharray="5 4"
          dot={false}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
