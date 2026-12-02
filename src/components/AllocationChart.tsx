"use client";

import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { money, pct } from "@/lib/format";
import type { PositionValuation } from "@/lib/portfolio";
import { ASSET_TYPE_LABEL } from "@/lib/types";
import { Segmented } from "./ui";

/** Paleta categórica legible en modo claro y oscuro. */
const COLORS = ["#4c78e0", "#2fa37a", "#e0a43c", "#d1584f", "#8e6cd8", "#3fa9c4", "#c46aa8", "#7a8a3a", "#8a94a3"];
const MAX_SLICES = 8;

type By = "asset" | "type";

export function AllocationChart({ rows }: { rows: PositionValuation[] }) {
  const [by, setBy] = useState<By>("asset");
  const open = rows.filter((r) => r.quantity > 0 && r.valueBase > 0);
  const total = open.reduce((a, r) => a + r.valueBase, 0);

  let slices: { name: string; value: number }[];
  if (by === "type") {
    const m = new Map<string, number>();
    for (const r of open) m.set(ASSET_TYPE_LABEL[r.asset.type], (m.get(ASSET_TYPE_LABEL[r.asset.type]) ?? 0) + r.valueBase);
    slices = [...m].map(([name, value]) => ({ name, value }));
  } else {
    slices = open.map((r) => ({ name: r.asset.symbol, value: r.valueBase }));
  }
  slices.sort((a, b) => b.value - a.value);
  if (slices.length > MAX_SLICES) {
    const rest = slices.slice(MAX_SLICES - 1).reduce((a, s) => a + s.value, 0);
    slices = [...slices.slice(0, MAX_SLICES - 1), { name: "Otros", value: rest }];
  }

  return (
    <section className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Reparto</h2>
        <Segmented
          label="Agrupar por"
          value={by}
          onChange={setBy}
          options={[
            { value: "asset", label: "Activo" },
            { value: "type", label: "Tipo" },
          ]}
        />
      </div>
      {slices.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Sin posiciones abiertas.</p>
      ) : (
        <div className="flex flex-col items-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
          <div className="h-44 w-44 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="100%"
                  paddingAngle={slices.length > 1 ? 1.5 : 0}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {slices.map((s, i) => (
                    <Cell key={s.name} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
                  formatter={(v) => [`${money(Number(v))} · ${pct(Number(v) / total, { sign: false })}`]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="tabular w-full space-y-1.5 text-sm">
            {slices.map((s, i) => (
              <li key={s.name} className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="text-muted">{pct(s.value / total, { sign: false })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
