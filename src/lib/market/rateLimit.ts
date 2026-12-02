import { env } from "./env";

const WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; reset: number }>();

/**
 * Límite de peticiones por IP con ventana fija de 1 minuto.
 * Es por instancia (en Vercel cada instancia lleva su cuenta): sirve para frenar
 * abusos y proteger la cuota de los proveedores, no como control estricto.
 */
export function checkRateLimit(ip: string, limit = env.rateLimitPerMinute): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }
  const h = hits.get(ip);
  if (!h || h.reset <= now) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return { ok: true, retryAfter: 0 };
  }
  h.count++;
  return { ok: h.count <= limit, retryAfter: Math.ceil((h.reset - now) / 1000) };
}
