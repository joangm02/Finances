import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit } from "./rateLimit";
import { UpstreamError } from "./types";

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/** Devuelve una respuesta 429 si la IP supera el límite, o null si puede seguir. */
export function rateLimited(req: NextRequest): NextResponse | null {
  const { ok, retryAfter } = checkRateLimit(clientIp(req));
  if (ok) return null;
  return NextResponse.json(
    { error: "Demasiadas peticiones. Espera un momento." },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

/** Cabecera de caché para el CDN de Vercel (y navegadores). */
export function cacheHeaders(seconds: number): Record<string, string> {
  return { "Cache-Control": `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 5}` };
}

export function errorResponse(e: unknown): NextResponse {
  const status = e instanceof UpstreamError ? (e.status === 404 ? 404 : e.status === 429 ? 503 : 502) : 500;
  const message = e instanceof Error ? e.message : "Error desconocido";
  return NextResponse.json({ error: message }, { status });
}
