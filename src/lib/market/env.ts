function num(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

export const env = {
  coingeckoApiKey: process.env.COINGECKO_API_KEY || undefined,
  rateLimitPerMinute: num("RATE_LIMIT_PER_MINUTE", 60),
  quoteCacheSeconds: num("QUOTE_CACHE_SECONDS", 60),
  historyCacheSeconds: num("HISTORY_CACHE_SECONDS", 21_600),
};
