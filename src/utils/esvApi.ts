/**
 * Official Crossway ESV API v3 Client (CORS-enabled)
 * - Uses user-supplied Crossway API token stored locally in localStorage
 * - Never bundles or hardcodes copyrighted ESV text or API credentials
 * - Enforces Crossway's 500-verse maximum local cache via LRU eviction
 */

export const ESV_KEY_STORAGE_KEY = 'sources_bible_esv_api_key';
export const ESV_KEY_CHANGED_EVENT = 'esv-key-changed';
export const ESV_API_TEXT_ENDPOINT = 'https://api.esv.org/v3/passage/text/';
export const ESV_CREATE_APP_URL = 'https://api.esv.org/account/create-application/';
export const ESV_COPYRIGHT_URL = 'https://www.esv.org';
export const ESV_MAX_CACHED_VERSES = 500;

interface EsvCacheEntry {
  verses: Record<string, string>;
  verseCount: number;
}

interface EsvApiResponse {
  query?: string;
  canonical?: string;
  passages?: string[];
  detail?: string;
}

// LRU cache keyed by `${bookName.toLowerCase()}:${chapter}`
const esvChapterCache = new Map<string, EsvCacheEntry>();
const esvChapterInFlight = new Map<string, Promise<Record<string, string>>>();
let totalCachedVerses = 0;

function makeChapterCacheKey(bookName: string, chapter: number): string {
  return `${bookName.trim().toLowerCase()}:${Math.floor(chapter)}`;
}

function notifyEsvKeyChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(ESV_KEY_CHANGED_EVENT));
}

export function clearEsvChapterCache(): void {
  esvChapterCache.clear();
  esvChapterInFlight.clear();
  totalCachedVerses = 0;
}

export function getStoredEsvApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(ESV_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredEsvApiKey(key: string): void {
  const trimmed = key.trim();
  if (!trimmed) {
    clearStoredEsvApiKey();
    return;
  }
  const previous = getStoredEsvApiKey();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ESV_KEY_STORAGE_KEY, trimmed);
    } catch {
      // Ignore storage quota / privacy mode write errors
    }
  }
  if (previous !== trimmed) {
    clearEsvChapterCache();
  }
  notifyEsvKeyChanged();
}

export function clearStoredEsvApiKey(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ESV_KEY_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
  }
  clearEsvChapterCache();
  notifyEsvKeyChanged();
}

export function subscribeEsvKeyChanges(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === ESV_KEY_STORAGE_KEY) {
      clearEsvChapterCache();
      listener();
    }
  };
  window.addEventListener(ESV_KEY_CHANGED_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(ESV_KEY_CHANGED_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

export function getCachedEsvChapter(
  bookName: string,
  chapter: number,
): Record<string, string> | null {
  const cacheKey = makeChapterCacheKey(bookName, chapter);
  const existing = esvChapterCache.get(cacheKey);
  if (!existing) return null;
  // Refresh LRU recency
  esvChapterCache.delete(cacheKey);
  esvChapterCache.set(cacheKey, existing);
  return existing.verses;
}

export function getCachedEsvChaptersForBook(
  bookName: string,
): Record<string, Record<string, string>> {
  const prefix = `${bookName.trim().toLowerCase()}:`;
  const result: Record<string, Record<string, string>> = {};
  for (const [key, entry] of esvChapterCache.entries()) {
    if (key.startsWith(prefix)) {
      const ch = key.slice(prefix.length);
      if (ch) {
        result[ch] = entry.verses;
      }
    }
  }
  return result;
}

export function getEsvCacheVerseCount(): number {
  return totalCachedVerses;
}

function storeChapterInLruCache(
  cacheKey: string,
  verses: Record<string, string>,
): void {
  const verseCount = Object.keys(verses).length;
  if (verseCount <= 0 || verseCount > ESV_MAX_CACHED_VERSES) {
    return;
  }

  const prev = esvChapterCache.get(cacheKey);
  if (prev) {
    totalCachedVerses = Math.max(0, totalCachedVerses - prev.verseCount);
    esvChapterCache.delete(cacheKey);
  }

  while (
    totalCachedVerses + verseCount > ESV_MAX_CACHED_VERSES &&
    esvChapterCache.size > 0
  ) {
    const oldestKey = esvChapterCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = esvChapterCache.get(oldestKey);
    esvChapterCache.delete(oldestKey);
    if (oldest) {
      totalCachedVerses = Math.max(0, totalCachedVerses - oldest.verseCount);
    }
  }

  esvChapterCache.set(cacheKey, { verses, verseCount });
  totalCachedVerses += verseCount;
}

function buildEsvPassageUrl(query: string): string {
  return (
    `${ESV_API_TEXT_ENDPOINT}?q=${encodeURIComponent(query)}` +
    `&include-passage-references=false` +
    `&include-verse-numbers=true` +
    `&include-first-verse-numbers=true` +
    `&include-footnotes=false` +
    `&include-footnote-body=false` +
    `&include-headings=false` +
    `&include-short-copyright=false` +
    `&include-copyright=false`
  );
}

/**
 * Robustly parses Crossway ESV passage text containing `[1] ... [2] ...` markers
 * into `{ "1": "...", "2": "..." }`, collapsing excess whitespace cleanly.
 */
export function parseEsvPassageText(rawText: string): Record<string, string> {
  const verses: Record<string, string> = {};
  if (!rawText || !rawText.trim()) return verses;

  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\s*\(ESV\)\s*$/i, '')
    .trim();

  const markerRegex = /\[(\d+)\]/g;
  const markers: Array<{ verse: string; start: number; end: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = markerRegex.exec(cleaned)) !== null) {
    markers.push({
      verse: String(Number(match[1])),
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  if (markers.length === 0) {
    return verses;
  }

  for (let i = 0; i < markers.length; i += 1) {
    const curr = markers[i];
    const nextStart = i + 1 < markers.length ? markers[i + 1].start : cleaned.length;
    const body = cleaned
      .slice(curr.end, nextStart)
      .replace(/\s+/g, ' ')
      .trim();
    if (body) {
      verses[curr.verse] = verses[curr.verse] ? `${verses[curr.verse]} ${body}` : body;
    }
  }

  return verses;
}

export async function fetchEsvChapter(
  bookName: string,
  chapter: number,
  apiKey: string,
): Promise<Record<string, string>> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('ESV API key is required.');
  }

  const normalizedChapter = Math.max(1, Math.floor(chapter));
  const cacheKey = makeChapterCacheKey(bookName, normalizedChapter);
  const cached = getCachedEsvChapter(bookName, normalizedChapter);
  if (cached) {
    return cached;
  }

  const inflightKey = `${trimmedKey}:${cacheKey}`;
  const existing = esvChapterInFlight.get(inflightKey);
  if (existing) {
    return existing;
  }

  const url = buildEsvPassageUrl(`${bookName.trim()} ${normalizedChapter}`);

  const promise = (async () => {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Token ${trimmedKey}`,
      },
    });

    if (res.status === 401 || res.status === 403) {
      throw new Error('Invalid or unauthorized Crossway ESV API key.');
    }
    if (res.status === 429) {
      throw new Error('Crossway ESV API rate limit reached. Showing BSB fallback.');
    }
    if (!res.ok) {
      throw new Error(`ESV API request failed (${res.status}).`);
    }

    const data = (await res.json()) as EsvApiResponse;
    const rawPassage = Array.isArray(data.passages) ? data.passages.join('\n') : '';
    const parsed = parseEsvPassageText(rawPassage);

    if (Object.keys(parsed).length === 0) {
      throw new Error(`No ESV verses returned for ${bookName} ${normalizedChapter}.`);
    }

    storeChapterInLruCache(cacheKey, parsed);
    return parsed;
  })().finally(() => {
    esvChapterInFlight.delete(inflightKey);
  });

  esvChapterInFlight.set(inflightKey, promise);
  return promise;
}

export async function validateEsvApiKey(
  apiKey: string,
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please paste your Crossway ESV API token.' };
  }

  try {
    const res = await fetch(buildEsvPassageUrl('John 1:1'), {
      method: 'GET',
      headers: {
        Authorization: `Token ${trimmed}`,
      },
    });

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        error: 'Invalid ESV API key. Check your token at api.esv.org and try again.',
      };
    }
    if (res.status === 429) {
      return {
        ok: false,
        error: 'Crossway API rate limit reached. Please wait a moment and try again.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: `Crossway ESV API returned HTTP ${res.status}.`,
      };
    }

    const data = (await res.json()) as EsvApiResponse;
    const joined = Array.isArray(data.passages) ? data.passages.join('\n').trim() : '';
    if (!joined) {
      return {
        ok: false,
        error: 'Crossway ESV API returned an empty passage response.',
      };
    }

    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach api.esv.org. Check your internet connection.',
    };
  }
}
