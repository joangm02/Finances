"use client";

import { useEffect, useRef } from "react";
import { fetchHistory } from "@/lib/client/api";
import { useLocalData } from "@/lib/client/hooks";
import { today } from "@/lib/dates";
import { makeLookup } from "@/lib/series";
import { planNeedsSync, planPurchases, planSchedule } from "@/lib/purchases";
import { savePlan } from "@/lib/repo";
import { fxSymbol, marketKey, type Asset } from "@/lib/types";

/**
 * Amplía los planes mensuales activos: cuando llega una nueva aportación (o ya hay cotización
 * de una que se calculó con precio provisional), recalcula las compras del plan con los precios
 * reales. Se ejecuta una vez por activo y sesión; no pinta nada.
 */
export function PlanSync() {
  const { assets } = useLocalData();
  const done = useRef(new Set<string>());

  useEffect(() => {
    const t = today();
    for (const a of assets ?? []) {
      if (!a.plan || a.plan.end || done.current.has(a.id) || !planNeedsSync(a.plan, t)) continue;
      done.current.add(a.id);
      void sync(a, t).catch(() => {
        // Sin precios ahora mismo: se reintentará en la próxima visita.
      });
    }
  }, [assets]);

  return null;
}

async function sync(asset: Asset, t: string) {
  const plan = asset.plan!;
  const from = planSchedule(plan, t)[0]?.date;
  if (!from) return;
  const history = await fetchHistory(marketKey(asset), from);
  let fxAt: (d: string) => number = () => 1;
  if (asset.currency !== "EUR") {
    const fx = await fetchHistory(`yahoo:${fxSymbol(asset.currency)}`, from);
    if (!fx.points.length) return;
    const lookup = makeLookup(fx.points);
    const first = fx.points[0]!.close;
    fxAt = (d) => lookup(d) ?? first;
  }
  const { buys } = planPurchases(plan, history.points, fxAt, t);
  if (buys.length) await savePlan(asset, plan, buys);
}
