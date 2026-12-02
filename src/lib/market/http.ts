import { UpstreamError } from "./types";

const UA = "Mozilla/5.0 (compatible; FinancesApp/0.1)";

/**
 * GET JSON con timeout y reintentos con espera exponencial ante 429 y 5xx.
 * Respeta la cabecera Retry-After si el proveedor la envía (hasta 5 s).
 */
export async function fetchJson<T>(
  url: string,
  init: { headers?: Record<string, string>; timeoutMs?: number; retries?: number } = {},
): Promise<T> {
  const { headers = {}, timeoutMs = 8_000, retries = 2 } = init;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/json", ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      if (res.ok) return (await res.json()) as T;
      const retryable = res.status === 429 || res.status >= 500;
      lastError = new UpstreamError(
        res.status === 429
          ? "El proveedor de datos ha limitado las peticiones"
          : res.status === 404
            ? "Símbolo no encontrado"
            : `Error del proveedor (${res.status})`,
        res.status,
      );
      if (!retryable || attempt === retries) break;
      const retryAfter = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 5) * 1000 : 500 * 2 ** attempt);
    } catch (err) {
      lastError =
        err instanceof UpstreamError
          ? err
          : new UpstreamError(
              err instanceof Error && err.name === "TimeoutError" ? "El proveedor no responde" : "Error de red",
              502,
            );
      if (attempt === retries) break;
      await sleep(500 * 2 ** attempt);
    }
  }
  throw lastError;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
