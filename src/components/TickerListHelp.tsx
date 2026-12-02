import { TICKERS_EDIT_URL } from "@/lib/config";

/** Explica cómo añadir un ticker a la lista que publica la GitHub Action. */
export function TickerListHelp({ symbols }: { symbols: string[] }) {
  return (
    <div className="space-y-2 text-sm">
      <p>
        {symbols.length === 1 ? (
          <>
            <strong>{symbols[0]}</strong> todavía no tiene precios.
          </>
        ) : (
          <>
            Estos tickers todavía no tienen precios: <strong>{symbols.join(", ")}</strong>.
          </>
        )}{" "}
        Los precios de acciones y ETFs los publica una tarea automática de GitHub para los símbolos de{" "}
        <code className="rounded bg-surface px-1">data/tickers.json</code>.
      </p>
      <ol className="list-decimal space-y-0.5 pl-5 text-muted">
        <li>Abre la lista en GitHub (con tu sesión iniciada).</li>
        <li>
          Añade {symbols.length === 1 ? "el símbolo" : "los símbolos"} entre comillas, p. ej.{" "}
          <code className="rounded bg-surface px-1">&quot;{symbols[0] ?? "VWCE.DE"}&quot;,</code>
        </li>
        <li>Pulsa “Commit changes”. En unos 2–3 minutos la web se actualiza con los precios.</li>
      </ol>
      <a href={TICKERS_EDIT_URL} target="_blank" rel="noreferrer" className="btn-primary inline-flex">
        Editar data/tickers.json en GitHub ↗
      </a>
    </div>
  );
}
