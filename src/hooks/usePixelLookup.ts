import { useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { assetUrl } from '../utils/assetUrl';

export interface PixelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PixelWordSegment {
  line?: number;
  px: PixelBox;
  pct: PixelBox;
}

export interface PixelWordEntry {
  idx: number;
  orig: string;
  ancient: string;
  gloss: string;
  strongs?: string;
  line?: number;
  px: PixelBox;
  pct: PixelBox;
  translit?: string;
  englishPhraseMatch?: string;
  letterGuide?: string;
  label?: string;
  fullAncient?: string;
  part?: number;
  parts?: number;
  segments?: PixelWordSegment[];
  boxes?: PixelBox[];
  confidence?: number;
  alignerMethod?: string;
  status?: 'moe_consensus' | 'needs_review' | 'human_verified' | string;
  paleographyResolution?: string;
}

export interface PixelWitnessEntry {
  manuscriptId: string;
  manuscriptName: string;
  siglum: string;
  dateDisplay: string;
  language: string;
  folio: string;
  imagePath: string;
  imageWidth: number;
  imageHeight: number;
  precision: 'hand-verified-word' | 'word-exact' | string;
  column?: number;
  lineStart?: number;
  lineEnd?: number;
  verseBoxPx?: PixelBox;
  verseBoxPct?: PixelBox;
  words: PixelWordEntry[];
  imageCredit?: string;
}

export interface ChapterPixelMap {
  bookId: string;
  chapter: number;
  verses: Record<string, PixelWitnessEntry[]>;
  omittedInWitnesses?: Record<string, string[]>;
}

export interface PixelLookupQuery {
  strongs?: string | null;
  orig?: string | null;
  ancient?: string | null;
  englishWord?: string | null;
  gloss?: string | null;
}

export interface UseVersePixelsResult {
  witnesses: PixelWitnessEntry[];
  omittedInWitnesses: string[];
  loading: boolean;
  error: string | null;
}

const chapterPixelCache = new Map<string, ChapterPixelMap>();
const chapterPixelInFlight = new Map<string, Promise<ChapterPixelMap>>();

function getStaticChapterPixelUrl(bookId: string, chapter: number): string {
  return assetUrl(`/pixel-map/${encodeURIComponent(bookId)}/${chapter}.json`);
}

function isNativePlatformSafe(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function canUseLocalPixelApiFallback(): boolean {
  if (isNativePlatformSafe()) return false;
  if (typeof window === 'undefined') return false;
  const base = import.meta.env.BASE_URL || '/';
  if (base !== '/') return false;
  return /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
}

function isValidChapterPixelMap(data: unknown): data is ChapterPixelMap {
  if (!data || typeof data !== 'object') return false;
  const verses = (data as Record<string, unknown>).verses;
  return Boolean(verses) && typeof verses === 'object' && !Array.isArray(verses);
}

function hasPopulatedPixelData(data: ChapterPixelMap): boolean {
  const verses = data.verses;
  if (verses) {
    for (const list of Object.values(verses)) {
      if (Array.isArray(list) && list.length > 0) {
        return true;
      }
    }
  }
  if (data.omittedInWitnesses && Object.keys(data.omittedInWitnesses).length > 0) {
    return true;
  }
  return false;
}

async function fetchJsonStrict(url: string, timeoutMs?: number): Promise<ChapterPixelMap> {
  const controller = typeof AbortController !== 'undefined' && timeoutMs ? new AbortController() : null;
  const timer = controller && timeoutMs ? window.setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct && !ct.includes('json') && !ct.includes('text/plain') && !ct.includes('octet-stream')) {
      throw new Error(`Unexpected content-type: ${ct}`);
    }
    const text = await res.text();
    if (!text || !text.trim() || text.trimStart().startsWith('<')) {
      throw new Error('Invalid JSON payload');
    }
    const parsed = JSON.parse(text) as unknown;
    if (!isValidChapterPixelMap(parsed)) {
      throw new Error('Malformed chapter pixel map');
    }
    return parsed;
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

async function fetchChapterPixelMap(bookId: string, chapter: number): Promise<ChapterPixelMap> {
  const cacheKey = `${bookId}:${chapter}`;
  const cached = chapterPixelCache.get(cacheKey);
  if (cached) return cached;

  const existing = chapterPixelInFlight.get(cacheKey);
  if (existing) return existing;

  const encodedBook = encodeURIComponent(bookId);
  const staticUrl = getStaticChapterPixelUrl(bookId, chapter);
  const apiUrl = `/api/pixels/${encodedBook}/${chapter}`;

  const loader = (async () => {
    let data: ChapterPixelMap | null = null;
    let emptyFallback: ChapterPixelMap | null = null;

    // Static-first: loads directly from BASE_URL/pixel-map/<book>/<ch>.json
    // with zero backend dependency and zero /api/pixels 404 console errors on GitHub Pages.
    try {
      const staticData = await fetchJsonStrict(staticUrl);
      if (hasPopulatedPixelData(staticData)) {
        data = staticData;
      } else {
        emptyFallback = staticData;
      }
    } catch {
      data = null;
    }

    if (!data && canUseLocalPixelApiFallback()) {
      try {
        const apiData = await fetchJsonStrict(apiUrl, 1600);
        if (hasPopulatedPixelData(apiData) || !emptyFallback) {
          data = apiData;
        } else {
          data = emptyFallback;
        }
      } catch {
        data = emptyFallback;
      }
    }

    if (!data) {
      if (emptyFallback) {
        data = emptyFallback;
      } else {
        data = { bookId, chapter, verses: {} };
      }
    }

    chapterPixelCache.set(cacheKey, data);
    return data;
  })().finally(() => {
    chapterPixelInFlight.delete(cacheKey);
  });

  chapterPixelInFlight.set(cacheKey, loader);
  return loader;
}

export function useVersePixels(
  bookId: string | null,
  chapter: number,
  verse: number,
): UseVersePixelsResult {
  const cleanBookId = bookId ? bookId.trim().toLowerCase() : null;
  const cleanChapter =
    Number.isFinite(chapter) && chapter > 0 ? Math.floor(chapter) : 0;
  const cacheKey = cleanBookId && cleanChapter > 0 ? `${cleanBookId}:${cleanChapter}` : null;

  const [chapterData, setChapterData] = useState<ChapterPixelMap | null>(() =>
    cacheKey ? (chapterPixelCache.get(cacheKey) ?? null) : null,
  );
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(cacheKey && !chapterPixelCache.has(cacheKey)),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!cleanBookId || cleanChapter <= 0 || !cacheKey) {
      setChapterData(null);
      setLoading(false);
      setError(null);
      return;
    }

    const cached = chapterPixelCache.get(cacheKey);
    if (cached) {
      setChapterData(cached);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setChapterData(null);
    setLoading(true);
    setError(null);

    fetchChapterPixelMap(cleanBookId, cleanChapter)
      .then((data) => {
        if (!cancelled) {
          setChapterData(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load scroll pixel map');
          setChapterData(null);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cleanBookId, cleanChapter, cacheKey]);

  const verseKey = String(Math.max(1, Math.floor(verse || 1)));

  const witnesses = useMemo(() => {
    if (!chapterData?.verses) return [];
    const list = chapterData.verses[verseKey];
    return Array.isArray(list) ? list : [];
  }, [chapterData, verseKey]);

  const omittedInWitnesses = useMemo(() => {
    const omitted = chapterData?.omittedInWitnesses;
    if (!omitted) return [];
    const ids: string[] = [];
    for (const [mid, verseList] of Object.entries(omitted)) {
      if (Array.isArray(verseList) && verseList.includes(verseKey)) {
        ids.push(mid);
      }
    }
    return ids;
  }, [chapterData, verseKey]);

  return { witnesses, omittedInWitnesses, loading, error };
}

// ---------------------------------------------------------------------------
// Multilingual Word Matching (Strong's -> Greek/Hebrew -> English/Gloss)
// ---------------------------------------------------------------------------

const GREEK_LATIN_MAP: Record<string, string> = {
  α: 'a',
  β: 'b',
  γ: 'g',
  δ: 'd',
  ε: 'e',
  ζ: 'z',
  η: 'e',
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
  ω: 'o',
};

const HEBREW_LATIN_MAP: Record<string, string> = {
  א: '',
  ב: 'b',
  ג: 'g',
  ד: 'd',
  ה: 'h',
  ו: 'w',
  ז: 'z',
  ח: 'h',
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
  ע: '',
  פ: 'p',
  ף: 'p',
  צ: 'ts',
  ץ: 'ts',
  ק: 'q',
  ר: 'r',
  ש: 'sh',
  ת: 't',
};

const ENGLISH_SYNONYM_ALIASES: Record<string, string[]> = {
  lord: ['yahweh', 'yhwh', 'adonai', 'jehovah', 'kyrios'],
  god: ['elohim', 'el', 'eloah', 'theos'],
  galilee: ['galileans', 'galilean', 'galilaioi', 'galeilaioi'],
  word: ['logos'],
  heaven: ['sky', 'ouranos'],
  sky: ['heaven', 'ouranos'],
};

function stripDiacritics(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0591-\u05c7]/g, '')
    .replace(/[\u02bc\u02bd\u1fbd\u1fbf\u2019']/g, '')
    .toLowerCase()
    .trim();
}

function normalizeGreek(str: string): string {
  return stripDiacritics(str)
    .replace(/[ςϲ]/g, 'σ')
    .replace(/[^a-z\u0370-\u03ff\u1f00-\u1fff0-9]/g, '');
}

function normalizeHebrew(str: string): string {
  return stripDiacritics(str).replace(/[^\u05d0-\u05ea]/g, '');
}

function greekToLatin(str: string): string {
  const norm = normalizeGreek(str);
  let out = '';
  for (const ch of norm) {
    out += GREEK_LATIN_MAP[ch] ?? ch;
  }
  return out;
}

function hebrewToLatin(str: string): string {
  const norm = normalizeHebrew(str);
  let out = '';
  for (const ch of norm) {
    out += HEBREW_LATIN_MAP[ch] ?? ch;
  }
  return out;
}

function stemEnglish(word: string): string {
  let w = stripDiacritics(word).replace(/[^a-z0-9]/g, '');
  if (w.length <= 3) return w;
  for (const suffix of [
    'ians',
    'eans',
    'ing',
    'ies',
    'ied',
    'ers',
    'est',
    'ans',
    'ian',
    'ean',
    'ees',
    'ed',
    'es',
    'ly',
    'er',
    'ee',
    's',
    'e',
  ]) {
    if (w.length > suffix.length + 2 && w.endsWith(suffix)) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  return w;
}

function commonPrefixLen(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  let i = 0;
  while (i < len && a[i] === b[i]) i += 1;
  return i;
}

function normalizeStrongs(code?: string | null): string {
  const m = String(code || '')
    .trim()
    .toUpperCase()
    .match(/^([GH])0*(\d+)$/);
  if (!m) return '';
  return `${m[1]}${Number(m[2])}`;
}

function scoreSingleQueryTerm(wordObj: PixelWordEntry, rawQuery: string): number {
  const qRaw = String(rawQuery || '').trim();
  if (!qRaw) return 0;

  const qStrongs = normalizeStrongs(qRaw);
  const wStrongs = normalizeStrongs(wordObj.strongs);
  if (qStrongs && wStrongs && qStrongs === wStrongs) {
    return 100;
  }

  const qNorm = stripDiacritics(qRaw);
  const qGreek = normalizeGreek(qRaw);
  const qHeb = normalizeHebrew(qRaw);
  const qAscii = qNorm.replace(/[^a-z0-9\s]/g, '').trim();
  const qTokens = qAscii.split(/\s+/).filter(Boolean);
  const qStems = qTokens.map(stemEnglish);

  const orig = String(wordObj.orig || '');
  const ancient = String(wordObj.fullAncient || wordObj.ancient || '');
  const gloss = String(wordObj.gloss || '');
  const translit = String(wordObj.translit || '');
  const phraseMatch = String(wordObj.englishPhraseMatch || '');

  const origGreek = normalizeGreek(orig);
  const ancGreek = normalizeGreek(ancient);
  const origHeb = normalizeHebrew(orig);
  const ancHeb = normalizeHebrew(ancient);

  if (qGreek.length >= 2 && (qGreek === ancGreek || qGreek === origGreek)) {
    return 98;
  }
  if (qHeb.length >= 2 && (qHeb === ancHeb || qHeb === origHeb)) {
    return 98;
  }

  if (qGreek.length >= 2 && (ancGreek.includes(qGreek) || origGreek.includes(qGreek))) {
    return 86;
  }
  if (qHeb.length >= 2 && (ancHeb.includes(qHeb) || origHeb.includes(qHeb))) {
    return 86;
  }

  const glossClean = stripDiacritics(gloss).replace(/[^a-z0-9\s]/g, ' ').trim();
  const phraseClean = stripDiacritics(phraseMatch).replace(/[^a-z0-9\s]/g, ' ').trim();
  const translitClean = stripDiacritics(translit).replace(/[^a-z0-9\s]/g, ' ').trim();

  if (qAscii && glossClean === qAscii) return 96;
  if (qAscii && (phraseClean === qAscii || translitClean === qAscii)) return 94;

  const glossOnlyTokens = glossClean.split(/\s+/).filter(Boolean);
  const glossTokens = `${glossClean} ${phraseClean}`.split(/\s+/).filter(Boolean);
  const translitTokens = translitClean.split(/\s+/).filter(Boolean);

  let bestScore = 0;
  const consider = (s: number) => {
    if (s > bestScore) bestScore = s;
  };

  if (qAscii.length >= 2) {
    if (glossClean.includes(qAscii)) {
      consider(glossOnlyTokens.includes(qAscii) ? 93 : 83);
    }
    if (phraseClean.includes(qAscii)) {
      consider(glossTokens.includes(qAscii) ? 90 : 81);
    }
    if (translitClean && translitClean.includes(qAscii)) {
      consider(translitTokens.includes(qAscii) ? 90 : 80);
    }
  }

  for (const qt of qTokens) {
    if (qt.length < 3) continue;
    const qs = stemEnglish(qt);
    for (const gt of glossTokens) {
      if (gt.length < 2) continue;
      const gs = stemEnglish(gt);
      if (qs && gs && qs === gs) {
        consider(88);
      } else {
        const pfx = commonPrefixLen(qt, gt);
        const minL = Math.min(qt.length, gt.length);
        if (pfx >= 5 || (minL >= 4 && pfx / Math.max(qt.length, gt.length) >= 0.6)) {
          consider(76 + Math.min(10, pfx));
        }
      }
    }
    for (const tt of translitTokens) {
      const pfx = commonPrefixLen(qt, tt);
      if (pfx >= 5 || (tt.length >= 4 && pfx / Math.max(qt.length, tt.length) >= 0.6)) {
        consider(78 + Math.min(10, pfx));
      }
    }

    const aliases = ENGLISH_SYNONYM_ALIASES[qt];
    if (aliases) {
      for (const alias of aliases) {
        if (glossTokens.includes(alias) || translitTokens.includes(alias)) {
          consider(87);
        }
      }
    }
  }

  if (qAscii.length >= 3) {
    const grLat = greekToLatin(ancient || orig);
    const hbLat = hebrewToLatin(ancient || orig);
    for (const lat of [grLat, hbLat]) {
      if (!lat || lat.length < 3) continue;
      if (lat === qAscii) {
        consider(91);
      } else if (lat.includes(qAscii) && qAscii.length >= 4) {
        consider(82);
      } else {
        for (const qs of qStems) {
          if (qs.length < 4) continue;
          const pfx = commonPrefixLen(qs, lat);
          if (pfx >= 5 || pfx / Math.max(qs.length, lat.length) >= 0.6) {
            consider(75 + Math.min(10, pfx));
          }
        }
      }
    }
  }

  if (qAscii === '666') {
    if (['χξσ', 'χξϛ', 'χξ'].some((tok) => ancGreek.includes(tok) || origGreek.includes(tok))) {
      consider(92);
    } else if (glossClean.includes('six hundred')) {
      consider(84);
    }
  } else if (qAscii === '616') {
    if (['χισ'].some((tok) => ancGreek.includes(tok) || origGreek.includes(tok))) {
      consider(92);
    }
  }

  return bestScore;
}

/**
 * Finds all matching array indices in `witness.words` for a given word query,
 * prioritizing Strong's code -> normalized Greek/Hebrew -> English gloss/stem.
 * Automatically captures all hyphenated multi-line split segments (e.g. ΓΑΛΙ- + -ΛΑΙΟΙ).
 */
export function findBestMatchingWordIndices(
  witness: PixelWitnessEntry | null | undefined,
  query: PixelLookupQuery | null | undefined,
): number[] {
  if (!witness || !Array.isArray(witness.words) || witness.words.length === 0 || !query) {
    return [];
  }

  const candidateTerms = [
    query.strongs,
    query.orig,
    query.ancient,
    query.englishWord,
    query.gloss,
  ]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);

  if (candidateTerms.length === 0) return [];

  let bestScore = 0;
  const scores = witness.words.map((wd) => {
    let top = 0;
    for (const term of candidateTerms) {
      const s = scoreSingleQueryTerm(wd, term);
      if (s > top) top = s;
    }
    if (top > bestScore) bestScore = top;
    return top;
  });

  if (bestScore <= 0) return [];

  const matchedSet = new Set<number>();
  scores.forEach((s, idx) => {
    if (s === bestScore) {
      matchedSet.add(idx);
    }
  });

  // Include sibling hyphenated / line-wrapped segments of any matched word
  for (const idx of Array.from(matchedSet)) {
    const wd = witness.words[idx];
    const wdStrongs = normalizeStrongs(wd.strongs);
    const wdFull = normalizeGreek(wd.fullAncient || '') || normalizeHebrew(wd.fullAncient || '');
    const wdOrig = normalizeGreek(wd.orig || '') || normalizeHebrew(wd.orig || '');

    for (const offset of [-1, 1]) {
      const neighbor = witness.words[idx + offset];
      if (!neighbor) continue;
      const nbStrongs = normalizeStrongs(neighbor.strongs);
      const nbFull =
        normalizeGreek(neighbor.fullAncient || '') || normalizeHebrew(neighbor.fullAncient || '');
      const nbOrig = normalizeGreek(neighbor.orig || '') || normalizeHebrew(neighbor.orig || '');

      const sameSplitPart =
        (wd.part !== undefined && neighbor.part !== undefined && wdFull && wdFull === nbFull) ||
        (wdStrongs && nbStrongs && wdStrongs === nbStrongs && wdOrig && wdOrig === nbOrig);

      if (sameSplitPart) {
        matchedSet.add(idx + offset);
      }
    }
  }

  return Array.from(matchedSet).sort((a, b) => a - b);
}

/**
 * Given a clicked word index inside `witness.words`, returns the clicked index
 * plus any adjacent line-wrapped split segments belonging to the same word.
 */
export function resolveSplitWordIndices(
  witness: PixelWitnessEntry | null | undefined,
  clickedIndex: number,
): number[] {
  if (!witness || !witness.words[clickedIndex]) return [];
  const wd = witness.words[clickedIndex];
  const indices = new Set<number>([clickedIndex]);

  const wdStrongs = normalizeStrongs(wd.strongs);
  const wdFull = normalizeGreek(wd.fullAncient || '') || normalizeHebrew(wd.fullAncient || '');
  const wdOrig = normalizeGreek(wd.orig || '') || normalizeHebrew(wd.orig || '');

  for (const step of [-1, 1]) {
    let cursor = clickedIndex + step;
    while (witness.words[cursor]) {
      const nb = witness.words[cursor];
      const nbStrongs = normalizeStrongs(nb.strongs);
      const nbFull =
        normalizeGreek(nb.fullAncient || '') || normalizeHebrew(nb.fullAncient || '');
      const nbOrig = normalizeGreek(nb.orig || '') || normalizeHebrew(nb.orig || '');
      const lineGap =
        wd.line !== undefined && nb.line !== undefined ? Math.abs(nb.line - wd.line) : 1;

      const isSameSplitWord =
        lineGap <= 2 &&
        ((wd.part !== undefined && nb.part !== undefined && wdFull && wdFull === nbFull) ||
          (wdStrongs && nbStrongs && wdStrongs === nbStrongs && wdOrig && wdOrig === nbOrig));

      if (!isSameSplitWord) break;
      indices.add(cursor);
      cursor += step;
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}
