import type { Manuscript, ManuscriptTradition } from '../types/bible';
import type { ExactFolioHighlight } from '../data/scrollHighlights';
import type { IntermediarySourceBook } from '../data/intermediarySources';
import { MANUSCRIPTS_BY_ID } from '../data/sharedData';
import type { PixelWitnessEntry } from '../hooks/usePixelLookup';

/**
 * Canonical mid-year estimates (negative = BCE, positive = CE)
 * covering all manuscripts in bibleDataset.json, pixel-map witnesses,
 * and intermediary bookshelf sources.
 */
const CANONICAL_MID_YEARS: Record<string, number> = {
  // Pre-DSS Hebrew
  'ketef-hinnom': -600,
  'nash-papyrus': -150,

  // Dead Sea Scrolls (Qumran & Judean Desert)
  '4qexod-lev-f': -250,
  '4qsam-b': -250,
  'dead-sea-scrolls': -125,
  '4qqoh-a': -175,
  '4qjer-b': -175,
  '4qjer-d': -175,
  '4qps-a': -150,
  '4qxii-a': -150,
  '4qxii-b': -150,
  '1qisa-a': -125,
  '6qpapkgs': -112,
  '4qgen-exod-a': -100,
  '4qpaleoexod-m': -100,
  '4qjosh-a': -100,
  '4qjob-a': -100,
  '4qdan-c': -100,
  '4qxii-c': -75,
  '1qisa-b': -50,
  '4qgen-g': -50,
  '4qdeut-q': -50,
  '4qjudg-a': -50,
  '4qruth-a': -50,
  '4qsam-a': -50,
  '4qezra': -50,
  '4qezek-a': -50,
  '4qdan-a': -50,
  '4qkgs': -38,
  '1qphab': -25,
  '11qpaleolev': -25,
  '4qnum-b': -25,
  '4qchr': -25,
  '4qprov-a': -25,
  '4qcant-b': -25,
  '4qlam': -15,
  '4qxii-g': -15,
  '11qps-a': 25,
  '11qtgjob': 35,
  '4qgen-b': 50,
  '4qdeut-j': 50,
  'mur-xii': 125,

  // Septuagint (LXX) early witnesses & corpus
  'septuagint-lxx': -200,
  'p-rylands-458': -150,
  '4qlxxlev-b': -100,
  'p-fouad-266': -50,
  'chester-beatty-6': 150,
  'chester-beatty-9-10': 200,
  'chester-beatty-7': 225,
  'chester-beatty-4-5': 300,

  // Early NT Papyri (< 310 CE)
  'early-papyri': 175,
  'nt-papyri': 175,
  p52: 125,
  p98: 175,
  p137: 190,
  p46: 200,
  p66: 200,
  p75: 200,
  'p64-p67': 200,
  p32: 200,
  p23: 225,
  p87: 238,
  p45: 250,
  p1: 250,
  p13: 250,
  p30: 250,
  p133: 250,
  p9: 250,
  p47: 275,
  p115: 275,
  p72: 300,

  // Great Uncials, Ancient Versions, Masoretic Codices
  'codex-vaticanus': 325,
  'codex-sinaiticus': 350,
  'codex-bezae': 400,
  'codex-washingtonianus': 400,
  'codex-alexandrinus': 425,
  'codex-ephraemi': 450,
  'peshitta-5b1': 464,
  'codex-claromontanus': 550,
  'codex-ambrosianus-syriac': 600,
  'codex-amiatinus': 703,
  'minuscule-33': 850,
  'cairo-codex-prophets': 895,
  'aleppo-codex': 930,
  'damascus-pentateuch': 1000,
  'leningrad-codex': 1008,
  'abisha-scroll': 1150,
  'minuscule-2815': 1150,

  // Intermediary scholarly editions, lexicons & English translations
  'english-lineage': 1526,
  'hebrew-lexicon': 1906,
  'greek-lexicon': 1921,
  bhs: 1967,
  na28: 2012,
};

function parseDateDisplayYear(dateDisplay?: string): number | null {
  if (!dateDisplay) return null;
  const cleaned = dateDisplay.replace(/\(tradition[^)]*\)/gi, '').trim();
  if (!cleaned) return null;

  // Century-spanning or century notation, e.g. "c. 1st c. BCE – 1st c. CE", "c. 3rd c. CE", "3rd–1st c. BCE"
  const centuryMatches = Array.from(
    cleaned.matchAll(/(\d+)(?:st|nd|rd|th)\s*(?:c\.|century)?/gi),
  );
  if (/\bc\.?\s*(?:BCE|CE)/i.test(cleaned) || /(?:st|nd|rd|th)\s*(?:c\.|century)/i.test(cleaned)) {
    const hasBce = /\bBCE\b/i.test(cleaned);
    const hasCe = /\bCE\b/i.test(cleaned);
    if (centuryMatches.length >= 2) {
      const c1 = Number(centuryMatches[0][1]);
      const c2 = Number(centuryMatches[1][1]);
      if (Number.isFinite(c1) && Number.isFinite(c2)) {
        const mid1 = hasBce ? -(c1 * 100 - 50) : (c1 - 1) * 100 + 50;
        const mid2 = hasCe && hasBce ? (c2 - 1) * 100 + 50 : hasBce ? -(c2 * 100 - 50) : (c2 - 1) * 100 + 50;
        return Math.round((mid1 + mid2) / 2);
      }
    } else if (centuryMatches.length === 1) {
      const c = Number(centuryMatches[0][1]);
      if (Number.isFinite(c)) {
        return hasBce ? -(c * 100 - 50) : (c - 1) * 100 + 50;
      }
    }
  }

  // Range spanning BCE to CE, e.g. "250 BCE – 68 CE"
  const bceToCe = cleaned.match(/(\d+)\s*BCE\s*[-–—]\s*(\d+)\s*CE/i);
  if (bceToCe) {
    const start = -Number(bceToCe[1]);
    const end = Number(bceToCe[2]);
    return Math.round((start + end) / 2);
  }

  // Numeric range with trailing BCE or CE, e.g. "50–25 BCE", "325–350 CE", "1–50 CE"
  const rangeMatch = cleaned.match(/(\d+)\s*[-–—]\s*(\d+)\s*(BCE|CE)?/i);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    const era = (rangeMatch[3] || '').toUpperCase();
    const isBce = era === 'BCE' || (!era && /\bBCE\b/i.test(cleaned));
    const mid = Math.round((a + b) / 2);
    return isBce ? -mid : mid;
  }

  // Single year, e.g. "c. 125 BCE", "1008 CE", "c. 600 BCE"
  const singleMatch = cleaned.match(/(\d{1,4})/);
  if (singleMatch) {
    const yr = Number(singleMatch[1]);
    if (/\bBCE\b/i.test(cleaned)) return -yr;
    return yr;
  }

  return null;
}

export function getManuscriptMidYear(manuscriptId: string, dateDisplay?: string): number {
  const id = (manuscriptId || '').trim().toLowerCase();
  if (id && id in CANONICAL_MID_YEARS) {
    return CANONICAL_MID_YEARS[id];
  }
  const datasetMs = id ? MANUSCRIPTS_BY_ID.get(id) : undefined;
  if (datasetMs && Number.isFinite(datasetMs.dateMidYear)) {
    return datasetMs.dateMidYear;
  }
  const parsed = parseDateDisplayYear(dateDisplay);
  if (parsed !== null) return parsed;
  return 9999;
}

export function isDeadSeaScrollSource(
  manuscriptId: string,
  tradition?: ManuscriptTradition | string,
): boolean {
  if (tradition === 'dead_sea_scrolls') return true;
  const id = (manuscriptId || '').trim().toLowerCase();
  if (!id) return false;
  if (id === 'dead-sea-scrolls') return true;
  const datasetMs = MANUSCRIPTS_BY_ID.get(id);
  if (datasetMs) {
    return datasetMs.tradition === 'dead_sea_scrolls';
  }
  return /^(1q|4q|6q|11q|mur-)/i.test(id) && !id.includes('lxx');
}

export function isPreDssHebrewSource(
  manuscriptId: string,
  tradition?: ManuscriptTradition | string,
): boolean {
  if (tradition === 'pre_dss_hebrew') return true;
  const id = (manuscriptId || '').trim().toLowerCase();
  if (!id) return false;
  if (id === 'ketef-hinnom' || id === 'nash-papyrus') return true;
  return MANUSCRIPTS_BY_ID.get(id)?.tradition === 'pre_dss_hebrew';
}

export function isEarlyPapyrusSource(
  manuscriptId: string,
  tradition?: ManuscriptTradition | string,
  year?: number,
): boolean {
  if (tradition === 'nt_papyri') return true;
  const id = (manuscriptId || '').trim().toLowerCase();
  if (!id) return false;
  if (id === 'early-papyri' || id === 'nt-papyri') return true;
  const datasetMs = MANUSCRIPTS_BY_ID.get(id);
  if (datasetMs?.tradition === 'nt_papyri') return true;
  if (/^p\d+(-p\d+)?$/i.test(id)) return true;
  const resolvedYear = year ?? getManuscriptMidYear(id);
  return resolvedYear < 310 && (id.startsWith('p-') || tradition === 'septuagint');
}

export function isUltraAncientSource(
  year: number,
  tradition?: ManuscriptTradition | string,
): boolean {
  if (
    tradition === 'dead_sea_scrolls' ||
    tradition === 'pre_dss_hebrew' ||
    tradition === 'nt_papyri'
  ) {
    return true;
  }
  return Number.isFinite(year) && year < 310;
}

export function isGreekWitnessLanguage(
  witness: Pick<PixelWitnessEntry, 'language' | 'manuscriptId'>,
): boolean {
  const lang = (witness.language || '').toLowerCase();
  const id = (witness.manuscriptId || '').toLowerCase();
  const ms = MANUSCRIPTS_BY_ID.get(id);
  return ms?.tradition === 'septuagint' || lang.includes('greek') || id === 'p-fouad-266';
}

function getWitnessPrecisionRank(precision?: string): number {
  if (precision === 'word-exact') return 3;
  if (precision === 'cv-ocr-word') return 2;
  if (precision === 'hand-verified-word') return 1;
  return 0;
}

function deduplicateWitnessesByManuscriptId(
  witnesses: PixelWitnessEntry[],
): PixelWitnessEntry[] {
  const byId = new Map<string, PixelWitnessEntry>();
  const orderedKeys: string[] = [];

  for (const w of witnesses) {
    const key = (w.manuscriptId || w.manuscriptName || '').trim().toLowerCase();
    const existing = byId.get(key);
    if (!existing) {
      byId.set(key, w);
      orderedKeys.push(key);
      continue;
    }

    const existingWords = existing.words?.length ?? 0;
    const candidateWords = w.words?.length ?? 0;
    const existingRank = getWitnessPrecisionRank(existing.precision);
    const candidateRank = getWitnessPrecisionRank(w.precision);

    // Prefer fuller word-level entry (e.g. word-exact 17 words over curated 2-word subset)
    if (
      candidateWords > existingWords ||
      (candidateWords === existingWords && candidateRank > existingRank)
    ) {
      byId.set(key, w);
    }
  }

  return orderedKeys.map((k) => byId.get(k)!);
}

function getWitnessAntiquityTier(manuscriptId: string, dateDisplay?: string): number {
  const ms = MANUSCRIPTS_BY_ID.get((manuscriptId || '').toLowerCase());
  const tradition = ms?.tradition;
  const year = getManuscriptMidYear(manuscriptId, dateDisplay);
  if (isPreDssHebrewSource(manuscriptId, tradition) || isDeadSeaScrollSource(manuscriptId, tradition)) {
    return 0;
  }
  if (isEarlyPapyrusSource(manuscriptId, tradition, year) || isUltraAncientSource(year, tradition)) {
    return 1;
  }
  return 2;
}

function compareWitnessesOldestFirst(a: PixelWitnessEntry, b: PixelWitnessEntry): number {
  const yearA = getManuscriptMidYear(a.manuscriptId, a.dateDisplay);
  const yearB = getManuscriptMidYear(b.manuscriptId, b.dateDisplay);
  if (yearA !== yearB) return yearA - yearB;

  const tierA = getWitnessAntiquityTier(a.manuscriptId, a.dateDisplay);
  const tierB = getWitnessAntiquityTier(b.manuscriptId, b.dateDisplay);
  if (tierA !== tierB) return tierA - tierB;

  const wordsDiff = (b.words?.length ?? 0) - (a.words?.length ?? 0);
  if (wordsDiff !== 0) return wordsDiff;

  return a.manuscriptId.localeCompare(b.manuscriptId);
}

/**
 * Partitions OT Hebrew vs. secondary Greek LXX witnesses, deduplicates identical
 * manuscriptId entries (preferring fuller word-level coverage), and sorts strictly
 * oldest extant source FIRST (Dead Sea Scrolls & pre-310 CE papyri always first).
 */
export function sortPixelWitnessesOldestFirst(
  witnesses: PixelWitnessEntry[],
  isOT: boolean,
): { primary: PixelWitnessEntry[]; secondary: PixelWitnessEntry[] } {
  if (!witnesses || witnesses.length === 0) {
    return { primary: [], secondary: [] };
  }

  const primaryRaw: PixelWitnessEntry[] = [];
  const secondaryRaw: PixelWitnessEntry[] = [];

  for (const w of witnesses) {
    if (isOT && isGreekWitnessLanguage(w)) {
      secondaryRaw.push(w);
    } else {
      primaryRaw.push(w);
    }
  }

  const primary = deduplicateWitnessesByManuscriptId(primaryRaw).sort(
    compareWitnessesOldestFirst,
  );
  const secondary = deduplicateWitnessesByManuscriptId(secondaryRaw).sort(
    compareWitnessesOldestFirst,
  );

  return { primary, secondary };
}

export function sortExactHighlightsOldestFirst(
  highlights: ExactFolioHighlight[],
  isOT: boolean,
  manuscriptsById: Map<string, Manuscript>,
): { primary: ExactFolioHighlight[]; secondary: ExactFolioHighlight[] } {
  const primary: ExactFolioHighlight[] = [];
  const secondary: ExactFolioHighlight[] = [];

  for (const h of highlights) {
    const ms = manuscriptsById.get(h.manuscriptId);
    const isGreek =
      Boolean(ms && (ms.tradition === 'septuagint' || (ms.language || '').toLowerCase().includes('greek'))) ||
      h.manuscriptId === 'p-fouad-266';
    if (isOT && isGreek) {
      secondary.push(h);
    } else {
      primary.push(h);
    }
  }

  const byYear = (a: ExactFolioHighlight, b: ExactFolioHighlight) => {
    const msA = manuscriptsById.get(a.manuscriptId);
    const msB = manuscriptsById.get(b.manuscriptId);
    const yA = getManuscriptMidYear(a.manuscriptId, msA?.dateDisplay);
    const yB = getManuscriptMidYear(b.manuscriptId, msB?.dateDisplay);
    if (yA !== yB) return yA - yB;
    return a.manuscriptId.localeCompare(b.manuscriptId);
  };

  primary.sort(byYear);
  secondary.sort(byYear);
  return { primary, secondary };
}

// ---------------------------------------------------------------------------
// Accurate Verse-Range Coverage Parser for Dead Sea Scrolls & Early Papyri
// ---------------------------------------------------------------------------

interface RefPoint {
  chapter: number;
  verse: number;
}

function isWithinSpan(
  chapter: number,
  verse: number,
  start: RefPoint,
  end: RefPoint,
): boolean {
  const afterStart =
    chapter > start.chapter || (chapter === start.chapter && verse >= start.verse);
  const beforeEnd =
    chapter < end.chapter || (chapter === end.chapter && verse <= end.verse);
  return afterStart && beforeEnd;
}

function evaluateRangeExpression(
  expr: string,
  chapter: number,
  verse: number,
): boolean {
  // Strip optional leading book name prefix when followed by digits (e.g. "Isa 7:20-66:24", "Ps 93-150")
  const cleaned = expr
    .replace(/^(?:[1-3]\s*)?[A-Za-z]+\.?\s+(?=\d)/, '')
    .trim();
  if (!cleaned) return false;

  // If no digits at all (e.g. "fragments across Job"), rely on cov.chapters check
  if (!/\d/.test(cleaned)) return true;

  const segments = cleaned
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  let activeChapter: number | null = null;

  for (const seg of segments) {
    // Chapter-only range without verses, e.g. "93-150" (in "Ps 93-150")
    const chOnlyRange = seg.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
    if (chOnlyRange && activeChapter === null) {
      const chStart = Number(chOnlyRange[1]);
      const chEnd = Number(chOnlyRange[2]);
      if (chapter >= chStart && chapter <= chEnd) {
        return true;
      }
      continue;
    }

    const dashParts = seg.split(/\s*[-–—]\s*/);
    const leftRaw = dashParts[0]?.trim() || '';
    const rightRaw = dashParts[1]?.trim();

    let start: RefPoint | null = null;
    const leftChV = leftRaw.match(/^(\d+):(\d+)$/);
    const leftSingle = leftRaw.match(/^(\d+)$/);

    if (leftChV) {
      const ch = Number(leftChV[1]);
      const v = Number(leftChV[2]);
      activeChapter = ch;
      start = { chapter: ch, verse: v };
    } else if (leftSingle && activeChapter !== null) {
      start = { chapter: activeChapter, verse: Number(leftSingle[1]) };
    } else if (leftSingle) {
      // Single chapter token without colon
      if (chapter === Number(leftSingle[1])) return true;
      continue;
    }

    if (!start) continue;

    let end: RefPoint = start;
    if (rightRaw !== undefined) {
      const rightChEnd = rightRaw.match(/^(\d+):end$/i);
      const rightChV = rightRaw.match(/^(\d+):(\d+)$/);
      const rightSingle = rightRaw.match(/^(\d+)$/);

      if (rightChEnd) {
        const ch = Number(rightChEnd[1]);
        activeChapter = ch;
        end = { chapter: ch, verse: Number.POSITIVE_INFINITY };
      } else if (rightChV) {
        const ch = Number(rightChV[1]);
        const v = Number(rightChV[2]);
        activeChapter = ch;
        end = { chapter: ch, verse: v };
      } else if (/^end$/i.test(rightRaw)) {
        end = { chapter: start.chapter, verse: Number.POSITIVE_INFINITY };
      } else if (rightSingle) {
        end = { chapter: start.chapter, verse: Number(rightSingle[1]) };
      }
    }

    if (isWithinSpan(chapter, verse, start, end)) {
      return true;
    }
  }

  return false;
}

function isExcludedByAnyRange(
  verseRanges: string[],
  chapter: number,
  verse: number,
): boolean {
  for (const raw of verseRanges) {
    const exclusionMatches = Array.from(
      (raw || '').matchAll(/\((?:missing|omits?)\s+([^)]+)\)/gi),
    );
    for (const m of exclusionMatches) {
      if (evaluateRangeExpression(m[1], chapter, verse)) {
        return true;
      }
    }
  }
  return false;
}

function doesVerseRangeMatch(
  rangeStr: string,
  chapter: number,
  verse: number,
): boolean {
  const raw = (rangeStr || '').trim();
  if (!raw) return true;

  // Remove all parenthetical notes for positive range parsing
  const withoutParens = raw.replace(/\([^)]*\)/g, '').trim();
  if (!withoutParens) return true;

  return evaluateRangeExpression(withoutParens, chapter, verse);
}

/**
 * Inspects manuscripts[].coverage (`chapters` and `verseRanges`) to accurately return
 * all Dead Sea Scrolls and early pre-350 CE manuscripts attesting `(bookId, chapter, verse)`,
 * sorted strictly oldest-first.
 */
export function getEarliestAttestingManuscriptsForVerse(
  bookId: string,
  chapter: number,
  verse: number,
  manuscripts: Manuscript[],
): Manuscript[] {
  const cleanBookId = (bookId || '').trim().toLowerCase();
  if (!cleanBookId || chapter <= 0 || verse <= 0 || !manuscripts?.length) {
    return [];
  }

  const matches: Manuscript[] = [];

  for (const ms of manuscripts) {
    const midYear = getManuscriptMidYear(ms.id, ms.dateDisplay);
    const isEligible =
      isDeadSeaScrollSource(ms.id, ms.tradition) ||
      isPreDssHebrewSource(ms.id, ms.tradition) ||
      ms.tradition === 'nt_papyri' ||
      midYear < 350;

    if (!isEligible) continue;

    const cov = ms.coverage.find((c) => c.bookId.toLowerCase() === cleanBookId);
    if (!cov) continue;

    if (!cov.chapters.includes(chapter)) continue;

    if (!cov.verseRanges || cov.verseRanges.length === 0) {
      matches.push(ms);
      continue;
    }

    if (isExcludedByAnyRange(cov.verseRanges, chapter, verse)) {
      continue;
    }

    const rangeHit = cov.verseRanges.some((vr) =>
      doesVerseRangeMatch(vr, chapter, verse),
    );
    if (rangeHit) {
      matches.push(ms);
    }
  }

  return matches.sort((a, b) => {
    const yA = getManuscriptMidYear(a.id, a.dateDisplay);
    const yB = getManuscriptMidYear(b.id, b.dateDisplay);
    if (yA !== yB) return yA - yB;

    const tierA = getWitnessAntiquityTier(a.id, a.dateDisplay);
    const tierB = getWitnessAntiquityTier(b.id, b.dateDisplay);
    if (tierA !== tierB) return tierA - tierB;

    return a.id.localeCompare(b.id);
  });
}

// ---------------------------------------------------------------------------
// Bookshelf Sorting & UI Antiquity Metadata Helpers
// ---------------------------------------------------------------------------

const BOOKSHELF_CANONICAL_YEARS: Record<string, number> = {
  'dead-sea-scrolls': -250,
  'septuagint-lxx': -150,
  'early-papyri': 125,
  'nt-papyri': 125,
  'codex-vaticanus': 325,
  'codex-sinaiticus': 350,
  'codex-alexandrinus': 425,
  'aleppo-codex': 930,
  'leningrad-codex': 1008,
  'english-lineage': 1526,
  'hebrew-lexicon': 1906,
  'greek-lexicon': 1921,
  bhs: 1967,
  na28: 2012,
};

export function getBookshelfSourceMidYear(source: IntermediarySourceBook): number {
  const id = source.id.toLowerCase();
  if (id in BOOKSHELF_CANONICAL_YEARS) {
    return BOOKSHELF_CANONICAL_YEARS[id];
  }
  return getManuscriptMidYear(source.id, source.dateDisplay);
}

export function isBookshelfSourceUltraAncient(source: IntermediarySourceBook): boolean {
  const id = source.id.toLowerCase();
  if (id === 'dead-sea-scrolls' || id === 'early-papyri' || id === 'nt-papyri') {
    return true;
  }
  return getBookshelfSourceMidYear(source) < 310 && (source.category === 'corpus' || source.category === 'codex');
}

export function sortBookshelfSourcesOldestFirst(
  sources: IntermediarySourceBook[],
): IntermediarySourceBook[] {
  return [...sources].sort((a, b) => {
    const aDssOrPapyrus =
      a.id === 'dead-sea-scrolls' || a.id === 'early-papyri' || a.id === 'nt-papyri';
    const bDssOrPapyrus =
      b.id === 'dead-sea-scrolls' || b.id === 'early-papyri' || b.id === 'nt-papyri';
    if (aDssOrPapyrus !== bDssOrPapyrus) {
      return aDssOrPapyrus ? -1 : 1;
    }

    const yearA = getBookshelfSourceMidYear(a);
    const yearB = getBookshelfSourceMidYear(b);
    if (yearA !== yearB) return yearA - yearB;

    return a.id.localeCompare(b.id);
  });
}

export function computeYearGap(olderYear: number, newerYear: number): number {
  if (!Number.isFinite(olderYear) || !Number.isFinite(newerYear) || olderYear >= newerYear) {
    return 0;
  }
  // No Year 0 between 1 BCE and 1 CE
  const spansZero = olderYear < 0 && newerYear > 0;
  return Math.max(0, newerYear - olderYear - (spansZero ? 1 : 0));
}

export function formatApproxYears(years: number): string {
  const rounded = years >= 100 ? Math.round(years / 5) * 5 : Math.round(years);
  return rounded.toLocaleString('en-US');
}

export interface SourcePriorityBadgeInfo {
  label: string;
  shortTag: string;
  kind: 'dss' | 'pre-dss' | 'papyrus' | 'oldest';
  isUltraAncient: boolean;
}

export function getSourcePriorityBadge(
  manuscriptId: string,
  dateDisplay: string,
  tradition?: ManuscriptTradition | string,
  isOldestInList = true,
): SourcePriorityBadgeInfo | null {
  const id = (manuscriptId || '').trim().toLowerCase();
  const dsMs = MANUSCRIPTS_BY_ID.get(id);
  const resolvedTradition = tradition ?? dsMs?.tradition;
  const year = getManuscriptMidYear(id, dateDisplay);

  if (isPreDssHebrewSource(id, resolvedTradition)) {
    return {
      label: `★ ANCIENT HEBREW · ${dateDisplay}`,
      shortTag: '★ ANCIENT',
      kind: 'pre-dss',
      isUltraAncient: true,
    };
  }
  if (isDeadSeaScrollSource(id, resolvedTradition)) {
    return {
      label: `★ DEAD SEA SCROLL · ${dateDisplay}`,
      shortTag: '★ DSS',
      kind: 'dss',
      isUltraAncient: true,
    };
  }
  if (isEarlyPapyrusSource(id, resolvedTradition, year) || isUltraAncientSource(year, resolvedTradition)) {
    return {
      label: `★ EARLY PAPYRUS · ${dateDisplay}`,
      shortTag: '★ PAPYRUS',
      kind: 'papyrus',
      isUltraAncient: true,
    };
  }
  if (isOldestInList) {
    return {
      label: `★ OLDEST EXTANT PHOTO · ${dateDisplay}`,
      shortTag: '★ OLDEST',
      kind: 'oldest',
      isUltraAncient: false,
    };
  }
  return null;
}
