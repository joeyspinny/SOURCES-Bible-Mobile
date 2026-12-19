export const DEFAULT_OPS_CACHE_TTL_MS = 60_000;
const STORAGE_KEY_PREFIX = 'sources_ops_cache_v1:';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface OpsCacheFetchOptions {
  ttlMs?: number;
  persistSession?: boolean;
  signal?: AbortSignal;
  forceRefresh?: boolean;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

let mutationSeq = 0;
let lastGlobalInvalidationSeq = 0;
const prefixInvalidationSeq = new Map<string, number>();

function getSessionStorageSafe(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
    if (typeof globalThis !== 'undefined' && 'sessionStorage' in globalThis) {
      const storage = (globalThis as { sessionStorage?: Storage }).sessionStorage;
      return storage ?? null;
    }
  } catch {
    // Ignore restricted storage access
  }
  return null;
}

function pruneExpiredSessionEntries(storage: Storage, now: number): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (!k || !k.startsWith(STORAGE_KEY_PREFIX)) continue;
      const raw = storage.getItem(k);
      if (!raw) {
        toRemove.push(k);
        continue;
      }
      try {
        const parsed = JSON.parse(raw) as Partial<CacheEntry<unknown>>;
        if (typeof parsed?.expiresAt !== 'number' || parsed.expiresAt <= now) {
          toRemove.push(k);
        }
      } catch {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      storage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}

function readFromSessionStorage<T>(key: string, now: number): CacheEntry<T> | null {
  const storage = getSessionStorageSafe();
  if (!storage) return null;
  const storageKey = `${STORAGE_KEY_PREFIX}${key}`;
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheEntry<T>>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.expiresAt !== 'number' ||
      !('value' in parsed)
    ) {
      storage.removeItem(storageKey);
      return null;
    }
    if (parsed.expiresAt <= now) {
      storage.removeItem(storageKey);
      return null;
    }
    return {
      value: parsed.value as T,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    try {
      storage.removeItem(storageKey);
    } catch {
      // Ignore
    }
    return null;
  }
}

function writeToSessionStorage<T>(key: string, entry: CacheEntry<T>): void {
  const storage = getSessionStorageSafe();
  if (!storage) return;
  const storageKey = `${STORAGE_KEY_PREFIX}${key}`;
  const serialized = JSON.stringify(entry);
  try {
    storage.setItem(storageKey, serialized);
  } catch {
    // Retry once after pruning expired cache entries
    pruneExpiredSessionEntries(storage, Date.now());
    try {
      storage.setItem(storageKey, serialized);
    } catch {
      // Ignore quota / private browsing errors
    }
  }
}

function wasInvalidatedSince(key: string, startSeq: number): boolean {
  if (lastGlobalInvalidationSeq > startSeq) return true;
  for (const [prefix, seq] of prefixInvalidationSeq.entries()) {
    if (seq > startSeq && key.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function raceWithAbortSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

export async function getOrFetchCached<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: OpsCacheFetchOptions = {},
): Promise<T> {
  const ttlMs = options.ttlMs ?? DEFAULT_OPS_CACHE_TTL_MS;
  const persistSession = options.persistSession ?? true;
  const signal = options.signal;

  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  const now = Date.now();

  if (!options.forceRefresh && ttlMs > 0) {
    const memEntry = memoryCache.get(key) as CacheEntry<T> | undefined;
    if (memEntry) {
      if (memEntry.expiresAt > now) {
        return memEntry.value;
      }
      memoryCache.delete(key);
    }

    if (persistSession) {
      const sessionEntry = readFromSessionStorage<T>(key, now);
      if (sessionEntry) {
        memoryCache.set(key, sessionEntry);
        return sessionEntry.value;
      }
    }
  }

  const existingInFlight = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existingInFlight) {
    return raceWithAbortSignal(existingInFlight, signal);
  }

  const startSeq = mutationSeq;
  let requestPromise: Promise<T> | null = null;
  requestPromise = (async (): Promise<T> => {
    try {
      const value = await fetcher();
      if (ttlMs > 0 && !wasInvalidatedSince(key, startSeq)) {
        const entry: CacheEntry<T> = {
          value,
          expiresAt: Date.now() + ttlMs,
        };
        memoryCache.set(key, entry);
        if (persistSession) {
          writeToSessionStorage(key, entry);
        }
      }
      return value;
    } finally {
      if (requestPromise && inFlightRequests.get(key) === requestPromise) {
        inFlightRequests.delete(key);
      }
    }
  })();

  inFlightRequests.set(key, requestPromise);
  return raceWithAbortSignal(requestPromise, signal);
}

export function invalidateOpsCache(prefixes?: string | string[]): void {
  mutationSeq += 1;

  if (!prefixes || (Array.isArray(prefixes) && prefixes.length === 0)) {
    lastGlobalInvalidationSeq = mutationSeq;
    memoryCache.clear();
    inFlightRequests.clear();
    const storage = getSessionStorageSafe();
    if (storage) {
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < storage.length; i += 1) {
          const k = storage.key(i);
          if (k && k.startsWith(STORAGE_KEY_PREFIX)) {
            keysToRemove.push(k);
          }
        }
        for (const k of keysToRemove) {
          storage.removeItem(k);
        }
      } catch {
        // Ignore storage errors
      }
    }
    return;
  }

  const prefixList = Array.isArray(prefixes) ? prefixes : [prefixes];
  for (const prefix of prefixList) {
    prefixInvalidationSeq.set(prefix, mutationSeq);
  }

  for (const key of Array.from(memoryCache.keys())) {
    if (prefixList.some((prefix) => key.startsWith(prefix))) {
      memoryCache.delete(key);
    }
  }

  for (const key of Array.from(inFlightRequests.keys())) {
    if (prefixList.some((prefix) => key.startsWith(prefix))) {
      inFlightRequests.delete(key);
    }
  }

  const storage = getSessionStorageSafe();
  if (storage) {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const fullKey = storage.key(i);
        if (!fullKey || !fullKey.startsWith(STORAGE_KEY_PREFIX)) continue;
        const cacheKey = fullKey.slice(STORAGE_KEY_PREFIX.length);
        if (prefixList.some((prefix) => cacheKey.startsWith(prefix))) {
          keysToRemove.push(fullKey);
        }
      }
      for (const k of keysToRemove) {
        storage.removeItem(k);
      }
    } catch {
      // Ignore storage errors
    }
  }
}

export const OPS_CACHE_PREFIXES = {
  CAMPAIGNS: 'campaigns:',
  CAMPAIGNS_LIST: 'campaigns:list:',
  CAMPAIGNS_DETAIL: 'campaigns:detail:',
  CONTRIBUTOR_PROFILE: 'contributor:profile:',
  VALIDATIONS_WORD: 'validations:word:',
  GAME_VOTES: 'game-votes:',
} as const;

export function invalidateValidationAndCampaignCaches(): void {
  invalidateOpsCache([
    OPS_CACHE_PREFIXES.CAMPAIGNS,
    OPS_CACHE_PREFIXES.CONTRIBUTOR_PROFILE,
    OPS_CACHE_PREFIXES.VALIDATIONS_WORD,
  ]);
}
