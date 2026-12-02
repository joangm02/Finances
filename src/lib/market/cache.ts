interface Entry<T> {
  value: T;
  expires: number;
}

const MAX_ENTRIES = 2_000;
const store = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

/**
 * Caché en memoria por instancia del servidor, con:
 * - TTL por entrada,
 * - deduplicación de peticiones simultáneas a la misma clave,
 * - "stale-if-error": si el proveedor falla, se devuelve el último valor conocido.
 * Se complementa con la caché del CDN (cabeceras Cache-Control en las rutas).
 */
export async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.expires > Date.now()) return hit.value;

  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const p = load()
    .then((value) => {
      if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value!);
      store.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
      return value;
    })
    .catch((err) => {
      if (hit) return hit.value;
      throw err;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export function clearCache(): void {
  store.clear();
  inflight.clear();
}
