import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WordSearchQuery } from '../types/mobile';

export interface SearchIndexBookMeta {
  idx: number;
  id: string;
  name: string;
  abbr: string;
  testament: 'OT' | 'NT';
}

export interface SearchIndexMeta {
  books: SearchIndexBookMeta[];
  totalVerses: number;
  indexedEnglishWords: number;
  indexedStrongsCount: number;
}

export interface LemmaMeta {
  strongs: string;
  orig: string;
  ancient: string;
  translit: string;
  gloss: string;
  count: number;
  verseCount: number;
}

export interface BookDistributionItem {
  bookIdx: number;
  bookId: string;
  name: string;
  abbr: string;
  testament: 'OT' | 'NT';
  count: number;
}

export interface MatchedRange {
  start: number;
  end: number;
}

export interface WordSearchVerseResult {
  bookIdx: number;
  bookId: string;
  bookName: string;
  bookAbbr: string;
  testament: 'OT' | 'NT';
  chapter: number;
  verse: number;
  ref: string;
  text: string;
  matchRanges: MatchedRange[];
  originalMatch?: {
    orig: string;
    translit: string;
    gloss: string;
  };
}

export interface UseWordSearchOptions {
  bookFilter?: string | null;
  testamentFilter?: 'all' | 'OT' | 'NT';
  pageSize?: number;
}

export interface UseWordSearchResult {
  loading: boolean;
  hydratingMore: boolean;
  error: string | null;
  totalCount: number;
  occurrenceCount: number;
  isTruncated: boolean;
  filteredCount: number;
  hasMore: boolean;
  lemmaMeta: LemmaMeta | null;
  bookCounts: BookDistributionItem[];
  suggestions: string[];
  results: WordSearchVerseResult[];
  loadMore: () => void;
  meta: SearchIndexMeta | null;
}

type HitTuple = [number, number, number]; // [bookIdx, chapter, verse]
type EnShardEntry = HitTuple[] | { truncatedTotal: number; hits: HitTuple[] };

interface StrongsShardEntry {
  orig: string;
  ancient: string;
  translit: string;
  gloss: string;
  count: number;
  hits: HitTuple[];
}

interface OriginalWordLite {
  orig: string;
  ancient: string;
  translit: string;
  gloss: string;
  strongs?: string;
}

interface OriginalVerseLite {
  words?: OriginalWordLite[];
}

const DEFAULT_PAGE_SIZE = 30;

const GLOSS_STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'in',
  'to',
  'for',
  'and',
  'or',
  'by',
  'with',
  'from',
  'at',
  'on',
  'as',
  'is',
  'be',
  'that',
  'this',
  'it',
  'he',
  'she',
  'they',
  'his',
  'her',
  'their',
  'my',
  'your',
  'our',
  'obj',
  'marker',
  'lit',
  'one',
  'who',
  'which',
  'unto',
  'into',
  'upon',
]);

// Module-level caches & in-flight deduplication
let metaCache: SearchIndexMeta | null = null;
let metaInFlight: Promise<SearchIndexMeta> | null = null;

const enShardCache = new Map<string, Record<string, EnShardEntry>>();
const enShardInFlight = new Map<string, Promise<Record<string, EnShardEntry>>>();

const strongsShardCache = new Map<string, Record<string, StrongsShardEntry>>();
const strongsShardInFlight = new Map<string, Promise<Record<string, StrongsShardEntry>>>();

const bookTextCache = new Map<string, Record<string, Record<string, string>>>();
const bookTextInFlight = new Map<string, Promise<Record<string, Record<string, string>>>>();

const originalBookCache = new Map<string, Record<string, Record<string, OriginalVerseLite>>>();
const originalBookInFlight = new Map<
  string,
  Promise<Record<string, Record<string, OriginalVerseLite>>>
>();

function getSearchIndexBaseUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}search-index`;
}

function getBibleTextBaseUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}bible-text`;
}

export function normalizeSearchWord(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/['’]s?$/i, '')
    .replace(/['’]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toLowerCase();
}

export function extractSearchWords(raw?: string): string[] {
  if (!raw) return [];
  const parts = raw.trim().split(/[^A-Za-z'’]+/);
  const seen = new Set<string>();
  const words: string[] = [];
  for (const part of parts) {
    const norm = normalizeSearchWord(part);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      words.push(norm);
    }
  }
  return words;
}

export function normalizeStrongsCode(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw.trim().toUpperCase();
  const match = /^([HG])0*(\d{1,4})$/.exec(cleaned);
  if (!match) return cleaned;
  return `${match[1]}${match[2].padStart(4, '0')}`;
}

function getStrongsShardKey(code: string): string {
  const match = /^([HG])(\d)/.exec(code);
  return match ? `${match[1]}${match[2]}` : 'other';
}

async function fetchMeta(): Promise<SearchIndexMeta> {
  if (metaCache) return metaCache;
  if (metaInFlight) return metaInFlight;

  const url = `${getSearchIndexBaseUrl()}/meta.json`;
  metaInFlight = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load concordance metadata (${res.status})`);
      }
      const data = (await res.json()) as SearchIndexMeta;
      metaCache = data;
      return data;
    })
    .finally(() => {
      metaInFlight = null;
    });

  return metaInFlight;
}

async function fetchEnShard(letter: string): Promise<Record<string, EnShardEntry>> {
  const safeLetter = letter.toLowerCase();
  if (!/^[a-z]$/.test(safeLetter)) return {};

  const cached = enShardCache.get(safeLetter);
  if (cached) return cached;

  const existing = enShardInFlight.get(safeLetter);
  if (existing) return existing;

  const url = `${getSearchIndexBaseUrl()}/en/${safeLetter}.json`;
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load English index shard "${safeLetter}" (${res.status})`);
      }
      const data = (await res.json()) as Record<string, EnShardEntry>;
      enShardCache.set(safeLetter, data);
      return data;
    })
    .finally(() => {
      enShardInFlight.delete(safeLetter);
    });

  enShardInFlight.set(safeLetter, promise);
  return promise;
}

async function fetchStrongsShard(shardKey: string): Promise<Record<string, StrongsShardEntry>> {
  const cached = strongsShardCache.get(shardKey);
  if (cached) return cached;

  const existing = strongsShardInFlight.get(shardKey);
  if (existing) return existing;

  const url = `${getSearchIndexBaseUrl()}/strongs/${encodeURIComponent(shardKey)}.json`;
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load Strong's index shard "${shardKey}" (${res.status})`);
      }
      const data = (await res.json()) as Record<string, StrongsShardEntry>;
      strongsShardCache.set(shardKey, data);
      return data;
    })
    .finally(() => {
      strongsShardInFlight.delete(shardKey);
    });

  strongsShardInFlight.set(shardKey, promise);
  return promise;
}

async function fetchBookText(
  bookId: string,
  translationId: string,
): Promise<Record<string, Record<string, string>>> {
  const safeTrans = (translationId || '').toLowerCase() === 'web' ? 'web' : 'bsb';
  const cacheKey = `${safeTrans}:${bookId}`;
  const cached = bookTextCache.get(cacheKey);
  if (cached) return cached;

  const existing = bookTextInFlight.get(cacheKey);
  if (existing) return existing;

  const url = `${getBibleTextBaseUrl()}/${encodeURIComponent(safeTrans)}/${encodeURIComponent(bookId)}.json`;
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load ${safeTrans.toUpperCase()} text for ${bookId}`);
      }
      const data = (await res.json()) as { chapters?: Record<string, Record<string, string>> };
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

async function fetchOriginalBook(
  bookId: string,
): Promise<Record<string, Record<string, OriginalVerseLite>>> {
  const cached = originalBookCache.get(bookId);
  if (cached && Object.keys(cached).length > 0) return cached;

  const existing = originalBookInFlight.get(bookId);
  if (existing) return existing;

  const url = `${getBibleTextBaseUrl()}/original/${encodeURIComponent(bookId)}.json`;
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        return {};
      }
      const data = (await res.json()) as {
        chapters?: Record<string, Record<string, OriginalVerseLite>>;
      };
      const chapters = data.chapters ?? {};
      const merged = { ...(originalBookCache.get(bookId) ?? {}), ...chapters };
      originalBookCache.set(bookId, merged);
      return merged;
    })
    .catch(() => ({}))
    .finally(() => {
      originalBookInFlight.delete(bookId);
    });

  originalBookInFlight.set(bookId, promise);
  return promise;
}

const originalChapterInFlight = new Map<string, Promise<Record<string, OriginalVerseLite>>>();

async function fetchOriginalChapter(
  bookId: string,
  chapter: number,
): Promise<Record<string, OriginalVerseLite>> {
  const chKey = String(chapter);
  const cachedBook = originalBookCache.get(bookId);
  if (cachedBook && cachedBook[chKey]) {
    return cachedBook[chKey];
  }

  const inflightKey = `${bookId}:${chKey}`;
  const existing = originalChapterInFlight.get(inflightKey);
  if (existing) return existing;

  const url = `${getBibleTextBaseUrl()}/original/${encodeURIComponent(bookId)}/${chapter}.json`;
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        const bookChapters = await fetchOriginalBook(bookId);
        return bookChapters[chKey] ?? {};
      }
      const data = (await res.json()) as {
        verses?: Record<string, OriginalVerseLite>;
      };
      const verses = data.verses ?? {};
      const prev = originalBookCache.get(bookId) ?? {};
      originalBookCache.set(bookId, { ...prev, [chKey]: verses });
      return verses;
    })
    .catch(async () => {
      const bookChapters = await fetchOriginalBook(bookId);
      return bookChapters[chKey] ?? {};
    })
    .finally(() => {
      originalChapterInFlight.delete(inflightKey);
    });

  originalChapterInFlight.set(inflightKey, promise);
  return promise;
}

function unwrapEnHits(entry: EnShardEntry | undefined): {
  hits: HitTuple[];
  totalCount: number;
  isTruncated: boolean;
} {
  if (!entry) {
    return { hits: [], totalCount: 0, isTruncated: false };
  }
  if (Array.isArray(entry)) {
    return { hits: entry, totalCount: entry.length, isTruncated: false };
  }
  return {
    hits: entry.hits ?? [],
    totalCount: entry.truncatedTotal ?? entry.hits?.length ?? 0,
    isTruncated: true,
  };
}

function intersectHits(lists: HitTuple[][]): HitTuple[] {
  if (lists.length === 0) return [];
  if (lists.length === 1) return lists[0];

  const sorted = [...lists].sort((a, b) => a.length - b.length);
  const [smallest, ...rest] = sorted;
  const sets = rest.map(
    (list) => new Set(list.map(([b, c, v]) => `${b}:${c}:${v}`)),
  );

  return smallest.filter(([b, c, v]) => {
    const key = `${b}:${c}:${v}`;
    return sets.every((set) => set.has(key));
  });
}

function extractGlossTokens(gloss?: string): string[] {
  if (!gloss) return [];
  const cleaned = gloss.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');
  const tokens = cleaned.split(/[^A-Za-z'’]+/);
  const result: string[] = [];
  for (const tok of tokens) {
    const norm = normalizeSearchWord(tok);
    if (norm && norm.length >= 2 && !GLOSS_STOPWORDS.has(norm)) {
      result.push(norm);
    }
  }
  return result;
}

function isTokenMatch(
  normalizedToken: string,
  exactTargets: Set<string>,
  allowInflections: boolean,
): boolean {
  if (!normalizedToken) return false;
  if (exactTargets.has(normalizedToken)) return true;
  if (!allowInflections) return false;

  for (const target of exactTargets) {
    if (target.length < 3) continue;
    if (
      normalizedToken === `${target}s` ||
      normalizedToken === `${target}es` ||
      normalizedToken === `${target}ed` ||
      normalizedToken === `${target}d` ||
      normalizedToken === `${target}ing` ||
      normalizedToken === `${target}eth`
    ) {
      return true;
    }
    if (
      target.length >= 5 &&
      normalizedToken.length >= 4 &&
      (target.startsWith(normalizedToken) || normalizedToken.startsWith(target.slice(0, -1)))
    ) {
      // Guard against overly broad short stems
      if (Math.abs(target.length - normalizedToken.length) <= 3) {
        return true;
      }
    }
  }
  return false;
}

function findMatchRanges(
  text: string,
  targetWords: string[],
  allowInflections: boolean,
): MatchedRange[] {
  if (!text || targetWords.length === 0) return [];
  const exactTargets = new Set(targetWords.map((w) => normalizeSearchWord(w)).filter(Boolean));
  if (exactTargets.size === 0) return [];

  const ranges: MatchedRange[] = [];
  const regex = /[A-Za-z]+(?:['’][A-Za-z]+)?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const norm = normalizeSearchWord(raw);
    if (isTokenMatch(norm, exactTargets, allowInflections)) {
      ranges.push({ start: match.index, end: match.index + raw.length });
    }
  }
  return ranges;
}

function computePrefixSuggestions(
  shard: Record<string, EnShardEntry>,
  word: string,
  limit = 6,
): string[] {
  if (!word || word.length < 2) return [];
  const prefixMatches: Array<{ word: string; count: number }> = [];
  const stem = word.slice(0, Math.min(word.length, 4));
  for (const [candidate, entry] of Object.entries(shard)) {
    if (candidate === word) continue;
    if (candidate.startsWith(word) || (stem.length >= 3 && candidate.startsWith(stem))) {
      const { totalCount } = unwrapEnHits(entry);
      prefixMatches.push({ word: candidate, count: totalCount });
    }
  }
  prefixMatches.sort((a, b) => {
    const aStarts = a.word.startsWith(word) ? 0 : 1;
    const bStarts = b.word.startsWith(word) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    return b.count - a.count;
  });
  return prefixMatches.slice(0, limit).map((item) => item.word);
}

interface RawSearchState {
  meta: SearchIndexMeta | null;
  hits: HitTuple[];
  totalCount: number;
  occurrenceCount: number;
  isTruncated: boolean;
  lemmaMeta: LemmaMeta | null;
  suggestions: string[];
  targetEnglishWords: string[];
  activeStrongsCode: string | null;
}

const EMPTY_RAW_STATE: RawSearchState = {
  meta: null,
  hits: [],
  totalCount: 0,
  occurrenceCount: 0,
  isTruncated: false,
  lemmaMeta: null,
  suggestions: [],
  targetEnglishWords: [],
  activeStrongsCode: null,
};

export function useWordSearch(
  query: WordSearchQuery | null,
  mode: 'strongs' | 'english',
  translationId: string,
  options?: UseWordSearchOptions,
): UseWordSearchResult {
  const safeTranslation = (translationId || 'bsb').toLowerCase() === 'web' ? 'web' : 'bsb';
  const bookFilter = options?.bookFilter ?? null;
  const testamentFilter = options?.testamentFilter ?? 'all';
  const pageSize = options?.pageSize ?? DEFAULT_PAGE_SIZE;

  const normalizedStrongs = normalizeStrongsCode(query?.strongs);
  const englishWords = useMemo(
    () => extractSearchWords(query?.englishWord),
    [query?.englishWord],
  );
  const englishKey = englishWords.join(' ');

  const [rawState, setRawState] = useState<RawSearchState>(EMPTY_RAW_STATE);
  const [indexLoading, setIndexLoading] = useState<boolean>(false);
  const [indexError, setIndexError] = useState<string | null>(null);

  const [visibleLimit, setVisibleLimit] = useState<number>(pageSize);
  const [results, setResults] = useState<WordSearchVerseResult[]>([]);
  const [hydrating, setHydrating] = useState<boolean>(false);
  const [hydratingMore, setHydratingMore] = useState<boolean>(false);

  // Reset pagination whenever query, mode, or filters change
  useEffect(() => {
    setVisibleLimit(pageSize);
  }, [mode, normalizedStrongs, englishKey, bookFilter, testamentFilter, pageSize]);

  // Step 1: Load metadata + search index shard(s)
  useEffect(() => {
    if (!query) {
      setRawState(EMPTY_RAW_STATE);
      setIndexLoading(false);
      setIndexError(null);
      return;
    }

    const canRunStrongs = mode === 'strongs' && Boolean(normalizedStrongs);
    const canRunEnglish = englishWords.length > 0;

    if (mode === 'strongs' && !canRunStrongs) {
      setRawState(EMPTY_RAW_STATE);
      setIndexLoading(false);
      setIndexError(null);
      return;
    }
    if (mode === 'english' && !canRunEnglish) {
      setRawState(EMPTY_RAW_STATE);
      setIndexLoading(false);
      setIndexError(null);
      return;
    }

    let cancelled = false;
    setIndexLoading(true);
    setIndexError(null);

    async function runIndexLookup() {
      const meta = await fetchMeta();
      if (cancelled) return;

      if (mode === 'strongs') {
        const shardKey = getStrongsShardKey(normalizedStrongs);
        const shard = await fetchStrongsShard(shardKey);
        if (cancelled) return;

        const entry = shard[normalizedStrongs];
        if (!entry) {
          setRawState({
            ...EMPTY_RAW_STATE,
            meta,
            activeStrongsCode: normalizedStrongs,
          });
          setIndexLoading(false);
          return;
        }

        const glossTokens = extractGlossTokens(entry.gloss);
        const queryWordTokens = extractGlossTokens(query?.englishWord);
        const targetEnglishWords = Array.from(new Set([...glossTokens, ...queryWordTokens]));

        setRawState({
          meta,
          hits: entry.hits,
          totalCount: entry.hits.length,
          occurrenceCount: entry.count,
          isTruncated: false,
          lemmaMeta: {
            strongs: normalizedStrongs,
            orig: entry.orig,
            ancient: entry.ancient,
            translit: entry.translit,
            gloss: entry.gloss,
            count: entry.count,
            verseCount: entry.hits.length,
          },
          suggestions: [],
          targetEnglishWords,
          activeStrongsCode: normalizedStrongs,
        });
        setIndexLoading(false);
        return;
      }

      // English mode (single or multi-word intersection)
      const uniqueLetters = Array.from(new Set(englishWords.map((w) => w[0])));
      const loadedShards = await Promise.all(uniqueLetters.map((l) => fetchEnShard(l)));
      if (cancelled) return;

      const shardMap = new Map<string, Record<string, EnShardEntry>>();
      uniqueLetters.forEach((l, i) => {
        shardMap.set(l, loadedShards[i]);
      });

      if (englishWords.length === 1) {
        const word = englishWords[0];
        const shard = shardMap.get(word[0]) ?? {};
        const { hits, totalCount, isTruncated } = unwrapEnHits(shard[word]);
        const suggestions = hits.length === 0 ? computePrefixSuggestions(shard, word) : [];

        setRawState({
          meta,
          hits,
          totalCount,
          occurrenceCount: totalCount,
          isTruncated,
          lemmaMeta: null,
          suggestions,
          targetEnglishWords: [word],
          activeStrongsCode: null,
        });
        setIndexLoading(false);
        return;
      }

      // Multi-word intersection
      const hitLists: HitTuple[][] = [];
      for (const word of englishWords) {
        const shard = shardMap.get(word[0]) ?? {};
        const { hits } = unwrapEnHits(shard[word]);
        hitLists.push(hits);
      }
      const intersected = intersectHits(hitLists);
      setRawState({
        meta,
        hits: intersected,
        totalCount: intersected.length,
        occurrenceCount: intersected.length,
        isTruncated: false,
        lemmaMeta: null,
        suggestions: [],
        targetEnglishWords: englishWords,
        activeStrongsCode: null,
      });
      setIndexLoading(false);
    }

    runIndexLookup().catch((err: unknown) => {
      if (!cancelled) {
        setIndexError(err instanceof Error ? err.message : 'Unable to search index');
        setRawState(EMPTY_RAW_STATE);
        setIndexLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [query, mode, normalizedStrongs, englishKey, englishWords]);

  // Step 2: Compute full book distribution across all matching hits
  const bookCounts = useMemo<BookDistributionItem[]>(() => {
    const meta = rawState.meta;
    if (!meta || rawState.hits.length === 0) return [];

    const countsByBookIdx = new Map<number, number>();
    for (const [bookIdx] of rawState.hits) {
      countsByBookIdx.set(bookIdx, (countsByBookIdx.get(bookIdx) ?? 0) + 1);
    }

    const items: BookDistributionItem[] = [];
    for (const [bookIdx, count] of countsByBookIdx.entries()) {
      const bookMeta = meta.books[bookIdx];
      if (!bookMeta) continue;
      items.push({
        bookIdx,
        bookId: bookMeta.id,
        name: bookMeta.name,
        abbr: bookMeta.abbr,
        testament: bookMeta.testament,
        count,
      });
    }
    items.sort((a, b) => a.bookIdx - b.bookIdx);
    return items;
  }, [rawState.meta, rawState.hits]);

  // Step 3: Filter hits by testament & selected book
  const filteredHits = useMemo<HitTuple[]>(() => {
    const meta = rawState.meta;
    if (!meta || rawState.hits.length === 0) return [];
    if (!bookFilter && testamentFilter === 'all') return rawState.hits;

    return rawState.hits.filter(([bookIdx]) => {
      const b = meta.books[bookIdx];
      if (!b) return false;
      if (testamentFilter !== 'all' && b.testament !== testamentFilter) return false;
      if (bookFilter && b.id !== bookFilter) return false;
      return true;
    });
  }, [rawState.meta, rawState.hits, bookFilter, testamentFilter]);

  // Step 4: Hydrate visible slice with readable English verse text + matched word ranges
  useEffect(() => {
    const meta = rawState.meta;
    if (!meta || filteredHits.length === 0) {
      setResults([]);
      setHydrating(false);
      setHydratingMore(false);
      return;
    }

    const slice = filteredHits.slice(0, visibleLimit);
    const uniqueBookIds = Array.from(
      new Set(
        slice
          .map(([bookIdx]) => meta.books[bookIdx]?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    let cancelled = false;
    const isInitialBatch = visibleLimit <= pageSize;
    if (isInitialBatch) {
      setHydrating(true);
    } else {
      setHydratingMore(true);
    }

    const activeMeta = meta;
    async function hydrateVisible() {
      const textEntries = await Promise.all(
        uniqueBookIds.map(async (bookId) => {
          const chapters = await fetchBookText(bookId, safeTranslation);
          return [bookId, chapters] as const;
        }),
      );

      let originalChapterMap: Map<string, Record<string, OriginalVerseLite>> | null = null;
      if (rawState.activeStrongsCode) {
        const chapterPairs = new Map<string, { bookId: string; chapter: number }>();
        for (const [bookIdx, ch] of slice) {
          const bId = activeMeta.books[bookIdx]?.id;
          if (!bId) continue;
          const key = `${bId}:${ch}`;
          if (!chapterPairs.has(key)) {
            chapterPairs.set(key, { bookId: bId, chapter: ch });
          }
        }
        const origEntries = await Promise.all(
          Array.from(chapterPairs.entries()).map(async ([key, { bookId, chapter }]) => {
            const verses = await fetchOriginalChapter(bookId, chapter);
            return [key, verses] as const;
          }),
        );
        originalChapterMap = new Map(origEntries);
      }

      if (cancelled || !meta) return;

      const textByBook = new Map(textEntries);
      const hydrated: WordSearchVerseResult[] = [];

      for (const [bookIdx, chapter, verse] of slice) {
        const bookMeta = meta.books[bookIdx];
        if (!bookMeta) continue;
        const chapters = textByBook.get(bookMeta.id);
        const verseText = chapters?.[String(chapter)]?.[String(verse)] ?? '';

        let targetWords = rawState.targetEnglishWords;
        let originalMatch: WordSearchVerseResult['originalMatch'] | undefined;

        if (rawState.activeStrongsCode && originalChapterMap) {
          const origVerse = originalChapterMap
            .get(`${bookMeta.id}:${chapter}`)
            ?.[String(verse)];
          const matchedWord = origVerse?.words?.find(
            (w) => normalizeStrongsCode(w.strongs) === rawState.activeStrongsCode,
          );
          if (matchedWord) {
            originalMatch = {
              orig: matchedWord.orig,
              translit: matchedWord.translit,
              gloss: matchedWord.gloss,
            };
            const specificGlossTokens = extractGlossTokens(matchedWord.gloss);
            if (specificGlossTokens.length > 0) {
              targetWords = Array.from(
                new Set([...specificGlossTokens, ...rawState.targetEnglishWords]),
              );
            }
          }
        }

        const allowInflections = Boolean(rawState.activeStrongsCode);
        const matchRanges = findMatchRanges(verseText, targetWords, allowInflections);

        hydrated.push({
          bookIdx,
          bookId: bookMeta.id,
          bookName: bookMeta.name,
          bookAbbr: bookMeta.abbr,
          testament: bookMeta.testament,
          chapter,
          verse,
          ref: `${bookMeta.name} ${chapter}:${verse}`,
          text: verseText,
          matchRanges,
          originalMatch,
        });
      }

      setResults(hydrated);
      setHydrating(false);
      setHydratingMore(false);
    }

    hydrateVisible().catch((err: unknown) => {
      if (!cancelled) {
        setIndexError(err instanceof Error ? err.message : 'Unable to hydrate verses');
        setHydrating(false);
        setHydratingMore(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    rawState.meta,
    rawState.targetEnglishWords,
    rawState.activeStrongsCode,
    filteredHits,
    visibleLimit,
    safeTranslation,
    pageSize,
  ]);

  const loadMore = useCallback(() => {
    setVisibleLimit((prev) => {
      if (prev >= filteredHits.length) return prev;
      return prev + pageSize;
    });
  }, [filteredHits.length, pageSize]);

  return {
    loading: indexLoading || (hydrating && results.length === 0),
    hydratingMore,
    error: indexError,
    totalCount: rawState.totalCount,
    occurrenceCount: rawState.occurrenceCount,
    isTruncated: rawState.isTruncated,
    filteredCount: filteredHits.length,
    hasMore: visibleLimit < filteredHits.length,
    lemmaMeta: rawState.lemmaMeta,
    bookCounts,
    suggestions: rawState.suggestions,
    results,
    loadMore,
    meta: rawState.meta,
  };
}
