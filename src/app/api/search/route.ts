import { NextResponse, type NextRequest } from "next/server";
import { search } from "@/lib/market";
import { cacheHeaders, errorResponse, rateLimited } from "@/lib/market/route-utils";

/** GET /api/search?q=vanguard */
export async function GET(req: NextRequest) {
  const limited = rateLimited(req);
  if (limited) return limited;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 1 || q.length > 60) return NextResponse.json({ error: "Búsqueda no válida" }, { status: 400 });
  try {
    return NextResponse.json({ results: await search(q) }, { headers: cacheHeaders(3600) });
  } catch (e) {
    return errorResponse(e);
  }
}
