export const ESV_ORG_URL = 'https://www.esv.org';
export const ESV_COPYRIGHT_NOTICE =
  'Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. (www.esv.org)';

export const FALLBACK_ESV_API_ORIGIN = 'https://sources-bible.pages.dev';

/**
 * Canonical mapping from all 66 Mobile dataset `book.id` slugs to ESV API passage names.
 */
export const ESV_BOOK_NAMES: Record<string, string> = {
  genesis: 'Genesis',
  exodus: 'Exodus',
  leviticus: 'Leviticus',
  numbers: 'Numbers',
  deuteronomy: 'Deuteronomy',
  joshua: 'Joshua',
  judges: 'Judges',
  ruth: 'Ruth',
  '1-samuel': '1 Samuel',
  '2-samuel': '2 Samuel',
  '1-kings': '1 Kings',
  '2-kings': '2 Kings',
  '1-chronicles': '1 Chronicles',
  '2-chronicles': '2 Chronicles',
  ezra: 'Ezra',
  nehemiah: 'Nehemiah',
  esther: 'Esther',
  job: 'Job',
  psalms: 'Psalms',
  proverbs: 'Proverbs',
  ecclesiastes: 'Ecclesiastes',
  'song-of-solomon': 'Song of Solomon',
  isaiah: 'Isaiah',
  jeremiah: 'Jeremiah',
  lamentations: 'Lamentations',
  ezekiel: 'Ezekiel',
  daniel: 'Daniel',
  hosea: 'Hosea',
  joel: 'Joel',
  amos: 'Amos',
  obadiah: 'Obadiah',
  jonah: 'Jonah',
  micah: 'Micah',
  nahum: 'Nahum',
  habakkuk: 'Habakkuk',
  zephaniah: 'Zephaniah',
  haggai: 'Haggai',
  zechariah: 'Zechariah',
  malachi: 'Malachi',
  matthew: 'Matthew',
  mark: 'Mark',
  luke: 'Luke',
  john: 'John',
  acts: 'Acts',
  romans: 'Romans',
  '1-corinthians': '1 Corinthians',
  '2-corinthians': '2 Corinthians',
  galatians: 'Galatians',
  ephesians: 'Ephesians',
  philippians: 'Philippians',
  colossians: 'Colossians',
  '1-thessalonians': '1 Thessalonians',
  '2-thessalonians': '2 Thessalonians',
  '1-timothy': '1 Timothy',
  '2-timothy': '2 Timothy',
  titus: 'Titus',
  philemon: 'Philemon',
  hebrews: 'Hebrews',
  james: 'James',
  '1-peter': '1 Peter',
  '2-peter': '2 Peter',
  '1-john': '1 John',
  '2-john': '2 John',
  '3-john': '3 John',
  jude: 'Jude',
  revelation: 'Revelation',
};

const ESV_BOOK_ALIASES: Record<string, string> = {
  psalm: 'Psalms',
  'song-of-songs': 'Song of Solomon',
  'song of songs': 'Song of Solomon',
  canticles: 'Song of Solomon',
};

export function resolveEsvBookName(bookId: string, fallbackName?: string | null): string {
  const cleanId = String(bookId || '')
    .trim()
    .toLowerCase();
  if (ESV_BOOK_NAMES[cleanId]) {
    return ESV_BOOK_NAMES[cleanId];
  }
  if (ESV_BOOK_ALIASES[cleanId]) {
    return ESV_BOOK_ALIASES[cleanId];
  }
  if (fallbackName && fallbackName.trim()) {
    return fallbackName.trim();
  }
  return cleanId
    .split('-')
    .filter(Boolean)
    .map((part) => (/^\d+$/.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');
}

export interface EsvChapterResult {
  verses: Record<string, string>;
  canonical: string;
  copyright: string;
  partialNotice?: string | null;
}

export class EsvApiError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'EsvApiError';
    this.status = status;
  }
}

interface EsvServerResponse {
  ok?: boolean;
  translation?: string;
  canonical?: string;
  verses?: Array<{ verse: number; text: string }>;
  copyright?: string;
  partialNotice?: string;
  error?: string;
}

// In-memory session chapter cache + in-flight request deduplication (zero localStorage scripture caching)
const esvChapterCache = new Map<string, EsvChapterResult>();
const esvInFlight = new Map<string, Promise<EsvChapterResult>>();
let sameOriginEsvUnavailable = false;

function buildChapterKey(bookId: string, chapter: number): string {
  return `${bookId.trim().toLowerCase()}:${Math.max(1, Math.floor(chapter))}`;
}

export function getCachedEsvChapter(bookId: string, chapter: number): EsvChapterResult | null {
  if (!bookId) return null;
  return esvChapterCache.get(buildChapterKey(bookId, chapter)) ?? null;
}

export function getCachedEsvBookChapters(
  bookId: string,
): Record<string, Record<string, string>> | null {
  if (!bookId) return null;
  const prefix = `${bookId.trim().toLowerCase()}:`;
  let out: Record<string, Record<string, string>> | null = null;
  for (const [key, result] of esvChapterCache.entries()) {
    if (!key.startsWith(prefix)) continue;
    const chKey = key.slice(prefix.length);
    if (!out) out = {};
    out[chKey] = result.verses;
  }
  return out;
}

export function clearEsvCache(): void {
  esvChapterCache.clear();
  sameOriginEsvUnavailable = false;
}

function getSameOriginEsvUrl(query: string): string | null {
  if (typeof window === 'undefined' || sameOriginEsvUnavailable) return null;
  const protocol = window.location?.protocol || '';
  if (protocol !== 'http:' && protocol !== 'https:') return null;
  if (window.location?.origin === FALLBACK_ESV_API_ORIGIN) return null;

  const base = import.meta.env?.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}api/esv?q=${encodeURIComponent(query)}`;
}

function getFallbackEsvUrl(query: string): string {
  return `${FALLBACK_ESV_API_ORIGIN}/api/esv?q=${encodeURIComponent(query)}`;
}

async function requestEsvEndpoint(
  url: string,
  query: string,
): Promise<{ result: EsvChapterResult; permanentSameOriginMiss: boolean }> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'GET', cache: 'no-store' });
  } catch {
    throw new EsvApiError(`Unable to reach ESV endpoint (${url}).`);
  }

  const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html')
  ) {
    const err = new EsvApiError('Same-origin /api/esv returned HTML instead of JSON.', res.status || 404);
    throw Object.assign(err, { permanentSameOriginMiss: true });
  }

  let data: EsvServerResponse;
  try {
    data = JSON.parse(trimmed) as EsvServerResponse;
  } catch {
    const err = new EsvApiError(
      contentType.includes('json')
        ? 'Invalid JSON returned by ESV endpoint.'
        : 'Unexpected non-JSON response returned by ESV endpoint.',
      res.status,
    );
    throw Object.assign(err, { permanentSameOriginMiss: !contentType.includes('json') });
  }

  if (!res.ok || !data.ok) {
    const permanentSameOriginMiss = res.status === 404 || res.status === 503;
    const err = new EsvApiError(
      data?.error || `ESV live request failed (HTTP ${res.status}).`,
      res.status,
    );
    throw Object.assign(err, { permanentSameOriginMiss });
  }

  const versesMap: Record<string, string> = {};
  if (Array.isArray(data.verses)) {
    for (const item of data.verses) {
      if (item && Number.isFinite(item.verse) && item.text) {
        versesMap[String(item.verse)] = item.text;
      }
    }
  }

  if (Object.keys(versesMap).length === 0) {
    throw new EsvApiError(`No ESV verses returned for ${query}.`, 404);
  }

  return {
    result: {
      verses: versesMap,
      canonical: data.canonical || query,
      copyright: data.copyright || ESV_COPYRIGHT_NOTICE,
      partialNotice: data.partialNotice || null,
    },
    permanentSameOriginMiss: false,
  };
}

export async function fetchEsvChapter(
  bookId: string,
  chapter: number,
  fallbackBookName?: string | null,
): Promise<EsvChapterResult> {
  const esvName = resolveEsvBookName(bookId, fallbackBookName);
  const safeChapter = Math.max(1, Math.floor(chapter));
  const key = buildChapterKey(bookId, safeChapter);

  const cached = esvChapterCache.get(key);
  if (cached) {
    return cached;
  }

  const existing = esvInFlight.get(key);
  if (existing) {
    return existing;
  }

  const query = `${esvName} ${safeChapter}`;
  const sameOriginUrl = getSameOriginEsvUrl(query);
  const fallbackUrl = getFallbackEsvUrl(query);

  const request = (async () => {
    if (sameOriginUrl) {
      try {
        const { result } = await requestEsvEndpoint(sameOriginUrl, query);
        esvChapterCache.set(key, result);
        return result;
      } catch (err) {
        const maybeMiss = err as { permanentSameOriginMiss?: boolean; status?: number };
        if (
          maybeMiss?.permanentSameOriginMiss ||
          maybeMiss?.status === 404 ||
          (maybeMiss?.status !== undefined && maybeMiss.status >= 500)
        ) {
          sameOriginEsvUnavailable = true;
        }
        // Automatic fallback to live Crossway-backed Cloudflare Pages proxy
      }
    }

    const { result } = await requestEsvEndpoint(fallbackUrl, query);
    esvChapterCache.set(key, result);
    return result;
  })().finally(() => {
    esvInFlight.delete(key);
  });

  esvInFlight.set(key, request);
  return request;
}
