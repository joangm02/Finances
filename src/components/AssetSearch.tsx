"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { fetchSearch } from "@/lib/client/api";
import type { SearchResult } from "@/lib/market/types";
import { ASSET_TYPE_LABEL } from "@/lib/types";
import { Badge, Notice, Spinner } from "./ui";

export function AssetSearch({ onPick }: { onPick: (r: SearchResult) => void }) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);

  const search = useQuery({
    queryKey: ["search", q.toLowerCase()],
    queryFn: () => fetchSearch(q),
    enabled: q.length >= 2,
    staleTime: 60 * 60_000,
  });

  return (
    <div className="space-y-3">
      <div>
        <label className="label" htmlFor="asset-search">
          Busca por nombre o ticker
        </label>
        <input
          id="asset-search"
          data-autofocus
          className="input"
          placeholder="p. ej. Vanguard, AAPL, bitcoin"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {search.isFetching && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> Buscando…
        </p>
      )}
      {search.error && <Notice tone="error">{search.error.message}</Notice>}
      {search.data && search.data.length === 0 && <Notice>Sin resultados para “{q}”.</Notice>}
      <p className="text-xs text-muted">
        Las cripto se buscan en CoinGecko. Las acciones y ETFs, entre los tickers de la lista de precios; si el tuyo no
        aparece, introdúcelo manualmente con su símbolo de Yahoo Finance.
      </p>
      {search.data && search.data.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {search.data.map((r) => (
            <li key={`${r.provider}:${r.providerId}`}>
              <button
                type="button"
                onClick={() => onPick(r)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-surface-2"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {r.providerId}
                    {r.exchange ? ` · ${r.exchange}` : ""}
                  </span>
                </span>
                <Badge>{ASSET_TYPE_LABEL[r.type]}</Badge>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
