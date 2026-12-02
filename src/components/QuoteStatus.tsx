"use client";

import type { useQuotes } from "@/lib/client/hooks";
import { activatePricesUrl } from "@/lib/config";
import { time } from "@/lib/format";
import { IconBolt, IconRefresh } from "./icons";
import { Notice } from "./ui";

/** Estado de las cotizaciones: hora, refresco, tickers sin activar y errores. */
export function QuoteStatus({ live, hasAssets }: { live: ReturnType<typeof useQuotes>; hasAssets: boolean }) {
  if (!hasAssets) return null;
  const failed = Object.keys(live.errors).length - live.missingTickers.length;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className="relative flex h-2 w-2">
          {!live.error && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gain opacity-60" />}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${live.error ? "bg-loss" : "bg-gain"}`} />
        </span>
        <span>
          {live.isFetching
            ? "Actualizando precios…"
            : live.feedUpdatedAt
              ? `Bolsa ${time(live.feedUpdatedAt)} · cripto ${time(live.updatedAt)}`
              : live.updatedAt
                ? `Precios de las ${time(live.updatedAt)}`
                : "Cargando precios…"}
        </span>
        <button
          type="button"
          className="grid h-6 w-6 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-text disabled:opacity-50"
          disabled={live.isFetching}
          onClick={() => void live.refetch()}
          aria-label="Actualizar precios"
        >
          <IconRefresh width={14} height={14} className={live.isFetching ? "animate-spin" : ""} />
        </button>
      </div>

      {live.missingTickers.length > 0 && (
        <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
            <IconBolt />
          </div>
          <div className="flex-1 text-sm">
            <p className="font-semibold">Activa los precios de {live.missingTickers.join(", ")}</p>
            <p className="text-muted">
              Se abre GitHub con todo rellenado: pulsa <b>Create</b> y en unos minutos tendrás sus precios. Mientras, se
              valoran a tu precio medio.
            </p>
          </div>
          <a href={activatePricesUrl(live.missingTickers)} target="_blank" rel="noreferrer" className="btn-primary">
            Activar precios
          </a>
        </div>
      )}

      {live.error && <Notice tone="error">No se han podido obtener los precios: {live.error.message}</Notice>}
      {!live.error && failed > 0 && (
        <Notice tone="error">
          {failed === 1 ? "Un activo no tiene" : `${failed} activos no tienen`} precio ahora mismo; se valoran a tu precio
          medio.
        </Notice>
      )}
    </div>
  );
}
