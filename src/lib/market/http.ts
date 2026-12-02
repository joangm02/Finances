import { MarketError } from "./types";

/**
 * GET JSON desde el navegador con timeout y reintentos (espera exponencial)
 * ante 429 y 5xx. Sin cabeceras propias para evitar peticiones "preflight" CORS.
 */
export async function fetchJson<T>(url: string, init: { timeoutMs?: number; retries?: number } = {}): Promise<T> {
  const { timeoutMs = 10_000, retries = 2 } = init;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return (await res.json()) as T;
      lastError = new MarketError(
        res.status === 429
          ? "El proveedor de datos ha limitado las peticiones; reintenta en un minuto"
          : res.status === 404
            ? "No encontrado"
            : `Error del proveedor (${res.status})`,
        res.status,
      );
      if (res.status !== 429 && res.status < 500) break;
    } catch (err) {
      lastError =
        err instanceof MarketError
          ? err
          : new MarketError(
              err instanceof Error && err.name === "TimeoutError" ? "El proveedor no responde" : "Sin conexión",
              0,
            );
    }
    if (attempt < retries) await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
  throw lastError;
}
