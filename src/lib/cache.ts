interface MemoryCacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryCacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

export function getCachedValue<T>(
  key: string,
  storage: 'memory' | 'session' | 'local' = 'memory',
): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem) {
    if (mem.expiresAt > now) {
      return mem.value as T;
    }
    memoryCache.delete(key);
  }

  if (typeof window === 'undefined' || storage === 'memory') {
    return null;
  }

  try {
    const store = storage === 'local' ? window.localStorage : window.sessionStorage;
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MemoryCacheEntry<T>;
    if (parsed && typeof parsed.expiresAt === 'number' && parsed.expiresAt > now) {
      memoryCache.set(key, parsed);
      return parsed.value;
    }
    store.removeItem(key);
  } catch {
    // Ignore storage read errors safely
  }
  return null;
}

export function setCachedValue<T>(
  key: string,
  value: T,
  ttlMs: number,
  storage: 'memory' | 'session' | 'local' = 'memory',
): void {
  const entry: MemoryCacheEntry<T> = {
    value,
    expiresAt: Date.now() + ttlMs,
  };
  memoryCache.set(key, entry);

  if (typeof window === 'undefined' || storage === 'memory') {
    return;
  }

  try {
    const store = storage === 'local' ? window.localStorage : window.sessionStorage;
    store.setItem(key, JSON.stringify(entry));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function invalidateCacheKey(key: string): void {
  memoryCache.delete(key);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(key);
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function invalidateCachePrefix(prefix: string): void {
  for (const k of memoryCache.keys()) {
    if (k.startsWith(prefix)) {
      memoryCache.delete(k);
    }
  }
  if (typeof window === 'undefined') return;
  try {
    for (const store of [window.sessionStorage, window.localStorage]) {
      for (let i = store.length - 1; i >= 0; i -= 1) {
        const k = store.key(i);
        if (k && k.startsWith(prefix)) {
          store.removeItem(k);
        }
      }
    }
  } catch {
    // Ignore
  }
}

export function dedupeInflight<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inflightRequests.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = fetcher().finally(() => {
    inflightRequests.delete(key);
  });
  inflightRequests.set(key, promise);
  return promise;
}
