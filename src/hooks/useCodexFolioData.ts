import { useCallback, useEffect, useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import { fetchEsvChapter, getCachedEsvChapter, type EsvChapterResult } from '../utils/esvApi';
import { greekToPhonetic } from '../utils/greekPhonetics';
import { normalizeStrongs, type LexiconShard } from './useLexicon';
import type { ChapterPixelMap, PixelBox, PixelWitnessEntry, PixelWordEntry } from './usePixelLookup';

export type SupportedCodexId = 'codex-vaticanus' | 'leningrad-codex' | 'codex-sinaiticus';

export interface CodexFolioSpan {
  bookId: string;
  bookName: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
}

export interface CodexColBounds {
  col: number;
  xMin: number;
  xMax: number;
}

export interface CodexFolioEntry {
  folio: string;
  label: string;
  index: number;
  imagePath: string;
  imageWidth: number;
  imageHeight: number;
  columns: number;
  colBoundsPct: CodexColBounds[];
  spans: CodexFolioSpan[];
  pixelMapShards: string[];
  verseCount: number;
  wordCount: number;
  summaryRef: string;
}

export interface CodexSectionBook {
  bookId: string;
  bookName: string;
  firstFolio: string | null;
  lastFolio: string | null;
  folioCount: number;
  isLacuna?: boolean;
  lacunaNote?: string;
}

export interface CodexSection {
  id: string;
  label: string;
  books: CodexSectionBook[];
}

export interface CodexEndLacuna {
  afterRef: string;
  note: string;
  bridgeCodexId?: string;
}

export interface CodexManifest {
  codexId: SupportedCodexId;
  title: string;
  subtitle: string;
  direction: 'ltr' | 'rtl';
  language: 'greek' | 'hebrew';
  totalFolios: number;
  sections: CodexSection[];
  endLacuna?: CodexEndLacuna;
  folios: CodexFolioEntry[];
}

export interface CodexFolioWord {
  id: string;
  bookId: string;
  bookName: string;
  chapter: number;
  verse: number;
  wordIndex: number;
  column: number;
  orig: string;
  ancient: string;
  translit: string;
  pronunciation: string;
  gloss: string;
  strongs: string;
  pct: PixelBox;
  allSegmentsPct: PixelBox[];
  isNomenSacrum: boolean;
  nomenSacrumNote?: string;
  isSplit?: boolean;
}

export interface CodexFolioVerse {
  key: string;
  bookId: string;
  bookName: string;
  chapter: number;
  verse: number;
  ref: string;
  column: number;
  verseBoxPct: PixelBox;
  continuesOnNextFolio?: string;
  continuedFromPrevFolio?: string;
  words: CodexFolioWord[];
  digitalText: string;
  ancientText: string;
  englishText: string;
  englishSource: 'ESV' | 'BSB';
}

interface OriginalShardWord {
  orig: string;
  ancient: string;
  translit?: string;
  gloss?: string;
  strongs?: string;
}

interface OriginalShardVerse {
  language?: string;
  text?: string;
  originalText?: string;
  ancientScript?: string;
  words?: OriginalShardWord[];
}

interface OriginalChapterShard {
  bookId: string;
  chapter: string | number;
  verses: Record<string, OriginalShardVerse>;
}

interface BsbBookFile {
  bookId: string;
  translation: string;
  chapters: Record<string, Record<string, string>>;
}

// ---------------------------------------------------------------------------
// Module-level caches & in-flight deduplication
// ---------------------------------------------------------------------------

const manifestCache = new Map<SupportedCodexId, CodexManifest>();
const manifestInFlight = new Map<SupportedCodexId, Promise<CodexManifest>>();

const pixelShardCache = new Map<string, ChapterPixelMap>();
const pixelShardInFlight = new Map<string, Promise<ChapterPixelMap | null>>();

const originalShardCache = new Map<string, OriginalChapterShard>();
const originalShardInFlight = new Map<string, Promise<OriginalChapterShard | null>>();

const lexiconShardCache = new Map<string, LexiconShard>();
const lexiconShardInFlight = new Map<string, Promise<LexiconShard | null>>();

const bsbBookCache = new Map<string, Record<string, Record<string, string>>>();
const bsbBookInFlight = new Map<string, Promise<Record<string, Record<string, string>> | null>>();

const LAST_FOLIO_STORAGE_PREFIX = 'sources_codex_last_folio_';

export function saveLastReadCodexFolio(codexId: SupportedCodexId, folio: string): void {
  if (!codexId || !folio || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LAST_FOLIO_STORAGE_PREFIX}${codexId}`, folio);
  } catch {
    // Ignore private mode / quota errors
  }
}

export function getLastReadCodexFolio(codexId: SupportedCodexId): string | null {
  if (!codexId || typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(`${LAST_FOLIO_STORAGE_PREFIX}${codexId}`);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

async function fetchJsonSafe<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || !text.trim() || text.trimStart().startsWith('<')) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function loadCodexManifest(codexId: SupportedCodexId): Promise<CodexManifest> {
  const cached = manifestCache.get(codexId);
  if (cached) return cached;

  const existing = manifestInFlight.get(codexId);
  if (existing) return existing;

  const url = assetUrl(`/bible-text/${codexId}-folios.json`);
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load ${codexId} manifest (${res.status})`);
      }
      const data = (await res.json()) as CodexManifest;
      manifestCache.set(codexId, data);
      return data;
    })
    .finally(() => {
      manifestInFlight.delete(codexId);
    });

  manifestInFlight.set(codexId, promise);
  return promise;
}

async function loadPixelMapShard(shardKey: string): Promise<ChapterPixelMap | null> {
  const cached = pixelShardCache.get(shardKey);
  if (cached) return cached;

  const pending = pixelShardInFlight.get(shardKey);
  if (pending) return pending;

  const [bookId, chapterStr] = shardKey.split('/');
  const url = assetUrl(`/pixel-map/${encodeURIComponent(bookId)}/${encodeURIComponent(chapterStr)}.json`);
  const promise = fetchJsonSafe<ChapterPixelMap>(url)
    .then((data) => {
      if (data && data.verses) {
        pixelShardCache.set(shardKey, data);
        return data;
      }
      return null;
    })
    .finally(() => {
      pixelShardInFlight.delete(shardKey);
    });

  pixelShardInFlight.set(shardKey, promise);
  return promise;
}

async function loadOriginalShard(shardKey: string): Promise<OriginalChapterShard | null> {
  const cached = originalShardCache.get(shardKey);
  if (cached) return cached;

  const pending = originalShardInFlight.get(shardKey);
  if (pending) return pending;

  const [bookId, chapterStr] = shardKey.split('/');
  const url = assetUrl(
    `/bible-text/original/${encodeURIComponent(bookId)}/${encodeURIComponent(chapterStr)}.json`,
  );
  const promise = fetchJsonSafe<OriginalChapterShard>(url)
    .then((data) => {
      if (data && data.verses) {
        originalShardCache.set(shardKey, data);
        return data;
      }
      return null;
    })
    .finally(() => {
      originalShardInFlight.delete(shardKey);
    });

  originalShardInFlight.set(shardKey, promise);
  return promise;
}

function getLexiconShardKey(canonicalStrongs: string): string {
  const prefix = canonicalStrongs[0];
  const num = Number.parseInt(canonicalStrongs.slice(1), 10);
  const bucket = Math.floor(num / 1000) % 10;
  return `${prefix}${bucket}`;
}

async function loadLexiconShardCached(shardKey: string): Promise<LexiconShard | null> {
  const cached = lexiconShardCache.get(shardKey);
  if (cached) return cached;

  const pending = lexiconShardInFlight.get(shardKey);
  if (pending) return pending;

  const url = assetUrl(`/lexicon/${encodeURIComponent(shardKey)}.json`);
  const promise = fetchJsonSafe<LexiconShard>(url)
    .then((data) => {
      if (data) {
        lexiconShardCache.set(shardKey, data);
        return data;
      }
      return null;
    })
    .finally(() => {
      lexiconShardInFlight.delete(shardKey);
    });

  lexiconShardInFlight.set(shardKey, promise);
  return promise;
}

async function loadBsbBookChapters(
  bookId: string,
): Promise<Record<string, Record<string, string>> | null> {
  const cached = bsbBookCache.get(bookId);
  if (cached) return cached;

  const pending = bsbBookInFlight.get(bookId);
  if (pending) return pending;

  const url = assetUrl(`/bible-text/bsb/${encodeURIComponent(bookId)}.json`);
  const promise = fetchJsonSafe<BsbBookFile>(url)
    .then((data) => {
      if (data && data.chapters) {
        bsbBookCache.set(bookId, data.chapters);
        return data.chapters;
      }
      return null;
    })
    .finally(() => {
      bsbBookInFlight.delete(bookId);
    });

  bsbBookInFlight.set(bookId, promise);
  return promise;
}

// ---------------------------------------------------------------------------
// Text normalization, Transliteration fallback & Nomina Sacra helpers
// ---------------------------------------------------------------------------

function normalizeScriptForMatch(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0591-\u05c7]/g, '')
    .replace(/[ςϲ]/g, 'σ')
    .replace(/[^a-z\u0370-\u03ff\u1f00-\u1fff\u05d0-\u05ea0-9]/gi, '')
    .toLowerCase();
}

const GREEK_TRANSLIT_MAP: Record<string, string> = {
  α: 'a',
  β: 'b',
  γ: 'g',
  δ: 'd',
  ε: 'e',
  ζ: 'z',
  η: 'ē',
  θ: 'th',
  ι: 'i',
  κ: 'k',
  λ: 'l',
  μ: 'm',
  ν: 'n',
  ξ: 'x',
  ο: 'o',
  π: 'p',
  ρ: 'r',
  σ: 's',
  ς: 's',
  ϲ: 's',
  τ: 't',
  υ: 'u',
  φ: 'ph',
  χ: 'ch',
  ψ: 'ps',
  ω: 'ō',
};

const HEBREW_TRANSLIT_MAP: Record<string, string> = {
  א: "'",
  ב: 'b',
  ג: 'g',
  ד: 'd',
  ה: 'h',
  ו: 'w',
  ז: 'z',
  ח: 'ch',
  ט: 't',
  י: 'y',
  כ: 'k',
  ך: 'k',
  ל: 'l',
  מ: 'm',
  ם: 'm',
  נ: 'n',
  ן: 'n',
  ס: 's',
  ע: "'",
  פ: 'p',
  ף: 'p',
  צ: 'ts',
  ץ: 'ts',
  ק: 'q',
  ר: 'r',
  ש: 'sh',
  ת: 't',
};

function fallbackTranslit(orig: string, isGreek: boolean): string {
  const clean = normalizeScriptForMatch(orig);
  if (!clean) return orig;
  const map = isGreek ? GREEK_TRANSLIT_MAP : HEBREW_TRANSLIT_MAP;
  let out = '';
  for (const ch of clean) {
    out += map[ch] ?? ch;
  }
  return out || orig;
}

const CONTRACTED_NOMINA_SACRA_FORMS = new Set([
  'ΘΣ', 'ΘΥ', 'ΘΩ', 'ΘΝ',
  'ΚΣ', 'ΚΥ', 'ΚΩ', 'ΚΝ',
  'ΙΣ', 'ΙΥ', 'ΙΩ', 'ΙΝ', 'ΙΗ',
  'ΧΣ', 'ΧΥ', 'ΧΩ', 'ΧΝ',
  'ΠΝΑ', 'ΠΝΣ', 'ΠΝΙ', 'ΠΝΤΣ', 'ΠΝΤΙ', 'ΠΝΤΑ',
  'ΠΗΡ', 'ΠΡΣ', 'ΠΡΙ', 'ΠΡΑ', 'ΠΡΩΝ', 'ΠΡΑΣ',
  'ΜΗΡ', 'ΜΡΣ', 'ΜΡΙ', 'ΜΡΑ',
  'ΥΣ', 'ΥΥ', 'ΥΩ', 'ΥΝ',
  'ΣΗΡ', 'ΣΡΣ', 'ΣΡΙ', 'ΣΡΑ',
  'ΣΤΣ', 'ΣΤΥ', 'ΣΤΩ', 'ΣΤΝ',
  'ΔΑΔ', 'ΙΗΛ', 'ΙΣΛ', 'ΙΛΗΜ',
  'ΑΝΟΣ', 'ΑΝΟΥ', 'ΑΝΩ', 'ΑΝΟΝ', 'ΑΝΩΝ', 'ΑΝΟΙΣ', 'ΑΝΟΥΣ',
  'ΟΥΝΟΣ', 'ΟΥΝΟΥ', 'ΟΥΝΩ', 'ΟΥΝΟΝ', 'ΟΥΝΩΝ', 'ΟΥΝΟΙΣ', 'ΟΥΝΟΥΣ',
]);

function addOverbar(letters: string): string {
  return letters
    .split('')
    .map((c) => `${c}\u0305`)
    .join('');
}

function detectNomenSacrum(
  wd: PixelWordEntry,
  isGreek: boolean,
): { isNomenSacrum: boolean; nomenSacrumNote?: string } {
  if (!isGreek) return { isNomenSacrum: false };

  const ancientClean = String(wd.fullAncient || wd.ancient || '')
    .toUpperCase()
    .replace(/[^Α-Ω]/g, '');
  const origNormLen = normalizeScriptForMatch(wd.orig || '').length;

  const flagged = wd.paleographyResolution === 'nomen_sacrum_convention';
  const contracted =
    ancientClean.length >= 2 &&
    ancientClean.length < origNormLen &&
    CONTRACTED_NOMINA_SACRA_FORMS.has(ancientClean);

  if (!flagged && !contracted) {
    return { isNomenSacrum: false };
  }

  if (ancientClean && ancientClean.length < origNormLen) {
    return {
      isNomenSacrum: true,
      nomenSacrumNote: `Contracted sacred name (${addOverbar(ancientClean)} → ${wd.orig})`,
    };
  }

  return {
    isNomenSacrum: true,
    nomenSacrumNote: `Sacred name convention (${wd.orig})`,
  };
}

function spanContainsVerse(
  spans: CodexFolioSpan[] | undefined,
  bookId: string,
  chapter: number,
  verse: number,
): boolean {
  if (!spans || spans.length === 0) return false;
  return spans.some(
    (s) =>
      s.bookId === bookId &&
      s.chapter === chapter &&
      verse >= s.startVerse &&
      verse <= s.endVerse,
  );
}

function resolveWordColumn(
  wd: PixelWordEntry,
  fallbackCol: number,
  colBoundsPct: CodexColBounds[],
): number {
  if (!colBoundsPct || colBoundsPct.length === 0 || !wd.pct) {
    return fallbackCol;
  }
  const cx = wd.pct.x + wd.pct.w / 2;
  for (const bound of colBoundsPct) {
    if (cx >= bound.xMin - 0.5 && cx <= bound.xMax + 0.5) {
      return bound.col;
    }
  }
  // Nearest column center fallback
  let bestCol = fallbackCol;
  let bestDist = Infinity;
  for (const bound of colBoundsPct) {
    const center = (bound.xMin + bound.xMax) / 2;
    const dist = Math.abs(cx - center);
    if (dist < bestDist) {
      bestDist = dist;
      bestCol = bound.col;
    }
  }
  return bestCol;
}

function unionBoxes(boxes: PixelBox[]): PixelBox {
  if (boxes.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  let xMin = Infinity;
  let yMin = Infinity;
  let xMax = -Infinity;
  let yMax = -Infinity;
  for (const b of boxes) {
    if (b.x < xMin) xMin = b.x;
    if (b.y < yMin) yMin = b.y;
    if (b.x + b.w > xMax) xMax = b.x + b.w;
    if (b.y + b.h > yMax) yMax = b.y + b.h;
  }
  return {
    x: Math.round(xMin * 100) / 100,
    y: Math.round(yMin * 100) / 100,
    w: Math.round((xMax - xMin) * 100) / 100,
    h: Math.round((yMax - yMin) * 100) / 100,
  };
}

// ---------------------------------------------------------------------------
// Public Hook 1: useCodexManifest
// ---------------------------------------------------------------------------

export function useCodexManifest(codexId: SupportedCodexId | null): {
  manifest: CodexManifest | null;
  loading: boolean;
  error: string | null;
  findFolioForVerse: (bookId: string, chapter: number, verse: number) => CodexFolioEntry | null;
  findFolioById: (folioId: string) => CodexFolioEntry | null;
} {
  const [manifest, setManifest] = useState<CodexManifest | null>(() =>
    codexId ? (manifestCache.get(codexId) ?? null) : null,
  );
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(codexId && !manifestCache.has(codexId)),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!codexId) {
      setManifest(null);
      setLoading(false);
      setError(null);
      return;
    }

    const cached = manifestCache.get(codexId);
    if (cached) {
      setManifest(cached);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setManifest(null);
    setLoading(true);
    setError(null);

    loadCodexManifest(codexId)
      .then((data) => {
        if (!cancelled) {
          setManifest(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load codex manifest');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [codexId]);

  const findFolioForVerse = useCallback(
    (bookId: string, chapter: number, verse: number): CodexFolioEntry | null => {
      if (!manifest || !bookId) return null;
      const cleanBook = bookId.trim().toLowerCase();
      const safeChapter = Math.max(1, Math.floor(chapter || 1));
      const safeVerse = Math.max(1, Math.floor(verse || 1));

      // Exact span match
      const exact = manifest.folios.find((f) =>
        spanContainsVerse(f.spans, cleanBook, safeChapter, safeVerse),
      );
      if (exact) return exact;

      // Fallback: nearest folio in that book (e.g. if a single verse like John 7:53 or Mark 16:9 is omitted)
      const bookFolios = manifest.folios.filter((f) =>
        f.spans.some((s) => s.bookId === cleanBook),
      );
      if (bookFolios.length === 0) return null;

      const targetKey = safeChapter * 1000 + safeVerse;
      let bestPreceding: CodexFolioEntry = bookFolios[0];
      for (const f of bookFolios) {
        const firstSpan = f.spans.find((s) => s.bookId === cleanBook);
        if (!firstSpan) continue;
        const startKey = firstSpan.chapter * 1000 + firstSpan.startVerse;
        if (startKey <= targetKey) {
          bestPreceding = f;
        } else {
          break;
        }
      }
      return bestPreceding;
    },
    [manifest],
  );

  const findFolioById = useCallback(
    (folioId: string): CodexFolioEntry | null => {
      if (!manifest || !folioId) return null;
      const needle = folioId.trim().toLowerCase();
      return (
        manifest.folios.find(
          (f) => f.folio.toLowerCase() === needle || f.label.toLowerCase() === needle,
        ) ?? null
      );
    },
    [manifest],
  );

  return useMemo(
    () => ({
      manifest,
      loading,
      error,
      findFolioForVerse,
      findFolioById,
    }),
    [manifest, loading, error, findFolioForVerse, findFolioById],
  );
}

// ---------------------------------------------------------------------------
// Public Hook 2: useCodexFolioData
// ---------------------------------------------------------------------------

interface RawSegmentWord {
  entry: PixelWordEntry;
  column: number;
}

interface LogicalGroupedWord {
  first: PixelWordEntry;
  column: number;
  allSegmentsPct: PixelBox[];
}

function groupSplitSegments(
  rawList: RawSegmentWord[],
  origWords: OriginalShardWord[],
): LogicalGroupedWord[] {
  if (rawList.length === 0) return [];

  // Count occurrences in origWords so genuine consecutive duplicates (e.g. ναὶ ναὶ)
  // are preserved when origWords confirms them.
  const origNorms = origWords.map((ow) => normalizeScriptForMatch(ow.orig));
  const hasAdjacentIdenticalInOrig = (normWord: string): boolean => {
    for (let i = 0; i < origNorms.length - 1; i += 1) {
      if (origNorms[i] === normWord && origNorms[i + 1] === normWord) {
        return true;
      }
    }
    return false;
  };

  const groups: LogicalGroupedWord[] = [];

  for (let i = 0; i < rawList.length; i += 1) {
    const cur = rawList[i];
    const curSegments: PixelBox[] =
      Array.isArray(cur.entry.segments) && cur.entry.segments.length > 0
        ? cur.entry.segments.map((s) => s.pct)
        : Array.isArray(cur.entry.boxes) && cur.entry.boxes.length > 0
          ? cur.entry.boxes
          : [cur.entry.pct];

    const prevGroup = groups[groups.length - 1];
    const prevRaw = i > 0 ? rawList[i - 1] : null;

    let isContinuationOfPrev = false;
    if (prevGroup && prevRaw) {
      const sameOrig =
        normalizeScriptForMatch(prevRaw.entry.orig) ===
          normalizeScriptForMatch(cur.entry.orig) &&
        normalizeScriptForMatch(cur.entry.orig).length > 0;
      const prevStrongs = normalizeStrongs(prevRaw.entry.strongs);
      const curStrongs = normalizeStrongs(cur.entry.strongs);
      const sameStrongs = !prevStrongs || !curStrongs || prevStrongs === curStrongs;

      const explicitPartSplit =
        prevRaw.entry.part !== undefined &&
        cur.entry.part !== undefined &&
        cur.entry.part > prevRaw.entry.part &&
        prevRaw.entry.fullAncient &&
        prevRaw.entry.fullAncient === cur.entry.fullAncient;

      const lineOrColWrap =
        prevRaw.entry.line !== cur.entry.line || prevRaw.column !== cur.column;

      if (
        explicitPartSplit ||
        (sameOrig &&
          sameStrongs &&
          lineOrColWrap &&
          !hasAdjacentIdenticalInOrig(normalizeScriptForMatch(cur.entry.orig)))
      ) {
        isContinuationOfPrev = true;
      }
    }

    if (isContinuationOfPrev && prevGroup) {
      prevGroup.allSegmentsPct.push(...curSegments);
    } else {
      groups.push({
        first: cur.entry,
        column: cur.column,
        allSegmentsPct: [...curSegments],
      });
    }
  }

  return groups;
}

export function useCodexFolioData(
  codexId: SupportedCodexId,
  folioEntry: CodexFolioEntry | null,
  nextFolio?: CodexFolioEntry | null,
  prevFolio?: CodexFolioEntry | null,
): {
  verses: CodexFolioVerse[];
  words: CodexFolioWord[];
  loading: boolean;
  error: string | null;
} {
  const [verses, setVerses] = useState<CodexFolioVerse[]>([]);
  const [words, setWords] = useState<CodexFolioWord[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const folioKey = folioEntry ? `${codexId}:${folioEntry.folio}` : '';
  const nextFolioKey = nextFolio?.folio ?? '';
  const prevFolioKey = prevFolio?.folio ?? '';

  useEffect(() => {
    if (!folioEntry) {
      setVerses([]);
      setWords([]);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const isGreek = codexId === 'codex-vaticanus' || codexId === 'codex-sinaiticus';

    async function hydrateFolio(): Promise<{
      verses: CodexFolioVerse[];
      words: CodexFolioWord[];
    }> {
      const entry = folioEntry!;
      const shardKeys =
        entry.pixelMapShards.length > 0
          ? entry.pixelMapShards
          : Array.from(new Set(entry.spans.map((s) => `${s.bookId}/${s.chapter}`)));

      const spanBookNameByBookId = new Map<string, string>();
      for (const sp of entry.spans) {
        if (!spanBookNameByBookId.has(sp.bookId)) {
          spanBookNameByBookId.set(sp.bookId, sp.bookName);
        }
      }

      // 1. Fetch pixel-map shards, original text shards, and ESV chapters in parallel
      const shardResults = await Promise.all(
        shardKeys.map(async (shardKey) => {
          const [bookId, chapterStr] = shardKey.split('/');
          const chapter = Number(chapterStr);
          const bookName = spanBookNameByBookId.get(bookId) || bookId;

          const cachedEsv = getCachedEsvChapter(bookId, chapter);
          const [pixelMap, origShard, esvResult] = await Promise.all([
            loadPixelMapShard(shardKey),
            loadOriginalShard(shardKey),
            cachedEsv
              ? Promise.resolve(cachedEsv)
              : fetchEsvChapter(bookId, chapter, bookName).catch(() => null),
          ]);

          return {
            shardKey,
            bookId,
            bookName,
            chapter,
            pixelMap,
            origShard,
            esvResult,
          };
        }),
      );

      // 2. Collect all matching verse witness entries for this folio in physical reading order
      interface PendingVerse {
        bookId: string;
        bookName: string;
        chapter: number;
        verse: number;
        witnesses: PixelWitnessEntry[];
        origVerse: OriginalShardVerse | null;
        esvResult: EsvChapterResult | null;
      }

      const pendingVerses: PendingVerse[] = [];
      const seenVerseKeys = new Set<string>();
      const hebrewStrongsShardsNeeded = new Set<string>();
      const bsbBooksNeeded = new Set<string>();

      const shardByKey = new Map(shardResults.map((r) => [r.shardKey, r]));

      // Iterate spans in exact reading order so verses are strictly ordered across chapter/book boundaries
      for (const span of entry.spans) {
        const shardKey = `${span.bookId}/${span.chapter}`;
        const shardBundle = shardByKey.get(shardKey);
        const pixelMap = shardBundle?.pixelMap;
        if (!pixelMap?.verses) continue;

        for (let v = span.startVerse; v <= span.endVerse; v += 1) {
          const vKey = `${span.bookId}:${span.chapter}:${v}`;
          if (seenVerseKeys.has(vKey)) continue;

          const allWitnesses = pixelMap.verses[String(v)];
          if (!Array.isArray(allWitnesses)) continue;

          const matchingWitnesses = allWitnesses
            .filter((w) => w.manuscriptId === codexId && w.folio === entry.folio)
            .sort((a, b) => (a.column ?? 99) - (b.column ?? 99));

          if (matchingWitnesses.length === 0) continue;
          seenVerseKeys.add(vKey);

          const origVerse = shardBundle?.origShard?.verses?.[String(v)] ?? null;
          const esvResult = shardBundle?.esvResult ?? null;

          if (!esvResult?.verses?.[String(v)]) {
            bsbBooksNeeded.add(span.bookId);
          }

          if (!isGreek) {
            for (const mw of matchingWitnesses) {
              for (const wd of mw.words || []) {
                const canonical = normalizeStrongs(wd.strongs, 'H');
                if (canonical && canonical.startsWith('H')) {
                  hebrewStrongsShardsNeeded.add(getLexiconShardKey(canonical));
                }
              }
            }
          }

          pendingVerses.push({
            bookId: span.bookId,
            bookName: span.bookName,
            chapter: span.chapter,
            verse: v,
            witnesses: matchingWitnesses,
            origVerse,
            esvResult,
          });
        }
      }

      // 3. Hydrate Hebrew lexicon shards (for phonetic pronunciation) & BSB backfill books in parallel
      const [lexShardsLoaded, bsbLoaded] = await Promise.all([
        Promise.all(
          Array.from(hebrewStrongsShardsNeeded).map(async (sk) => ({
            sk,
            data: await loadLexiconShardCached(sk),
          })),
        ),
        Promise.all(
          Array.from(bsbBooksNeeded).map(async (bid) => ({
            bid,
            chapters: await loadBsbBookChapters(bid),
          })),
        ),
      ]);

      const lexShardsMap = new Map<string, LexiconShard>();
      for (const item of lexShardsLoaded) {
        if (item.data) lexShardsMap.set(item.sk, item.data);
      }

      const bsbByBookId = new Map<string, Record<string, Record<string, string>>>();
      for (const item of bsbLoaded) {
        if (item.chapters) bsbByBookId.set(item.bid, item.chapters);
      }

      // 4. Assemble CodexFolioVerse & CodexFolioWord arrays
      const outVerses: CodexFolioVerse[] = [];
      const outWords: CodexFolioWord[] = [];

      for (const pv of pendingVerses) {
        const defaultCol = pv.witnesses[0]?.column ?? 1;
        const rawSegments: RawSegmentWord[] = [];

        for (const w of pv.witnesses) {
          const wCol = w.column ?? defaultCol;
          for (const wd of w.words || []) {
            rawSegments.push({
              entry: wd,
              column: resolveWordColumn(wd, wCol, entry.colBoundsPct),
            });
          }
        }

        const origWords = Array.isArray(pv.origVerse?.words) ? pv.origVerse!.words! : [];
        const grouped = groupSplitSegments(rawSegments, origWords);

        // Sequential + Strong's matcher against original/<book>/<ch>.json for transliteration
        let origCursor = 0;
        const verseWords: CodexFolioWord[] = grouped.map((gw, wordIndex) => {
          const wd = gw.first;
          const wdNorm = normalizeScriptForMatch(wd.orig);
          const wdStrongs = normalizeStrongs(wd.strongs, isGreek ? 'G' : 'H');

          let matchedOrig: OriginalShardWord | null = null;

          // Windowed forward search first (preserves sequential order for repeated words)
          const windowEnd = Math.min(origWords.length, origCursor + 5);
          for (let j = origCursor; j < windowEnd; j += 1) {
            if (wdNorm && normalizeScriptForMatch(origWords[j].orig) === wdNorm) {
              matchedOrig = origWords[j];
              origCursor = j + 1;
              break;
            }
          }
          if (!matchedOrig && wdStrongs) {
            for (let j = origCursor; j < windowEnd; j += 1) {
              const oStrongs = normalizeStrongs(origWords[j].strongs, isGreek ? 'G' : 'H');
              if (oStrongs && oStrongs === wdStrongs) {
                matchedOrig = origWords[j];
                origCursor = j + 1;
                break;
              }
            }
          }
          if (!matchedOrig && wdNorm) {
            for (let j = 0; j < origWords.length; j += 1) {
              if (normalizeScriptForMatch(origWords[j].orig) === wdNorm) {
                matchedOrig = origWords[j];
                break;
              }
            }
          }

          const translit =
            (wd.translit && wd.translit.trim()) ||
            (matchedOrig?.translit && matchedOrig.translit.trim()) ||
            fallbackTranslit(wd.orig, isGreek);

          let pronunciation = '';
          if (isGreek) {
            pronunciation = greekToPhonetic(wd.orig, translit);
          } else {
            if (wdStrongs && wdStrongs.startsWith('H')) {
              const shard = lexShardsMap.get(getLexiconShardKey(wdStrongs));
              pronunciation = shard?.[wdStrongs]?.pronunciation?.trim() || '';
            }
            if (!pronunciation) {
              pronunciation = translit;
            }
          }

          const { isNomenSacrum, nomenSacrumNote } = detectNomenSacrum(wd, isGreek);
          const allSegmentsPct = gw.allSegmentsPct;
          const isSplit = allSegmentsPct.length > 1;

          const wordObj: CodexFolioWord = {
            id: `${pv.bookId}:${pv.chapter}:${pv.verse}:${wordIndex}:0`,
            bookId: pv.bookId,
            bookName: pv.bookName,
            chapter: pv.chapter,
            verse: pv.verse,
            wordIndex,
            column: gw.column,
            orig: wd.orig || matchedOrig?.orig || '',
            ancient: wd.fullAncient || wd.ancient || matchedOrig?.ancient || '',
            translit,
            pronunciation,
            gloss: wd.gloss || matchedOrig?.gloss || '',
            strongs: wd.strongs || matchedOrig?.strongs || '',
            pct: allSegmentsPct[0] || wd.pct,
            allSegmentsPct,
            isNomenSacrum,
            ...(nomenSacrumNote ? { nomenSacrumNote } : {}),
            ...(isSplit ? { isSplit: true } : {}),
          };

          outWords.push(wordObj);
          return wordObj;
        });

        const continuesOnNextFolio = spanContainsVerse(
          nextFolio?.spans,
          pv.bookId,
          pv.chapter,
          pv.verse,
        )
          ? nextFolio!.label
          : undefined;

        const continuedFromPrevFolio = spanContainsVerse(
          prevFolio?.spans,
          pv.bookId,
          pv.chapter,
          pv.verse,
        )
          ? prevFolio!.label
          : undefined;

        const isCrossFolioSplit = Boolean(continuesOnNextFolio || continuedFromPrevFolio);
        const digitalFromOrig = pv.origVerse?.text || pv.origVerse?.originalText || '';
        const digitalText =
          !isCrossFolioSplit && digitalFromOrig
            ? digitalFromOrig
            : verseWords.map((w) => w.orig).join(' ');
        const ancientText = verseWords.map((w) => w.ancient).join(' ');

        const esvText = pv.esvResult?.verses?.[String(pv.verse)]?.trim() || '';
        let englishText = esvText;
        let englishSource: 'ESV' | 'BSB' = 'ESV';

        if (!englishText) {
          const bsbChapters = bsbByBookId.get(pv.bookId);
          englishText = bsbChapters?.[String(pv.chapter)]?.[String(pv.verse)]?.trim() || '';
          englishSource = 'BSB';
        }

        const verseBoxPct =
          pv.witnesses.length === 1 && pv.witnesses[0].verseBoxPct
            ? pv.witnesses[0].verseBoxPct
            : unionBoxes(verseWords.flatMap((w) => w.allSegmentsPct));

        const verseCol = verseWords[0]?.column ?? defaultCol;

        outVerses.push({
          key: `${pv.bookId}:${pv.chapter}:${pv.verse}`,
          bookId: pv.bookId,
          bookName: pv.bookName,
          chapter: pv.chapter,
          verse: pv.verse,
          ref: `${pv.bookName} ${pv.chapter}:${pv.verse}`,
          column: verseCol,
          verseBoxPct,
          ...(continuesOnNextFolio ? { continuesOnNextFolio } : {}),
          ...(continuedFromPrevFolio ? { continuedFromPrevFolio } : {}),
          words: verseWords,
          digitalText,
          ancientText,
          englishText,
          englishSource,
        });
      }

      return { verses: outVerses, words: outWords };
    }

    hydrateFolio()
      .then((res) => {
        if (!cancelled) {
          setVerses(res.verses);
          setWords(res.words);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load folio data');
          setVerses([]);
          setWords([]);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [codexId, folioKey, nextFolioKey, prevFolioKey, folioEntry, nextFolio, prevFolio]);

  return { verses, words, loading, error };
}
