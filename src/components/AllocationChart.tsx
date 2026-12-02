"use client";

import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { pct } from "@/lib/format";
import type { PositionValuation } from "@/lib/portfolio";
import { ASSET_TYPE_LABEL, type AssetType } from "@/lib/types";
import { Segmented } from "./ui";

const PALETTE = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#0ea5e9", "#f97316", "#a855f7", "#14b8a6"];
const TYPE_COLORS: Record<AssetType, string> = { etf: "#6366f1", stock: "#0ea5e9", crypto: "#f59e0b" };
const MAX_SLICES = 7;

type By = "asset" | "type";

export function AllocationChart({ rows }: { rows: PositionValuation[] }) {
  const [by, setBy] = useState<By>("asset");
  const open = rows.filter((r) => r.quantity > 0 && r.valueBase > 0);
  const total = open.reduce((a, r) => a + r.valueBase, 0);

  let slices: { name: string; value: number; color: string }[];
  if (by === "type") {
    const m = new Map<AssetType, number>();
    for (const r of open) m.set(r.asset.type, (m.get(r.asset.type) ?? 0) + r.valueBase);
    slices = [...m].map(([t, value]) => ({ name: ASSET_TYPE_LABEL[t], value, color: TYPE_COLORS[t] }));
  } else {
    slices = open.map((r) => ({ name: r.asset.symbol, value: r.valueBase, color: "" }));
  }
  slices.sort((a, b) => b.value - a.value);
  if (slices.length > MAX_SLICES) {
    const rest = slices.slice(MAX_SLICES - 1).reduce((a, s) => a + s.value, 0);
    slices = [...slices.slice(0, MAX_SLICES - 1), { name: "Otros", value: rest, color: "#94a3b8" }];
  }
  // Por activo: colores por orden de peso, de una paleta con tonos bien separados.
  if (by === "asset") slices.forEach((s, i) => s.name !== "Otros" && (s.color = PALETTE[i % PALETTE.length]!));

  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold">Reparto</h2>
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
        <>
          <div className="relative mx-auto h-44 w-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="70%"
                  outerRadius="100%"
                  paddingAngle={slices.length > 1 ? 2 : 0}
                  cornerRadius={6}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {slices.map((s) => (
                    <Cell key={s.name} fill={s.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="text-2xl font-extrabold">{open.length}</p>
                <p className="text-[11px] text-muted">{open.length === 1 ? "activo" : "activos"}</p>
              </div>
            </div>
          </div>
          <div className="mt-4 flex h-2 overflow-hidden rounded-full">
            {slices.map((s) => (
              <div key={s.name} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} />
            ))}
          </div>
          <ul className="tabular mt-3 space-y-1.5 text-sm">
            {slices.map((s) => (
              <li key={s.name} className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="truncate font-medium">{s.name}</span>
                </span>
                <span className="text-muted">{pct(s.value / total, { sign: false })}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
