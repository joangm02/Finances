import type { History, Quote, SearchResult } from "../market/types";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function get<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path);
  } catch {
    throw new ApiError("Sin conexión con el servidor", 0);
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(body.error ?? `Error ${res.status}`, res.status);
  return body;
}

export function fetchQuotes(keys: string[]) {
  return get<{ quotes: Record<string, Quote>; errors: Record<string, string> }>(
    `/api/quotes?keys=${encodeURIComponent(keys.join(","))}`,
  );
}

export function fetchHistory(key: string, from: string) {
  return get<History>(`/api/history?key=${encodeURIComponent(key)}&from=${from}`);
}

export function fetchSearch(q: string) {
  return get<{ results: SearchResult[] }>(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.results);
}
