import { useEffect, useState } from 'react';

export interface HistoricalEditionMeta {
  id: string;
  name: string;
  shortName?: string;
  year: number;
  eraNote: string;
  license: string;
}

export interface HistoricalTranslationsManifest {
  editions: HistoricalEditionMeta[];
}

export interface HistoricalChapterData {
  bookId: string;
  chapter: number;
  verses: Record<string, Record<string, string>>;
}

export interface HistoricalVerseExample {
  id: string;
  name: string;
  shortName: string;
  year: number;
  eraNote: string;
  license: string;
  text: string;
}

function getBaseHistoryUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}bible-text/history`;
}

let manifestCache: HistoricalTranslationsManifest | null = null;
let manifestInFlight: Promise<HistoricalTranslationsManifest> | null = null;

const chapterCache = new Map<string, HistoricalChapterData>();
const chapterInFlight = new Map<string, Promise<HistoricalChapterData>>();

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

export async function fetchHistoricalManifest(): Promise<HistoricalTranslationsManifest> {
  if (manifestCache) return manifestCache;
  if (manifestInFlight) return manifestInFlight;

  const url = `${getBaseHistoryUrl()}/manifest.json`;
  manifestInFlight = fetchJsonWithRetry<HistoricalTranslationsManifest>(
    url,
    'historical Bible manifest',
  )
    .then((data) => {
      const sortedEditions = [...(data.editions ?? [])].sort((a, b) => a.year - b.year);
      const normalized: HistoricalTranslationsManifest = { editions: sortedEditions };
      manifestCache = normalized;
      return normalized;
    })
    .finally(() => {
      manifestInFlight = null;
    });

  return manifestInFlight;
}

export async function fetchHistoricalChapter(
  bookId: string,
  chapter: number,
): Promise<HistoricalChapterData> {
  const normalizedBook = bookId.trim().toLowerCase();
  const normalizedChapter = Math.floor(chapter);
  const cacheKey = `${normalizedBook}:${normalizedChapter}`;

  const cached = chapterCache.get(cacheKey);
  if (cached) return cached;

  const existing = chapterInFlight.get(cacheKey);
  if (existing) return existing;

  const url = `${getBaseHistoryUrl()}/${encodeURIComponent(normalizedBook)}/${normalizedChapter}.json`;
  const promise = fetchJsonWithRetry<HistoricalChapterData>(
    url,
    `historical translations for ${normalizedBook} ${normalizedChapter}`,
  )
    .then((data) => {
      chapterCache.set(cacheKey, data);
      return data;
    })
    .finally(() => {
      chapterInFlight.delete(cacheKey);
    });

  chapterInFlight.set(cacheKey, promise);
  return promise;
}

function buildVerseExamples(
  manifest: HistoricalTranslationsManifest,
  chapterData: HistoricalChapterData,
  verse: number,
): HistoricalVerseExample[] {
  const verseMap = chapterData.verses?.[String(Math.floor(verse))];
  if (!verseMap) return [];

  const examples: HistoricalVerseExample[] = [];
  for (const edition of manifest.editions) {
    const text = verseMap[edition.id];
    if (typeof text === 'string' && text.trim().length > 0) {
      examples.push({
        id: edition.id,
        name: edition.name,
        shortName: edition.shortName || edition.name,
        year: edition.year,
        eraNote: edition.eraNote,
        license: edition.license,
        text,
      });
    }
  }
  return examples;
}

export async function getHistoricalVerseExamples(
  bookId: string,
  chapter: number,
  verse: number,
): Promise<HistoricalVerseExample[]> {
  const [manifest, chapterData] = await Promise.all([
    fetchHistoricalManifest(),
    fetchHistoricalChapter(bookId, chapter),
  ]);
  return buildVerseExamples(manifest, chapterData, verse);
}

function getCachedExamples(
  bookId: string | null | undefined,
  chapter: number | null | undefined,
  verse: number | null | undefined,
): HistoricalVerseExample[] | null {
  if (!bookId || !chapter || !verse || chapter < 1 || verse < 1) {
    return null;
  }
  if (!manifestCache) return null;
  const cacheKey = `${bookId.trim().toLowerCase()}:${Math.floor(chapter)}`;
  const cachedChapter = chapterCache.get(cacheKey);
  if (!cachedChapter) return null;
  return buildVerseExamples(manifestCache, cachedChapter, verse);
}

export function useHistoricalVerseExamples(
  bookId: string | null | undefined,
  chapter: number | null | undefined,
  verse: number | null | undefined,
): {
  examples: HistoricalVerseExample[];
  loading: boolean;
  error: string | null;
} {
  const validRef =
    Boolean(bookId && bookId.trim()) &&
    typeof chapter === 'number' &&
    Number.isFinite(chapter) &&
    chapter >= 1 &&
    typeof verse === 'number' &&
    Number.isFinite(verse) &&
    verse >= 1;

  const normBookId = validRef && bookId ? bookId.trim().toLowerCase() : null;
  const normChapter = validRef && chapter ? Math.floor(chapter) : null;
  const normVerse = validRef && verse ? Math.floor(verse) : null;

  const [examples, setExamples] = useState<HistoricalVerseExample[]>(
    () => getCachedExamples(normBookId, normChapter, normVerse) ?? [],
  );
  const [loading, setLoading] = useState<boolean>(
    () => Boolean(validRef && getCachedExamples(normBookId, normChapter, normVerse) === null),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!normBookId || normChapter === null || normVerse === null) {
      setExamples([]);
      setLoading(false);
      setError(null);
      return;
    }

    const hit = getCachedExamples(normBookId, normChapter, normVerse);
    if (hit !== null) {
      setExamples(hit);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    getHistoricalVerseExamples(normBookId, normChapter, normVerse)
      .then((list) => {
        if (!cancelled) {
          setExamples(list);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setExamples([]);
          setError(
            err instanceof Error ? err.message : 'Unable to load historical Bible translations',
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [normBookId, normChapter, normVerse]);

  return { examples, loading, error };
}
