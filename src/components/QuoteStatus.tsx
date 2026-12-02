"use client";

import { time } from "@/lib/format";
import type { useQuotes } from "@/lib/client/hooks";
import { Notice, Spinner } from "./ui";

/** Estado de las cotizaciones: última actualización, botón de refresco y errores. */
export function QuoteStatus({ live, hasAssets }: { live: ReturnType<typeof useQuotes>; hasAssets: boolean }) {
  if (!hasAssets) return null;
  const failed = Object.keys(live.errors).length;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
        {live.isFetching ? (
          <span className="flex items-center gap-1.5">
            <Spinner /> Actualizando cotizaciones…
          </span>
        ) : live.updatedAt ? (
          <span>Cotizaciones de las {time(live.updatedAt)}</span>
        ) : null}
        <button
          type="button"
          className="text-accent hover:underline disabled:opacity-50"
          disabled={live.isFetching}
          onClick={() => void live.refetch()}
        >
          Actualizar
        </button>
      </div>
      {live.error && (
        <Notice tone="error">
          No se han podido obtener las cotizaciones: {live.error.message}. Se muestran valores a coste de compra.
        </Notice>
      )}
      {!live.error && failed > 0 && (
        <Notice tone="warn">
          {failed === 1 ? "Un activo no tiene" : `${failed} activos no tienen`} cotización ahora mismo; se valoran a
          coste de compra.
        </Notice>
      )}
    </div>
  );
}
