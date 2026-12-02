interface Entry<T> {
  value: T;
  expires: number;
}

const memory = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const LS_PREFIX = "finances:cache:";

function readStored<T>(key: string): Entry<T> | undefined {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? (JSON.parse(raw) as Entry<T>) : undefined;
  } catch {
    return undefined;
  }
}

function writeStored<T>(key: string, entry: Entry<T>): void {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Sin espacio o sin almacenamiento (modo privado): basta con la caché en memoria.
  }
}

/**
 * Caché en el navegador con:
 * - TTL por entrada (en memoria y, si `persist`, también en localStorage para
 *   no repetir peticiones al recargar la página),
 * - deduplicación de peticiones simultáneas a la misma clave,
 * - "stale-if-error": si el proveedor falla, se devuelve el último valor conocido.
 */
export async function cached<T>(
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
  opts: { persist?: boolean } = {},
): Promise<T> {
  const hit = (memory.get(key) as Entry<T> | undefined) ?? (opts.persist ? readStored<T>(key) : undefined);
  if (hit && hit.expires > Date.now()) return hit.value;

  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const p = load()
    .then((value) => {
      const entry = { value, expires: Date.now() + ttlSeconds * 1000 };
      memory.set(key, entry);
      if (opts.persist) writeStored(key, entry);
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
  memory.clear();
  inflight.clear();
}
