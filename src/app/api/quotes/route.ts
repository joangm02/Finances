import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { env } from "@/lib/market/env";
import { getQuotes } from "@/lib/market";
import { cacheHeaders, errorResponse, rateLimited } from "@/lib/market/route-utils";

const schema = z
  .string()
  .min(1)
  .transform((s) => [...new Set(s.split(",").map((k) => k.trim()).filter(Boolean))])
  .pipe(z.array(z.string().max(80)).min(1).max(60));

/** GET /api/quotes?keys=yahoo:VWCE.DE,coingecko:bitcoin */
export async function GET(req: NextRequest) {
  const limited = rateLimited(req);
  if (limited) return limited;
  const parsed = schema.safeParse(req.nextUrl.searchParams.get("keys") ?? "");
  if (!parsed.success) return NextResponse.json({ error: "Parámetro keys no válido" }, { status: 400 });
  try {
    const data = await getQuotes(parsed.data);
    return NextResponse.json(data, { headers: cacheHeaders(env.quoteCacheSeconds) });
  } catch (e) {
    return errorResponse(e);
  }
}
