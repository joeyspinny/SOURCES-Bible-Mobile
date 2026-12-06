import { useEffect, useMemo, useState } from 'react';
import { getBookById } from '../data/sharedData';
import {
  fetchEsvChapter,
  getCachedEsvChapter,
  getCachedEsvChaptersForBook,
  getStoredEsvApiKey,
  subscribeEsvKeyChanges,
} from '../utils/esvApi';

export type BibleTranslationId = string;

export interface BibleTranslationInfo {
  id: BibleTranslationId;
  name: string;
  shortName: string;
  license: string;
  description: string;
  fullText: boolean;
}

export const ESV_TRANSLATION_INFO: BibleTranslationInfo = {
  id: 'esv',
  name: 'English Standard Version (ESV)',
  shortName: 'ESV',
  license: 'Crossway ESV API (User Key)',
  description:
    'Essentially literal English translation streamed live via your free personal Crossway ESV API key (with BSB fallback when disconnected).',
  fullText: true,
};

export interface UseBookTextResult {
  chapters: Record<string, Record<string, string>> | null;
  loading: boolean;
  error: string | null;
  activeTranslation: string;
  isEsvLive: boolean;
  isEsvFallback: boolean;
  esvError: string | null;
  hasEsvKey: boolean;
}

export interface BibleManifestBookMeta {
  chapters: number;
  verses: number;
}

export interface BibleManifest {
  defaultTranslation: BibleTranslationId;
  translations: BibleTranslationInfo[];
  esvLicensingNote: string;
  books: Record<string, BibleManifestBookMeta>;
}

export interface OriginalWord {
  orig: string;
  ancient: string;
  translit: string;
  gloss: string;
  strongs?: string;
}

export interface OriginalVerseData {
  language: 'Hebrew' | 'Aramaic' | 'Greek' | string;
  text: string;
  ancientScript: string;
  words: OriginalWord[];
}

export interface BookTextData {
  bookId: string;
  translation: string;
  chapters: Record<string, Record<string, string>>;
}

export interface OriginalBookData {
  bookId: string;
  chapters: Record<string, Record<string, OriginalVerseData>>;
}

function getBaseBibleTextUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}bible-text`;
}

// Module-level caches & in-flight deduplication maps
let manifestCache: BibleManifest | null = null;
let manifestInFlight: Promise<BibleManifest> | null = null;

const bookTextCache = new Map<string, Record<string, Record<string, string>>>();
const bookTextInFlight = new Map<string, Promise<Record<string, Record<string, string>>>>();

const originalBookCache = new Map<string, Record<string, Record<string, OriginalVerseData>>>();
const originalBookInFlight = new Map<
  string,
  Promise<Record<string, Record<string, OriginalVerseData>>>
>();
const originalChapterInFlight = new Map<
  string,
  Promise<Record<string, Record<string, OriginalVerseData>>>
>();
const fullOriginalBooksLoaded = new Set<string>();

interface OriginalChapterShardData {
  bookId: string;
  chapter: string;
  verses: Record<string, OriginalVerseData & { originalText?: string }>;
}

async function fetchJsonWithRetry<T>(url: string, label: string, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        const err = new Error(`Failed to load ${label} (${res.status})`);
        if (res.status >= 400 && res.status < 500) {
          throw err;
        }
        lastError = err;
        continue;
      }
      const rawText = await res.text();
      if (!rawText || !rawText.trim()) {
        throw new Error(`Empty response while reading ${label}`);
      }
      return JSON.parse(rawText) as T;
    } catch (err) {
      lastError = err;
      if (err instanceof Error && /\((400|401|403|404)\)/.test(err.message)) {
        throw err;
      }
      if (attempt === retries) {
        throw err instanceof Error ? err : new Error(`Unable to read ${label}`);
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Unable to read ${label}`);
}

function normalizeManifestWithEsv(data: BibleManifest): BibleManifest {
  const existing = Array.isArray(data.translations) ? data.translations : [];
  const withoutEsv = existing.filter((t) => t.id.toLowerCase() !== 'esv');
  return {
    ...data,
    defaultTranslation: 'esv',
    translations: [ESV_TRANSLATION_INFO, ...withoutEsv],
  };
}

async function fetchManifest(): Promise<BibleManifest> {
  if (manifestCache) return manifestCache;
  if (manifestInFlight) return manifestInFlight;

  const url = `${getBaseBibleTextUrl()}/manifest.json`;
  manifestInFlight = fetchJsonWithRetry<BibleManifest>(url, 'Bible manifest')
    .then((data) => {
      const normalized = normalizeManifestWithEsv(data);
      manifestCache = normalized;
      return normalized;
    })
    .finally(() => {
      manifestInFlight = null;
    });

  return manifestInFlight;
}

async function fetchBookText(
  bookId: string,
  translationId: string,
): Promise<Record<string, Record<string, string>>> {
  const cacheKey = `${translationId}:${bookId}`;
  const cached = bookTextCache.get(cacheKey);
  if (cached) return cached;

  const existing = bookTextInFlight.get(cacheKey);
  if (existing) return existing;

  const url = `${getBaseBibleTextUrl()}/${encodeURIComponent(translationId)}/${encodeURIComponent(bookId)}.json`;
  const promise = fetchJsonWithRetry<BookTextData>(
    url,
    `${translationId.toUpperCase()} text for ${bookId}`,
  )
    .then((data) => {
      const chapters = data.chapters ?? {};
      bookTextCache.set(cacheKey, chapters);
      return chapters;
    })
    .finally(() => {
      bookTextInFlight.delete(cacheKey);
    });

  bookTextInFlight.set(cacheKey, promise);
  return promise;
}

function normalizeOriginalChapterVerses(
  versesObj: Record<string, OriginalVerseData & { originalText?: string }>,
): Record<string, OriginalVerseData> {
  const chMap: Record<string, OriginalVerseData> = {};
  for (const [vKey, vData] of Object.entries(versesObj || {})) {
    if (!vData) continue;
    chMap[vKey] = {
      language: vData.language || 'Hebrew',
      text: vData.text ?? vData.originalText ?? '',
      ancientScript: vData.ancientScript ?? '',
      words: Array.isArray(vData.words) ? vData.words : [],
    };
  }
  return chMap;
}

function normalizeOriginalChapters(
  rawChapters: Record<string, Record<string, OriginalVerseData & { originalText?: string }>>,
): Record<string, Record<string, OriginalVerseData>> {
  const normalized: Record<string, Record<string, OriginalVerseData>> = {};
  for (const [chKey, versesObj] of Object.entries(rawChapters || {})) {
    normalized[chKey] = normalizeOriginalChapterVerses(versesObj);
  }
  return normalized;
}

async function fetchOriginalBookText(
  bookId: string,
): Promise<Record<string, Record<string, OriginalVerseData>>> {
  const cached = originalBookCache.get(bookId);
  if (cached && fullOriginalBooksLoaded.has(bookId)) {
    return cached;
  }

  const existing = originalBookInFlight.get(bookId);
  if (existing) return existing;

  const url = `${getBaseBibleTextUrl()}/original/${encodeURIComponent(bookId)}.json`;
  const promise = fetchJsonWithRetry<OriginalBookData>(url, `original script for ${bookId}`)
    .then((data) => {
      const chapters = normalizeOriginalChapters(data.chapters ?? {});
      const merged = { ...(originalBookCache.get(bookId) ?? {}), ...chapters };
      originalBookCache.set(bookId, merged);
      fullOriginalBooksLoaded.add(bookId);
      return merged;
    })
    .finally(() => {
      originalBookInFlight.delete(bookId);
    });

  originalBookInFlight.set(bookId, promise);
  return promise;
}

async function fetchOriginalChapterText(
  bookId: string,
  chapter: number,
): Promise<Record<string, Record<string, OriginalVerseData>>> {
  const chKey = String(chapter);
  const cachedBook = originalBookCache.get(bookId);
  if (cachedBook && cachedBook[chKey]) {
    return cachedBook;
  }

  const inflightKey = `${bookId}:${chKey}`;
  const existing = originalChapterInFlight.get(inflightKey);
  if (existing) return existing;

  const shardUrl = `${getBaseBibleTextUrl()}/original/${encodeURIComponent(bookId)}/${chapter}.json`;
  const promise = fetchJsonWithRetry<OriginalChapterShardData>(
    shardUrl,
    `original script for ${bookId} ${chapter}`,
  )
    .then((data) => {
      const normalized = normalizeOriginalChapterVerses(data.verses ?? {});
      const prev = originalBookCache.get(bookId) ?? {};
      const next = { ...prev, [chKey]: normalized };
      originalBookCache.set(bookId, next);
      return next;
    })
    .catch(() => fetchOriginalBookText(bookId))
    .finally(() => {
      originalChapterInFlight.delete(inflightKey);
    });

  originalChapterInFlight.set(inflightKey, promise);
  return promise;
}

export function useBibleManifest(): {
  manifest: BibleManifest | null;
  loading: boolean;
  error: string | null;
} {
  const [manifest, setManifest] = useState<BibleManifest | null>(() => manifestCache);
  const [loading, setLoading] = useState<boolean>(() => manifestCache === null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (manifestCache) {
      setManifest(manifestCache);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchManifest()
      .then((data) => {
        if (!cancelled) {
          setManifest(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load Bible manifest');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { manifest, loading, error };
}

export function useBookText(
  bookId: string | null,
  translationId: string,
  chapter?: number | null,
  bookName?: string | null,
): UseBookTextResult {
  const normalizedTranslation = (translationId || 'esv').toLowerCase();
  const isEsvSelected = normalizedTranslation === 'esv';
  const staticTranslation = isEsvSelected ? 'bsb' : normalizedTranslation;
  const staticCacheKey = bookId ? `${staticTranslation}:${bookId}` : null;

  const targetChapter =
    typeof chapter === 'number' && Number.isFinite(chapter) && chapter > 0
      ? Math.floor(chapter)
      : 1;

  const resolvedBookName = useMemo(() => {
    if (!bookId) return '';
    if (bookName && bookName.trim()) return bookName.trim();
    return getBookById(bookId)?.name ?? bookId;
  }, [bookId, bookName]);

  const [esvKey, setEsvKey] = useState<string>(() => getStoredEsvApiKey());

  useEffect(() => {
    return subscribeEsvKeyChanges(() => {
      setEsvKey(getStoredEsvApiKey());
    });
  }, []);

  // Static book chapters (BSB / WEB — also serves as seamless fallback for ESV)
  const [staticChapters, setStaticChapters] = useState<Record<
    string,
    Record<string, string>
  > | null>(() => (staticCacheKey ? (bookTextCache.get(staticCacheKey) ?? null) : null));
  const [staticLoading, setStaticLoading] = useState<boolean>(() =>
    Boolean(staticCacheKey && !bookTextCache.has(staticCacheKey)),
  );
  const [staticError, setStaticError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookId || !staticCacheKey) {
      setStaticChapters(null);
      setStaticLoading(false);
      setStaticError(null);
      return;
    }

    const cached = bookTextCache.get(staticCacheKey);
    if (cached) {
      setStaticChapters(cached);
      setStaticLoading(false);
      setStaticError(null);
      return;
    }

    let cancelled = false;
    setStaticChapters(null);
    setStaticLoading(true);
    setStaticError(null);

    fetchBookText(bookId, staticTranslation)
      .then((data) => {
        if (!cancelled) {
          setStaticChapters(data);
          setStaticLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setStaticError(err instanceof Error ? err.message : 'Unable to load book text');
          setStaticChapters(null);
          setStaticLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bookId, staticTranslation, staticCacheKey]);

  // Live Crossway ESV chapter state (only fetched when translationId === 'esv' and user has a key)
  const [esvState, setEsvState] = useState<{
    key: string | null;
    verses: Record<string, string> | null;
    loading: boolean;
    error: string | null;
  }>(() => {
    if (isEsvSelected && bookId && resolvedBookName && esvKey) {
      const cached = getCachedEsvChapter(resolvedBookName, targetChapter);
      if (cached) {
        return {
          key: `${esvKey}:${resolvedBookName}:${targetChapter}`,
          verses: cached,
          loading: false,
          error: null,
        };
      }
    }
    return { key: null, verses: null, loading: false, error: null };
  });

  const esvRequestKey =
    isEsvSelected && bookId && resolvedBookName && esvKey
      ? `${esvKey}:${resolvedBookName}:${targetChapter}`
      : null;

  useEffect(() => {
    if (!esvRequestKey || !resolvedBookName || !esvKey) {
      setEsvState({ key: null, verses: null, loading: false, error: null });
      return;
    }

    const cached = getCachedEsvChapter(resolvedBookName, targetChapter);
    if (cached) {
      setEsvState({ key: esvRequestKey, verses: cached, loading: false, error: null });
      return;
    }

    let cancelled = false;
    setEsvState({ key: esvRequestKey, verses: null, loading: true, error: null });

    fetchEsvChapter(resolvedBookName, targetChapter, esvKey)
      .then((verses) => {
        if (!cancelled) {
          setEsvState({ key: esvRequestKey, verses, loading: false, error: null });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setEsvState({
            key: esvRequestKey,
            verses: null,
            loading: false,
            error: err instanceof Error ? err.message : 'Unable to load live ESV text',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [esvRequestKey, resolvedBookName, targetChapter, esvKey]);

  const hasLiveCurrentChapter =
    Boolean(esvRequestKey) &&
    esvState.key === esvRequestKey &&
    Boolean(esvState.verses && Object.keys(esvState.verses).length > 0);

  const mergedChapters = useMemo(() => {
    if (!isEsvSelected) {
      return staticChapters;
    }
    if (!hasLiveCurrentChapter || !resolvedBookName || !esvState.verses) {
      return staticChapters;
    }
    const cachedForBook = getCachedEsvChaptersForBook(resolvedBookName);
    return {
      ...(staticChapters ?? {}),
      ...cachedForBook,
      [String(targetChapter)]: esvState.verses,
    };
  }, [isEsvSelected, staticChapters, hasLiveCurrentChapter, resolvedBookName, targetChapter, esvState.verses]);

  if (!isEsvSelected) {
    return {
      chapters: staticChapters,
      loading: staticLoading,
      error: staticError,
      activeTranslation: normalizedTranslation,
      isEsvLive: false,
      isEsvFallback: false,
      esvError: null,
      hasEsvKey: Boolean(esvKey),
    };
  }

  const esvError =
    esvRequestKey && esvState.key === esvRequestKey ? esvState.error : null;

  if (hasLiveCurrentChapter) {
    return {
      chapters: mergedChapters,
      loading: false,
      error: null,
      activeTranslation: 'esv',
      isEsvLive: true,
      isEsvFallback: false,
      esvError: null,
      hasEsvKey: true,
    };
  }

  // Waiting for live ESV or falling back seamlessly to BSB
  const isFetchingFirstLoad =
    !staticChapters && (staticLoading || (Boolean(esvRequestKey) && esvState.loading));

  return {
    chapters: staticChapters,
    loading: isFetchingFirstLoad,
    error: staticChapters ? null : staticError,
    activeTranslation: 'bsb',
    isEsvLive: false,
    isEsvFallback: true,
    esvError,
    hasEsvKey: Boolean(esvKey),
  };
}

export function useOriginalBookText(
  bookId: string | null,
  chapter?: number | null,
): {
  chapters: Record<string, Record<string, OriginalVerseData>> | null;
  loading: boolean;
  error: string | null;
} {
  const targetChapter =
    typeof chapter === 'number' && Number.isFinite(chapter) && chapter > 0
      ? Math.floor(chapter)
      : null;

  const hasCachedTarget = (id: string | null): boolean => {
    if (!id) return false;
    const cached = originalBookCache.get(id);
    if (!cached) return false;
    if (targetChapter !== null) return Boolean(cached[String(targetChapter)]);
    return fullOriginalBooksLoaded.has(id);
  };

  const [chapters, setChapters] = useState<Record<
    string,
    Record<string, OriginalVerseData>
  > | null>(() => (bookId ? (originalBookCache.get(bookId) ?? null) : null));
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(bookId && !hasCachedTarget(bookId)),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookId) {
      setChapters(null);
      setLoading(false);
      setError(null);
      return;
    }

    const cached = originalBookCache.get(bookId);
    const isHit =
      targetChapter !== null
        ? Boolean(cached && cached[String(targetChapter)])
        : Boolean(cached && fullOriginalBooksLoaded.has(bookId));

    if (isHit && cached) {
      setChapters(cached);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setChapters(cached ?? null);
    setLoading(true);
    setError(null);

    const loader =
      targetChapter !== null
        ? fetchOriginalChapterText(bookId, targetChapter)
        : fetchOriginalBookText(bookId);

    loader
      .then((data) => {
        if (!cancelled) {
          setChapters(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load original script data');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bookId, targetChapter]);

  return { chapters, loading, error };
}
