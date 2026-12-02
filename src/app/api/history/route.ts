import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { env } from "@/lib/market/env";
import { getHistory } from "@/lib/market";
import { cacheHeaders, errorResponse, rateLimited } from "@/lib/market/route-utils";
import { isoDate } from "@/lib/schemas";

const schema = z.object({ key: z.string().min(3).max(80), from: isoDate });

/** GET /api/history?key=yahoo:VWCE.DE&from=2023-01-01 */
export async function GET(req: NextRequest) {
  const limited = rateLimited(req);
  if (limited) return limited;
  const sp = req.nextUrl.searchParams;
  const parsed = schema.safeParse({ key: sp.get("key"), from: sp.get("from") });
  if (!parsed.success) return NextResponse.json({ error: "Parámetros no válidos" }, { status: 400 });
  try {
    const data = await getHistory(parsed.data.key, parsed.data.from);
    return NextResponse.json(data, { headers: cacheHeaders(env.historyCacheSeconds) });
  } catch (e) {
    return errorResponse(e);
  }
}
