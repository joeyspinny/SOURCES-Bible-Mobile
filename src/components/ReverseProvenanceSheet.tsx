import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  KeyRound,
  Maximize2,
  ScrollText,
  Search,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  BookAnalysis,
  Manuscript,
  VerseProvenance,
} from '../types/bible';
import type { TendrilSpec, WordSearchQuery } from '../types/mobile';
import { formatAgeYears } from '../constants/traditions';
import { getTendrilColorForAge } from '../types/mobile';
import {
  getExactFolioHighlightsForVerse,
  type ExactFolioHighlight,
  type ScrollHighlightBox,
  type ScrollWordRegion,
} from '../data/scrollHighlights';
import {
  getContributingBookshelfForVerse,
  INTERMEDIARY_SOURCES_BY_ID,
  type IntermediarySourceBook,
} from '../data/intermediarySources';
import { useBibleManifest, useBookText, useOriginalBookText } from '../hooks/useBibleText';
import { assetUrl } from '../utils/assetUrl';
import { ESV_COPYRIGHT_URL } from '../utils/esvApi';
import {
  resolveGreekFolioForVerse,
  resolveHebrewFolioForVerse,
  useFolioIndex,
} from '../hooks/useFolioIndex';
import {
  findBestMatchingWordIndices,
  resolveSplitWordIndices,
  useVersePixels,
  type PixelLookupQuery,
  type PixelWitnessEntry,
  type PixelWordEntry,
} from '../hooks/usePixelLookup';
import { useLexiconEntry, normalizeStrongs } from '../hooks/useLexicon';
import { useHistoricalVerseExamples } from '../hooks/useHistoricalTranslations';
import { hapticLight, hapticSelection } from '../utils/haptics';
import {
  computeYearGap,
  extractQumranCaveLabel,
  formatApproxYears,
  formatManuscriptCoverageForBook,
  getEarliestAttestingManuscriptsForVerse,
  getManuscriptMidYear,
  getSourcePriorityBadge,
  isBookshelfSourceUltraAncient,
  isDeadSeaScrollSource,
  isGreekWitnessLanguage,
  isPreDssHebrewSource,
  isQumranManuscript,
  isUltraAncientSource,
  sortBookshelfSourcesOldestFirst,
  sortExactHighlightsOldestFirst,
  sortPixelWitnessesOldestFirst,
} from '../utils/sourcePriority';
import '../styles/reverseStack.css';
import '../styles/reverseProvenance.css';

export interface ReverseProvenanceSheetProps {
  isOpen: boolean;
  book: BookAnalysis;
  chapter: number;
  verse: number;
  translationId: string;
  manuscripts: Manuscript[];
  manuscriptsById: Map<string, Manuscript>;
  verseProvenances: VerseProvenance[];
  tendrils: TendrilSpec[];
  initialSelectedWord?: WordSearchQuery | null;
  onClose: () => void;
  onClickWord: (query: WordSearchQuery) => void;
  onOpenIntermediarySource?: (sourceId: string) => void;
  onOpenEsvKeyModal?: () => void;
}

interface KeyWordBridgeItem {
  id: string;
  orig: string;
  ancient: string;
  translit: string;
  gloss: string;
  strongs?: string;
  englishPhraseMatch?: string;
  region?: ScrollWordRegion;
  regionNumber?: number;
}

interface EnglishToken {
  text: string;
  isWord: boolean;
  cleanLower: string;
  linkedIndex: number | null;
}

type MatchMode = 'hebrew-ancient' | 'hebrew-pointed' | 'greek-ancient' | 'greek-accented';

const TENDRIL_SPECTRUM_TIERS = [
  { key: 'gold', color: '#F6C85F', label: '>2,200 yrs', min: 2200, max: Infinity },
  { key: 'amber', color: '#EC944A', label: '1,950+', min: 1950, max: 2200 },
  { key: 'rose', color: '#DC6E7C', label: '1,750+', min: 1750, max: 1950 },
  { key: 'sapphire', color: '#5EC2E6', label: '1,600+', min: 1600, max: 1750 },
  { key: 'silver', color: '#93A8D6', label: '<1,600', min: -Infinity, max: 1600 },
] as const;

const ENGLISH_STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'into',
  'unto',
  'upon',
  'was',
  'were',
  'are',
  'not',
  'but',
  'his',
  'her',
  'its',
  'you',
  'your',
  'who',
  'whom',
  'one',
  'all',
  'out',
  'she',
  'him',
  'they',
  'them',
  'their',
  'has',
  'had',
  'have',
  'will',
  'shall',
  'did',
  'let',
  'our',
  'there',
  'then',
  'when',
  'what',
  'which',
  'also',
  'than',
]);

function resolveAssetUrl(path: string): string {
  return assetUrl(path);
}

function normalizeGreekChar(ch: string): string {
  const nfd = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return nfd.toUpperCase().replace(/ς/g, 'Σ');
}

function isHebrewConsonant(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 0x05d0 && code <= 0x05ea;
}

function isHebrewMark(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 0x0591 && code <= 0x05c7;
}

function isHebrewWordSep(ch: string): boolean {
  return /\s/.test(ch) || ch === '\u05BE';
}

function isGreekLetter(ch: string): boolean {
  const norm = normalizeGreekChar(ch);
  const code = norm.charCodeAt(0);
  return (code >= 0x0391 && code <= 0x03a9) || norm === 'Ϛ' || norm === 'Ϝ';
}

function normalizeForMatch(
  text: string,
  mode: MatchMode,
  preserveWordSpaces: boolean,
): { norm: string; spans: Array<{ start: number; end: number }> } {
  const chars = Array.from(text);
  let norm = '';
  const spans: Array<{ start: number; end: number }> = [];
  let offset = 0;

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const chLen = ch.length;
    const start = offset;
    const end = offset + chLen;
    offset = end;

    if (mode === 'hebrew-ancient' || mode === 'hebrew-pointed') {
      if (isHebrewMark(ch)) {
        if (spans.length > 0 && norm[norm.length - 1] !== ' ') {
          spans[spans.length - 1].end = end;
        }
        continue;
      }
      if (isHebrewConsonant(ch)) {
        norm += ch;
        spans.push({ start, end });
        continue;
      }
      if (preserveWordSpaces && isHebrewWordSep(ch)) {
        if (norm.length > 0 && norm[norm.length - 1] !== ' ') {
          norm += ' ';
          spans.push({ start, end });
        }
      }
      continue;
    }

    if (isGreekLetter(ch)) {
      norm += normalizeGreekChar(ch);
      spans.push({ start, end });
      continue;
    }
    if (preserveWordSpaces && /\s/.test(ch)) {
      if (norm.length > 0 && norm[norm.length - 1] !== ' ') {
        norm += ' ';
        spans.push({ start, end });
      }
    }
  }

  return { norm, spans };
}

function findScriptMatchRange(
  haystack: string,
  needle: string,
  mode: MatchMode,
  minNormIndex = 0,
): { start: number; end: number; nextNormIndex: number } | null {
  if (!haystack || !needle) return null;

  const isAncient = mode === 'hebrew-ancient' || mode === 'greek-ancient';
  const hay = normalizeForMatch(haystack, mode, !isAncient);
  const ndl = normalizeForMatch(needle, mode, !isAncient);

  const cleanNeedle = ndl.norm.trim();
  if (!cleanNeedle) return null;

  let matchIdx = -1;

  if (!isAncient && !cleanNeedle.includes(' ')) {
    let searchFrom = Math.max(0, minNormIndex);
    while (searchFrom <= hay.norm.length - cleanNeedle.length) {
      const idx = hay.norm.indexOf(cleanNeedle, searchFrom);
      if (idx === -1) break;
      const beforeOk = idx === 0 || hay.norm[idx - 1] === ' ';
      const afterIdx = idx + cleanNeedle.length;
      const afterOk = afterIdx === hay.norm.length || hay.norm[afterIdx] === ' ';
      if (beforeOk && afterOk) {
        matchIdx = idx;
        break;
      }
      searchFrom = idx + 1;
    }
  }

  if (matchIdx === -1) {
    matchIdx = hay.norm.indexOf(cleanNeedle, Math.max(0, minNormIndex));
  }

  if (matchIdx === -1 && minNormIndex > 0) {
    return findScriptMatchRange(haystack, needle, mode, 0);
  }

  if (matchIdx === -1 && !isAncient) {
    const hayNoSpace = normalizeForMatch(haystack, mode, false);
    const ndlNoSpace = normalizeForMatch(needle, mode, false);
    const compactNeedle = ndlNoSpace.norm.trim();
    if (compactNeedle) {
      const idx = hayNoSpace.norm.indexOf(compactNeedle);
      if (idx !== -1 && idx + compactNeedle.length <= hayNoSpace.spans.length) {
        return {
          start: hayNoSpace.spans[idx].start,
          end: hayNoSpace.spans[idx + compactNeedle.length - 1].end,
          nextNormIndex: idx + compactNeedle.length,
        };
      }
    }
    return null;
  }

  if (matchIdx === -1) return null;
  const endPos = matchIdx + cleanNeedle.length - 1;
  if (endPos >= hay.spans.length) return null;

  return {
    start: hay.spans[matchIdx].start,
    end: hay.spans[endPos].end,
    nextNormIndex: endPos + 1,
  };
}

function computeSequentialRanges(
  haystack: string,
  needles: string[],
  mode: MatchMode,
): Array<{ start: number; end: number } | null> {
  if (!haystack || needles.length === 0) return [];
  let cursor = 0;
  return needles.map((needle) => {
    const found = findScriptMatchRange(haystack, needle, mode, cursor);
    if (!found) return null;
    cursor = found.nextNormIndex;
    return { start: found.start, end: found.end };
  });
}

function renderHighlightedScript(
  text: string,
  needle: string | null | undefined,
  mode: MatchMode,
  explicitRange?: { start: number; end: number } | null,
  fallbackNeedles?: Array<string | null | undefined>,
): React.ReactNode {
  if (!text) return null;
  let range = explicitRange ?? (needle ? findScriptMatchRange(text, needle, mode) : null);

  if (!range && !explicitRange && fallbackNeedles) {
    for (const fb of fallbackNeedles) {
      if (!fb) continue;
      range = findScriptMatchRange(text, fb, mode);
      if (range) break;
      const tokens = fb
        .replace(/[()[\]]/g, ' ')
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2);
      for (const tok of tokens) {
        range = findScriptMatchRange(text, tok, mode);
        if (range) break;
      }
      if (range) break;
    }
  }

  if (!range) return text;

  const before = text.slice(0, range.start);
  const match = text.slice(range.start, range.end);
  const after = text.slice(range.end);

  return (
    <>
      {before}
      <mark className="rps-mark-gold">{match}</mark>
      {after}
    </>
  );
}

function deriveAncientFallback(text: string, isHebrew: boolean): string {
  if (!text) return '';
  if (isHebrew) {
    return text.replace(/[\u0591-\u05C7]/g, '').replace(/\u05BE/g, ' ');
  }
  return Array.from(text)
    .filter((ch) => isGreekLetter(ch))
    .map((ch) => normalizeGreekChar(ch))
    .join('');
}

function pickDefaultWordIndex(words: Array<{ ancient: string; gloss: string }>): number {
  const idx = words.findIndex((w) => {
    const clean = w.gloss
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[^a-zA-Z\s]/g, '')
      .trim()
      .toLowerCase();
    const firstToken = clean.split(/\s+/)[0] ?? '';
    return w.ancient.length >= 3 && firstToken.length >= 3 && !ENGLISH_STOP_WORDS.has(firstToken);
  });
  return idx >= 0 ? idx : 0;
}

function extractEnglishKeywordTokens(text: string): string[] {
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 2 && !ENGLISH_STOP_WORDS.has(w));
}

function pickSearchableEnglishFromGloss(gloss: string, phrase?: string): string | undefined {
  if (phrase) {
    const tokens = extractEnglishKeywordTokens(phrase);
    if (tokens.length > 0) {
      return tokens.sort((a, b) => b.length - a.length)[0];
    }
  }
  const tokens = extractEnglishKeywordTokens(gloss);
  if (tokens.length > 0) {
    return tokens.sort((a, b) => b.length - a.length)[0];
  }
  return undefined;
}

const ENGLISH_TOKEN_ALIASES: Record<string, string[]> = {
  lord: ['yahweh', 'yhwh', 'adonai', 'kyrios', 'lorde', 'jehovah', 'iehovah'],
  god: ['elohim', 'el', 'theos'],
  galilee: ['galileans', 'galilean', 'galile'],
  galilean: ['galilee', 'galileans', 'galile'],
  galileans: ['galilee', 'galilean', 'galile'],
  heaven: ['sky', 'ouranos', 'heauen', 'heave', 'heauens', 'heavens'],
  sky: ['heaven', 'ouranos'],
  word: ['worde', 'words', 'logos'],
  shepherd: ['shepheard', 'shepeherd', 'pastor', 'pastour', 'feedeth', 'tend'],
  joshua: ['ioshua', 'iosua', 'jehoshua', 'yehoshua'],
  jesus: ['iesus'],
  john: ['iohn'],
  said: ['sayde', 'sayd', 'saith', 'spake'],
  light: ['lyght', 'illumination'],
};

function normalizeEarlyModernToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/j/g, 'i')
    .replace(/v/g, 'u');
}

function buildHistoricalHighlightTerms(sources: Array<string | null | undefined>): string[] {
  const terms = new Set<string>();
  for (const src of sources) {
    if (!src) continue;
    const tokens = extractEnglishKeywordTokens(src);
    for (const t of tokens) {
      terms.add(t);
      terms.add(normalizeEarlyModernToken(t));
      const aliases = ENGLISH_TOKEN_ALIASES[t];
      if (aliases) {
        for (const a of aliases) {
          terms.add(a);
          terms.add(normalizeEarlyModernToken(a));
        }
      }
    }
  }
  return Array.from(terms).filter((t) => t.length >= 3);
}

function renderHighlightedHistoricalVerse(
  text: string,
  terms: string[],
): React.ReactNode {
  if (!text || terms.length === 0) return text;
  const parts = text.split(/([A-Za-z]+|[^A-Za-z]+)/g).filter(Boolean);
  let matchedAny = false;

  const nodes = parts.map((part, idx) => {
    if (!/^[A-Za-z]+$/.test(part)) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    const lower = part.toLowerCase();
    const norm = normalizeEarlyModernToken(part);
    const isHit = terms.some((term) => {
      if (lower === term || norm === term) return true;
      if (norm.length >= 5 && term.length >= 5) {
        return norm.startsWith(term.slice(0, 5)) || term.startsWith(norm.slice(0, 5));
      }
      return false;
    });

    if (isHit) {
      matchedAny = true;
      return (
        <mark key={idx} className="rps-hist-mark">
          {part}
        </mark>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });

  return matchedAny ? nodes : text;
}

function doesTokenMatchItem(cleanLower: string, item: KeyWordBridgeItem): boolean {
  if (!cleanLower || cleanLower.length < 2 || ENGLISH_STOP_WORDS.has(cleanLower)) return false;
  const candidateTokens = new Set<string>([
    ...extractEnglishKeywordTokens(item.englishPhraseMatch ?? ''),
    ...extractEnglishKeywordTokens(item.gloss),
  ]);
  if (candidateTokens.has(cleanLower)) return true;
  const aliases = ENGLISH_TOKEN_ALIASES[cleanLower];
  if (aliases && aliases.some((a) => candidateTokens.has(a))) return true;
  if (cleanLower.length >= 4) {
    for (const c of candidateTokens) {
      if (c.length >= 4 && (c.startsWith(cleanLower.slice(0, 4)) || cleanLower.startsWith(c.slice(0, 4)))) {
        return true;
      }
    }
  }
  return false;
}

function normalizeStrongsKey(s?: string | null): string {
  const m = String(s || '')
    .trim()
    .toUpperCase()
    .match(/^([GH])0*(\d+)$/);
  return m ? `${m[1]}${Number(m[2])}` : '';
}

function getPixelWitnessTabLabel(
  witness: PixelWitnessEntry,
  allWitnesses: PixelWitnessEntry[],
): string {
  const sameIdCount = allWitnesses.filter((w) => w.manuscriptId === witness.manuscriptId).length;
  const shortDate = witness.dateDisplay.replace(/^c\.\s*/i, '').trim();
  const baseName = witness.manuscriptName.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (sameIdCount > 1 && witness.precision === 'hand-verified-word') {
    return `${baseName} · Curated`;
  }
  if (witness.folio && !witness.folio.includes('—')) {
    return `${baseName} (${shortDate} · ${witness.folio})`;
  }
  return `${baseName} (${shortDate})`;
}

function unionPctBoxes(boxes: Array<{ x: number; y: number; w: number; h: number }>): {
  x: number;
  y: number;
  w: number;
  h: number;
} | null {
  if (!boxes.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    if (b.w <= 0 && b.h <= 0) continue;
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w);
    maxY = Math.max(maxY, b.y + b.h);
  }
  if (!Number.isFinite(minX)) return null;
  return {
    x: minX,
    y: minY,
    w: Math.max(0.5, maxX - minX),
    h: Math.max(0.5, maxY - minY),
  };
}

function computePixelCropViewport(
  witness: PixelWitnessEntry,
  matchedIndices: number[],
  viewMode: 'zoomed' | 'full',
  naturalAspect?: number,
): {
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  viewportAspect: number;
  zoomFactor: number;
} {
  const imgAspect =
    naturalAspect && naturalAspect > 0
      ? naturalAspect
      : witness.imageWidth > 0 && witness.imageHeight > 0
        ? witness.imageWidth / witness.imageHeight
        : 0.95;

  if (viewMode === 'full') {
    return {
      cropX: 0,
      cropY: 0,
      cropW: 100,
      cropH: 100,
      viewportAspect: imgAspect,
      zoomFactor: 1,
    };
  }

  const allWordBoxes = witness.words.map((w) => w.pct).filter(Boolean);
  const verseBox =
    witness.verseBoxPct && witness.verseBoxPct.w > 0
      ? witness.verseBoxPct
      : unionPctBoxes(allWordBoxes) ?? { x: 10, y: 10, w: 80, h: 25 };

  const matchedBoxes = matchedIndices
    .map((idx) => witness.words[idx]?.pct)
    .filter((b): b is { x: number; y: number; w: number; h: number } => Boolean(b));

  let focusBox = unionPctBoxes(matchedBoxes) ?? verseBox;
  // If multiple occurrences span a tall chunk (>18% of page), center tightly on the first occurrence
  if (matchedBoxes.length > 1 && focusBox.h > 18) {
    focusBox = matchedBoxes[0];
  }

  // Wide strips (like p66-john1-strip) vs multi-column folios (12%–36% column width)
  const desiredW = Math.max(focusBox.w + 10, Math.min(verseBox.w + 8, 42));
  const cropW = Math.max(22, Math.min(96, desiredW));

  // Target mobile crop aspect ratio (~1.36) so lines are large and crisp without excessive height
  const targetAspect = 1.36;
  const naturalCropH = (cropW * imgAspect) / targetAspect;
  const minNeededH = Math.min(82, Math.max(focusBox.h + 8, Math.min(verseBox.h + 4, 24)));
  const cropH = Math.max(12, Math.min(100, Math.max(naturalCropH, minNeededH)));
  const viewportAspect = Math.max(0.65, Math.min(3.2, (cropW * imgAspect) / cropH));

  // Keep the column centered horizontally when it fits comfortably; otherwise center on focusBox
  const centerX =
    verseBox.w + 4 <= cropW
      ? verseBox.x + verseBox.w / 2
      : focusBox.x + focusBox.w / 2;
  const centerY = focusBox.y + focusBox.h / 2;

  const cropX = Math.max(0, Math.min(100 - cropW, centerX - cropW / 2));
  const cropY = Math.max(0, Math.min(100 - cropH, centerY - cropH / 2));
  const zoomFactor = Math.round((100 / cropW) * 10) / 10;

  return {
    cropX,
    cropY,
    cropW,
    cropH,
    viewportAspect,
    zoomFactor,
  };
}

function matchStrongsForRegion(
  region: ScrollWordRegion,
  originalWords: Array<{ orig: string; ancient: string; translit: string; gloss: string; strongs?: string }>,
  isHebrew: boolean,
): string | undefined {
  if (!originalWords || originalWords.length === 0) return undefined;
  const mode: MatchMode = isHebrew ? 'hebrew-ancient' : 'greek-ancient';
  const regionNorm = normalizeForMatch(region.ancientLetters || region.originalWord, mode, false).norm;
  if (!regionNorm) return undefined;

  let bestStrongs: string | undefined;
  let bestScore = -1;

  for (const w of originalWords) {
    if (!w.strongs) continue;
    const wNorm = normalizeForMatch(w.ancient || w.orig, mode, false).norm;
    if (!wNorm || wNorm.length < 2) continue;

    if (regionNorm.includes(wNorm) || wNorm.includes(regionNorm)) {
      const score = wNorm.length + (wNorm === regionNorm ? 10 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestStrongs = w.strongs;
      }
    }
  }
  return bestStrongs;
}

function computeLoupeGeometry(
  box: ScrollHighlightBox,
  imgAspect: number,
  loupeAspect = 16 / 9,
): {
  cx: number;
  cy: number;
  scale: number;
  reticleWidthPct: number;
  reticleHeightPct: number;
} {
  const safeW = Math.max(4, Math.min(100, box.width));
  const safeH = Math.max(4, Math.min(100, box.height));
  const cx = Math.max(0, Math.min(100, box.x + safeW / 2));
  const cy = Math.max(0, Math.min(100, box.y + safeH / 2));

  const scaleX = 76 / safeW;
  const scaleY = (76 * imgAspect) / (safeH * loupeAspect);
  const scale = Math.max(1.5, Math.min(9.0, Math.min(scaleX, scaleY)));

  const reticleWidthPct = Math.min(94, safeW * scale);
  const reticleHeightPct = Math.min(94, (safeH * scale * loupeAspect) / imgAspect);

  return { cx, cy, scale, reticleWidthPct, reticleHeightPct };
}

/**
 * Selects the preferred witness index when tapping or spotlighting a word.
 * CRITICAL: Whenever any Qumran (Dead Sea Scrolls) witness (e.g., 1QIsa-a) is
 * present for the verse, NEVER silently jump away from Qumran to a later
 * Masoretic witness (e.g., Leningrad Codex) just because a tapped English word
 * didn't exact-match a wordBox gloss on the Qumran column. Instead, search
 * across all Qumran columns (e.g., Col. 26 & Col. 27 on Isaiah 33:1) by
 * Strong's/Hebrew/gloss and canonical word position, and stay on Qumran.
 */
function pickPreferredPixelWitnessIndex(
  witnesses: PixelWitnessEntry[],
  query: PixelLookupQuery,
  currentIdx: number,
  targetOriginalWordIdx?: number | null,
): number {
  if (witnesses.length === 0) return 0;

  const dssIndices: number[] = [];
  for (let i = 0; i < witnesses.length; i += 1) {
    if (isDeadSeaScrollSource(witnesses[i].manuscriptId)) {
      dssIndices.push(i);
    }
  }

  if (dssIndices.length > 0) {
    for (const idx of dssIndices) {
      if (findBestMatchingWordIndices(witnesses[idx], query).length > 0) {
        return idx;
      }
    }
    if (
      typeof targetOriginalWordIdx === 'number' &&
      Number.isFinite(targetOriginalWordIdx) &&
      targetOriginalWordIdx >= 0
    ) {
      for (const idx of dssIndices) {
        if (witnesses[idx].words.some((w) => w.idx === targetOriginalWordIdx)) {
          return idx;
        }
      }
    }
    if (dssIndices.includes(currentIdx)) {
      return currentIdx;
    }
    return dssIndices[0];
  }

  const oldestMatchingIdx = witnesses.findIndex(
    (w) => findBestMatchingWordIndices(w, query).length > 0,
  );
  if (oldestMatchingIdx >= 0) return oldestMatchingIdx;
  return currentIdx >= 0 && currentIdx < witnesses.length ? currentIdx : 0;
}

export const ReverseProvenanceSheet: React.FC<ReverseProvenanceSheetProps> = ({
  isOpen,
  book,
  chapter,
  verse,
  translationId,
  manuscripts,
  manuscriptsById,
  verseProvenances,
  tendrils,
  initialSelectedWord,
  onClose,
  onClickWord,
  onOpenIntermediarySource,
  onOpenEsvKeyModal,
}) => {
  const isOT = book.testament === 'OT';
  const verseRef = `${book.name} ${chapter}:${verse}`;

  // Data hooks (lazy, cached in memory)
  const { manifest } = useBibleManifest();
  const {
    chapters: bookChapters,
    loading: loadingEnglish,
    isEsvLive,
    isEsvFallback,
  } = useBookText(isOpen ? book.id : null, translationId, chapter, book.name);
  const { chapters: originalChapters, loading: loadingOriginal } = useOriginalBookText(
    isOpen ? book.id : null,
    chapter,
  );
  const { index: folioIndex, loading: loadingFolioIndex } = useFolioIndex();
  const {
    witnesses: rawPixelWitnesses,
    omittedInWitnesses,
    loading: loadingPixels,
  } = useVersePixels(isOpen ? book.id : null, chapter, verse);
  const { examples: historicalExamples, loading: loadingHistorical } = useHistoricalVerseExamples(
    isOpen ? book.id : null,
    chapter,
    verse,
  );

  // Sheet gesture & UI state
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startY: number; startTime: number; active: boolean }>({
    startY: 0,
    startTime: 0,
    active: false,
  });
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const ancientScrollLayerRef = useRef<HTMLElement | null>(null);

  const [selectedFolioIdx, setSelectedFolioIdx] = useState(0);
  const [selectedPixelWitnessIdx, setSelectedPixelWitnessIdx] = useState(0);
  const [pixelViewMode, setPixelViewMode] = useState<'zoomed' | 'full'>('zoomed');
  const [clickedCropWord, setClickedCropWord] = useState<{
    witnessKey: string;
    indices: number[];
    word: PixelWordEntry;
  } | null>(null);
  const [pinnedFocusWord, setPinnedFocusWord] = useState<WordSearchQuery | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [selectedWordIdx, setSelectedWordIdx] = useState(0);
  const [selectedEnglishWord, setSelectedEnglishWord] = useState<string | null>(null);
  const [selectedTokenIndex, setSelectedTokenIndex] = useState<number | null>(null);
  const [showAllWords, setShowAllWords] = useState(false);
  const [useCuratedEsvWords, setUseCuratedEsvWords] = useState(false);
  const [expandedLexiconDef, setExpandedLexiconDef] = useState(false);
  const [imgAspectMap, setImgAspectMap] = useState<Record<string, number>>({});
  const [failedQumranPhotos, setFailedQumranPhotos] = useState<Record<string, boolean>>({});
  const [qumranLightbox, setQumranLightbox] = useState<{
    manuscript: Manuscript;
    caveLabel: string;
    coverageLabel: string | null;
    olderThanName: string | null;
  } | null>(null);
  const [qumranLightboxZoomed, setQumranLightboxZoomed] = useState(false);

  // Language-strict + strictly oldest-first partition (DSS & pre-310 CE papyri ALWAYS first!)
  const { primary: primaryPixelWitnesses, secondary: secondaryPixelWitnesses } = useMemo(
    () => sortPixelWitnessesOldestFirst(rawPixelWitnesses, isOT),
    [rawPixelWitnesses, isOT],
  );

  // Reset per-verse state when opened, verse changes, or initialSelectedWord changes
  useEffect(() => {
    if (!isOpen) return;
    setDragY(0);
    setIsDragging(false);
    setSelectedFolioIdx(0);
    setSelectedPixelWitnessIdx(0);
    setPixelViewMode('zoomed');
    setClickedCropWord(null);
    setSelectedTokenIndex(null);
    setUseCuratedEsvWords(false);
    setExpandedLexiconDef(false);
    setQumranLightbox(null);
    setQumranLightboxZoomed(false);

    if (initialSelectedWord) {
      setPinnedFocusWord(initialSelectedWord);
      setSelectedEnglishWord(
        initialSelectedWord.englishWord ? initialSelectedWord.englishWord.toLowerCase() : null,
      );
      setShowAllWords(true);
    } else {
      setPinnedFocusWord(null);
      setSelectedWordIdx(0);
      setSelectedEnglishWord(null);
      setShowAllWords(false);
      if (bodyRef.current) {
        bodyRef.current.scrollTop = 0;
      }
    }
  }, [isOpen, book.id, chapter, verse, initialSelectedWord]);

  // Auto-scroll smoothly to Layer 2 zoomed ancient scroll pixels when opened via word tap
  useEffect(() => {
    if (!isOpen || !initialSelectedWord) return;
    const timer = window.setTimeout(() => {
      ancientScrollLayerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [isOpen, book.id, chapter, verse, initialSelectedWord]);

  // Prioritize the oldest exact-match witness (and NEVER jump away from Qumran DSS to Leningrad Codex)
  useEffect(() => {
    if (!isOpen || !pinnedFocusWord || primaryPixelWitnesses.length === 0) return;
    const query: PixelLookupQuery = {
      strongs: pinnedFocusWord.strongs ?? null,
      orig: pinnedFocusWord.originalWord ?? null,
      englishWord: pinnedFocusWord.englishWord ?? null,
      gloss: pinnedFocusWord.gloss ?? null,
    };
    setSelectedPixelWitnessIdx((prev) =>
      pickPreferredPixelWitnessIndex(primaryPixelWitnesses, query, prev),
    );
  }, [isOpen, pinnedFocusWord, primaryPixelWitnesses]);

  // Escape key dismissal (closes Qumran lightbox first if open, otherwise closes sheet)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (qumranLightbox) {
          setQumranLightbox(null);
          setQumranLightboxZoomed(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, qumranLightbox]);

  const curatedProvenance = useMemo(() => {
    return (
      verseProvenances.find(
        (vp) =>
          vp.bookId === book.id &&
          vp.chapter === chapter &&
          (vp.verse === verse ||
            (vp.verseEnd !== undefined && verse >= vp.verse && verse <= vp.verseEnd)),
      ) ?? null
    );
  }, [verseProvenances, book.id, chapter, verse]);

  const englishTextFromBook = bookChapters?.[String(chapter)]?.[String(verse)] ?? null;
  const originalVerse = originalChapters?.[String(chapter)]?.[String(verse)] ?? null;

  const translationMeta = useMemo(() => {
    const idLower = (translationId || 'esv').toLowerCase();
    return manifest?.translations.find((t) => t.id.toLowerCase() === idLower) ?? null;
  }, [manifest, translationId]);

  const translationShortLabel = isEsvLive
    ? 'ESV'
    : isEsvFallback
      ? 'BSB'
      : translationMeta?.shortName || (translationId || 'ESV').toUpperCase();

  const allExactHighlights = useMemo(
    () => getExactFolioHighlightsForVerse(book.id, chapter, verse),
    [book.id, chapter, verse],
  );

  // Language-strict + oldest-first partition for exact folios
  const { primary: primaryExactHighlights, secondary: secondaryExactHighlights } = useMemo(
    () => sortExactHighlightsOldestFirst(allExactHighlights, isOT, manuscriptsById),
    [allExactHighlights, isOT, manuscriptsById],
  );

  const activeHighlight: ExactFolioHighlight | null =
    primaryExactHighlights[selectedFolioIdx] ?? primaryExactHighlights[0] ?? null;

  // Resolve exact Hebrew Leningrad Codex B19A folio for every OT verse
  const resolvedHebrewFolio = useMemo(() => {
    if (!isOT || !folioIndex) return null;
    return resolveHebrewFolioForVerse(folioIndex, book.id, chapter, verse);
  }, [isOT, folioIndex, book.id, chapter, verse]);

  // Resolve Greek folio for NT verses if ntFolios is populated in folio-index.json
  const resolvedGreekFolio = useMemo(() => {
    if (isOT || !folioIndex) return null;
    return resolveGreekFolioForVerse(folioIndex, book.id, chapter, verse);
  }, [isOT, folioIndex, book.id, chapter, verse]);

  const useCuratedRegionsForKeyWords =
    primaryPixelWitnesses.length === 0 &&
    Boolean(activeHighlight && activeHighlight.regions.length > 0);

  useEffect(() => {
    if (activeHighlight && activeHighlight.regions.length > 0) {
      const verseRegex = new RegExp(`\\bv\\.?\\s*${verse}\\b`, 'i');
      const verseMatchIdx = activeHighlight.regions.findIndex((r) => verseRegex.test(r.label));
      const targetIdx = verseMatchIdx >= 0 ? verseMatchIdx : 0;
      setSelectedRegionId(activeHighlight.regions[targetIdx].id);
      if (useCuratedRegionsForKeyWords && !pinnedFocusWord) {
        setSelectedWordIdx(targetIdx);
      }
    } else {
      setSelectedRegionId(null);
    }
  }, [activeHighlight, verse, useCuratedRegionsForKeyWords, pinnedFocusWord]);

  useEffect(() => {
    if (useCuratedRegionsForKeyWords) return;
    if (pinnedFocusWord && originalVerse?.words?.length) {
      const targetStrongs = normalizeStrongsKey(pinnedFocusWord.strongs);
      let foundIdx = -1;
      if (targetStrongs) {
        foundIdx = originalVerse.words.findIndex(
          (w) => normalizeStrongsKey(w.strongs) === targetStrongs,
        );
      }
      if (foundIdx < 0 && pinnedFocusWord.originalWord) {
        foundIdx = originalVerse.words.findIndex((w) => w.orig === pinnedFocusWord.originalWord);
      }
      if (foundIdx < 0 && pinnedFocusWord.englishWord) {
        const needle = pinnedFocusWord.englishWord.toLowerCase();
        foundIdx = originalVerse.words.findIndex((w) =>
          doesTokenMatchItem(needle, {
            id: '',
            orig: w.orig,
            ancient: w.ancient,
            translit: w.translit,
            gloss: w.gloss,
            strongs: w.strongs,
          }),
        );
      }
      if (foundIdx >= 0) {
        if (foundIdx >= 12) setShowAllWords(true);
        setSelectedWordIdx(foundIdx);
        return;
      }
    }
    setSelectedWordIdx(originalVerse?.words ? pickDefaultWordIndex(originalVerse.words) : 0);
  }, [useCuratedRegionsForKeyWords, originalVerse, pinnedFocusWord]);

  const scriptLanguage = originalVerse?.language || (isOT ? 'Hebrew' : 'Greek');
  const isHebrewOrAramaic =
    scriptLanguage === 'Hebrew' ||
    scriptLanguage === 'Aramaic' ||
    (scriptLanguage !== 'Greek' && isOT);

  const allKeyWordItems: KeyWordBridgeItem[] = useMemo(() => {
    const rawWords = originalVerse?.words ?? [];
    if (useCuratedRegionsForKeyWords && activeHighlight && activeHighlight.regions.length > 0) {
      return activeHighlight.regions.map((region, idx) => ({
        id: region.id,
        orig: region.originalWord,
        ancient: region.ancientLetters,
        translit: region.transliteration,
        gloss: region.englishGloss,
        strongs: matchStrongsForRegion(region, rawWords, isHebrewOrAramaic),
        englishPhraseMatch: region.englishPhraseMatch,
        region,
        regionNumber: idx + 1,
      }));
    }

    return rawWords.map((w, idx) => ({
      id: `word-${idx}-${w.orig}`,
      orig: w.orig,
      ancient: w.ancient,
      translit: w.translit,
      gloss: w.gloss,
      strongs: w.strongs,
    }));
  }, [useCuratedRegionsForKeyWords, activeHighlight, originalVerse, isHebrewOrAramaic]);

  const keyWordItems: KeyWordBridgeItem[] = useMemo(() => {
    if (useCuratedRegionsForKeyWords || showAllWords) return allKeyWordItems;
    return allKeyWordItems.slice(0, 12);
  }, [allKeyWordItems, useCuratedRegionsForKeyWords, showAllWords]);

  const activeWordIndex = useMemo(() => {
    if (useCuratedRegionsForKeyWords && activeHighlight && activeHighlight.regions.length > 0 && selectedRegionId) {
      const idx = keyWordItems.findIndex((item) => item.id === selectedRegionId);
      if (idx >= 0) return idx;
    }
    return selectedWordIdx < allKeyWordItems.length ? selectedWordIdx : 0;
  }, [useCuratedRegionsForKeyWords, activeHighlight, keyWordItems, allKeyWordItems.length, selectedRegionId, selectedWordIdx]);

  const activeWord: KeyWordBridgeItem | null = allKeyWordItems[activeWordIndex] ?? null;

  const activeRegion: ScrollWordRegion | null = useMemo(() => {
    if (!activeHighlight || activeHighlight.regions.length === 0) return null;
    return (
      activeHighlight.regions.find((r) => r.id === selectedRegionId) ??
      activeHighlight.regions[0]
    );
  }, [activeHighlight, selectedRegionId]);

  const activeRegionIndex = useMemo(() => {
    if (!activeHighlight || !activeRegion) return 0;
    const idx = activeHighlight.regions.findIndex((r) => r.id === activeRegion.id);
    return idx >= 0 ? idx : 0;
  }, [activeHighlight, activeRegion]);

  const criticalTextDisplay =
    originalVerse?.text ||
    curatedProvenance?.originalScrolls.find((w) => w.readingOriginal)?.readingOriginal ||
    '';

  const ancientScriptDisplay =
    originalVerse?.ancientScript ||
    (criticalTextDisplay ? deriveAncientFallback(criticalTextDisplay, isHebrewOrAramaic) : '');

  const sequentialRanges = useMemo(() => {
    if (useCuratedRegionsForKeyWords) {
      return { ancient: null, critical: null };
    }
    const ancientMode: MatchMode = isHebrewOrAramaic ? 'hebrew-ancient' : 'greek-ancient';
    const criticalMode: MatchMode = isHebrewOrAramaic ? 'hebrew-pointed' : 'greek-accented';
    return {
      ancient: computeSequentialRanges(
        ancientScriptDisplay,
        allKeyWordItems.map((k) => k.ancient),
        ancientMode,
      ),
      critical: computeSequentialRanges(
        criticalTextDisplay,
        allKeyWordItems.map((k) => k.orig),
        criticalMode,
      ),
    };
  }, [
    useCuratedRegionsForKeyWords,
    ancientScriptDisplay,
    criticalTextDisplay,
    isHebrewOrAramaic,
    allKeyWordItems,
  ]);

  const activeAncientRange = sequentialRanges.ancient?.[activeWordIndex] ?? null;
  const activeCriticalRange = sequentialRanges.critical?.[activeWordIndex] ?? null;

  // Layer 1 displayed clickable verse text (live ESV when connected, else curated ESV toggle or BSB/WEB fallback)
  const primaryEnglishDisplay =
    isEsvLive && englishTextFromBook
      ? englishTextFromBook
      : useCuratedEsvWords && curatedProvenance?.esvText
        ? curatedProvenance.esvText
        : englishTextFromBook ?? curatedProvenance?.esvText ?? null;

  const englishTokens: EnglishToken[] = useMemo(() => {
    if (!primaryEnglishDisplay) return [];
    const parts = primaryEnglishDisplay.split(/([A-Za-z0-9'’-]+|[^A-Za-z0-9'’-]+)/g).filter(Boolean);
    return parts.map((part) => {
      const isWord = /[A-Za-z]/.test(part);
      const cleanLower = isWord
        ? part.toLowerCase().replace(/^['’-]+|['’-]+$/g, '')
        : '';
      let linkedIndex: number | null = null;
      if (isWord && cleanLower.length >= 2) {
        const idx = allKeyWordItems.findIndex((item) => doesTokenMatchItem(cleanLower, item));
        if (idx >= 0) linkedIndex = idx;
      }
      return { text: part, isWord, cleanLower, linkedIndex };
    });
  }, [primaryEnglishDisplay, allKeyWordItems]);

  // Determine which tendril age tiers are present on this verse
  const activeTendrilTierKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const t of tendrils) {
      for (const tier of TENDRIL_SPECTRUM_TIERS) {
        if (t.ageYears >= tier.min && t.ageYears < tier.max) {
          keys.add(tier.key);
          break;
        }
      }
    }
    return keys;
  }, [tendrils]);

  // Compute exact-match manuscript IDs & oldest-first contributing sources bookshelf for this verse
  const { contributingBookshelf, exactIntermediaryIdSet } = useMemo(() => {
    const exactIds = new Set<string>();
    for (const w of primaryPixelWitnesses) exactIds.add(w.manuscriptId);
    for (const w of secondaryPixelWitnesses) exactIds.add(w.manuscriptId);
    for (const h of primaryExactHighlights) exactIds.add(h.manuscriptId);
    for (const h of secondaryExactHighlights) exactIds.add(h.manuscriptId);
    if (resolvedHebrewFolio) exactIds.add(resolvedHebrewFolio.manuscriptId);
    if (resolvedGreekFolio) exactIds.add(resolvedGreekFolio.manuscriptId);

    const shelf: IntermediarySourceBook[] = sortBookshelfSourcesOldestFirst(
      getContributingBookshelfForVerse(book, chapter, verse, exactIds),
    );
    const exactMatchedShelfIds = new Set<string>();
    for (const src of shelf) {
      if (exactIds.has(src.id)) {
        exactMatchedShelfIds.add(src.id);
      }
    }
    return { contributingBookshelf: shelf, exactIntermediaryIdSet: exactMatchedShelfIds };
  }, [
    book,
    chapter,
    verse,
    primaryPixelWitnesses,
    secondaryPixelWitnesses,
    primaryExactHighlights,
    secondaryExactHighlights,
    resolvedHebrewFolio,
    resolvedGreekFolio,
  ]);

  // Earliest attesting DSS / pre-350 CE manuscripts from bibleDataset coverage
  const earliestAttestingManuscripts = useMemo(
    () => getEarliestAttestingManuscriptsForVerse(book.id, chapter, verse, manuscripts),
    [book.id, chapter, verse, manuscripts],
  );

  // Oldest exact-match folio photograph metadata for this verse (for age-advantage & banner checks)
  const oldestExactPhotoMeta = useMemo(() => {
    if (primaryPixelWitnesses.length > 0) {
      const w0 = primaryPixelWitnesses[0];
      return {
        manuscriptId: w0.manuscriptId.toLowerCase(),
        name: w0.manuscriptName.replace(/\s*\([^)]*\)\s*$/, '').trim(),
        year: getManuscriptMidYear(w0.manuscriptId, w0.dateDisplay),
      };
    }
    if (primaryExactHighlights.length > 0) {
      const h0 = primaryExactHighlights[0];
      const hMs = manuscriptsById.get(h0.manuscriptId);
      return {
        manuscriptId: h0.manuscriptId.toLowerCase(),
        name: hMs?.name || h0.folioLabel,
        year: getManuscriptMidYear(h0.manuscriptId, hMs?.dateDisplay),
      };
    }
    if (isOT && resolvedHebrewFolio) {
      return {
        manuscriptId: resolvedHebrewFolio.manuscriptId.toLowerCase(),
        name: resolvedHebrewFolio.manuscriptName,
        year: getManuscriptMidYear(
          resolvedHebrewFolio.manuscriptId,
          resolvedHebrewFolio.dateDisplay,
        ),
      };
    }
    if (!isOT && resolvedGreekFolio) {
      return {
        manuscriptId: resolvedGreekFolio.manuscriptId.toLowerCase(),
        name: resolvedGreekFolio.manuscriptName,
        year: getManuscriptMidYear(
          resolvedGreekFolio.manuscriptId,
          resolvedGreekFolio.dateDisplay,
        ),
      };
    }
    return null;
  }, [
    primaryPixelWitnesses,
    primaryExactHighlights,
    isOT,
    resolvedHebrewFolio,
    resolvedGreekFolio,
    manuscriptsById,
  ]);

  // Earliest Surviving Source Priority Banner / Qumran Scroll Photograph Card
  // - Case 1: Exact-pixel Qumran witness (e.g. 1QIsa-a on all 66 chapters of Isaiah) already leads below -> no duplicate banner above it
  // - Case 2: Attesting Qumran scroll with a verified authentic imagePath -> ALWAYS render its authentic Qumran scroll photograph at the top of Layer 2!
  // - Case 3: Attesting Qumran scroll (or early NT papyrus) with NO scroll-specific Qumran photo -> sleek text-only attestation banner
  const earliestSurvivingBanner = useMemo(() => {
    const ultraAncient = earliestAttestingManuscripts.filter((ms) =>
      isUltraAncientSource(getManuscriptMidYear(ms.id, ms.dateDisplay), ms.tradition),
    );
    if (ultraAncient.length === 0) return null;

    const activeExactIds = new Set<string>();
    for (const w of primaryPixelWitnesses) activeExactIds.add(w.manuscriptId.toLowerCase());
    for (const h of primaryExactHighlights) activeExactIds.add(h.manuscriptId.toLowerCase());

    const hasExactQumranPhoto =
      primaryPixelWitnesses.some((w) => isDeadSeaScrollSource(w.manuscriptId)) ||
      primaryExactHighlights.some((h) => isDeadSeaScrollSource(h.manuscriptId));

    // Check for any attesting Qumran manuscript with an authentic verified imagePath not already shown as an exact-pixel witness
    const qumranCandidates = ultraAncient.filter((ms) => isQumranManuscript(ms));
    const hebrewQumranWithPhoto = qumranCandidates.filter(
      (ms) =>
        isDeadSeaScrollSource(ms.id, ms.tradition) &&
        Boolean(ms.imagePath && ms.imagePath.trim()) &&
        !failedQumranPhotos[ms.id] &&
        !activeExactIds.has(ms.id.toLowerCase()),
    );
    const anyQumranWithPhoto = qumranCandidates.filter(
      (ms) =>
        Boolean(ms.imagePath && ms.imagePath.trim()) &&
        !failedQumranPhotos[ms.id] &&
        !activeExactIds.has(ms.id.toLowerCase()),
    );
    const photoQumranMs = !hasExactQumranPhoto
      ? (hebrewQumranWithPhoto[0] ?? anyQumranWithPhoto[0] ?? null)
      : null;

    // For OT verses, prefer photographed Qumran scroll when available (so photo, siglum, date & cave always match 100%),
    // otherwise oldest Hebrew DSS / pre-DSS Hebrew; for NT verses, oldest ultra-ancient papyrus.
    const primaryMs =
      photoQumranMs ??
      (isOT
        ? ultraAncient.find(
            (ms) =>
              isDeadSeaScrollSource(ms.id, ms.tradition) ||
              isPreDssHebrewSource(ms.id, ms.tradition),
          ) ?? ultraAncient[0]
        : ultraAncient[0]);

    const primaryYear = getManuscriptMidYear(primaryMs.id, primaryMs.dateDisplay);
    const primaryId = primaryMs.id.toLowerCase();

    if (oldestExactPhotoMeta && !photoQumranMs) {
      if (
        primaryId === oldestExactPhotoMeta.manuscriptId ||
        primaryYear >= oldestExactPhotoMeta.year
      ) {
        return null;
      }
    }

    const ageGap = oldestExactPhotoMeta
      ? computeYearGap(primaryYear, oldestExactPhotoMeta.year)
      : 0;

    let categoryLabel = 'Early Manuscript';
    let buttonLabel = 'Inspect Dead Sea Scrolls';
    let targetSourceId = 'dead-sea-scrolls';
    let variant: 'dss' | 'papyrus' = 'dss';

    if (isDeadSeaScrollSource(primaryMs.id, primaryMs.tradition)) {
      categoryLabel = 'Dead Sea Scrolls';
      buttonLabel = 'Inspect Dead Sea Scrolls';
      targetSourceId = 'dead-sea-scrolls';
      variant = 'dss';
    } else if (isQumranManuscript(primaryMs)) {
      categoryLabel = 'Dead Sea Scrolls (Qumran LXX)';
      buttonLabel = 'Inspect Dead Sea Scrolls';
      targetSourceId = 'dead-sea-scrolls';
      variant = 'dss';
    } else if (isPreDssHebrewSource(primaryMs.id, primaryMs.tradition)) {
      categoryLabel = 'Ancient Hebrew';
      buttonLabel = 'Inspect Dead Sea Scrolls';
      targetSourceId = 'dead-sea-scrolls';
      variant = 'dss';
    } else if (primaryMs.tradition === 'nt_papyri') {
      categoryLabel = 'Early NT Papyri';
      buttonLabel = 'Inspect Early Papyri';
      targetSourceId = INTERMEDIARY_SOURCES_BY_ID['early-papyri']
        ? 'early-papyri'
        : INTERMEDIARY_SOURCES_BY_ID['nt-papyri']
          ? 'nt-papyri'
          : 'na28';
      variant = 'papyrus';
    } else if (primaryMs.tradition === 'septuagint') {
      categoryLabel = 'Septuagint (LXX) Papyrus';
      buttonLabel = 'Inspect Septuagint (LXX)';
      targetSourceId = 'septuagint-lxx';
      variant = 'papyrus';
    }

    const rawSnippet = primaryMs.significance || primaryMs.summary || '';
    const snippet =
      rawSnippet.length > 175 ? `${rawSnippet.slice(0, 168).trimEnd()}…` : rawSnippet;

    const otherWitnesses = ultraAncient
      .filter((ms) => ms.id !== primaryMs.id)
      .slice(0, 2)
      .map((ms) => `${ms.siglum || ms.name} (${ms.dateDisplay})`);

    const qumranPhotoPath =
      photoQumranMs && photoQumranMs.imagePath ? photoQumranMs.imagePath.trim() : null;
    const caveLabel = isQumranManuscript(primaryMs)
      ? extractQumranCaveLabel(primaryMs.discoveryLocation)
      : null;
    const coverageLabel = formatManuscriptCoverageForBook(primaryMs, book.id);

    return {
      manuscript: primaryMs,
      categoryLabel,
      buttonLabel,
      targetSourceId,
      variant,
      ageGap,
      olderThanName: oldestExactPhotoMeta?.name ?? null,
      snippet,
      otherWitnesses,
      qumranPhotoPath,
      caveLabel,
      coverageLabel,
    };
  }, [
    earliestAttestingManuscripts,
    primaryPixelWitnesses,
    primaryExactHighlights,
    failedQumranPhotos,
    isOT,
    oldestExactPhotoMeta,
    book.id,
  ]);

  const curatedEffortsChronological = useMemo(() => {
    if (!curatedProvenance?.translationEfforts?.length) return [];
    return [...curatedProvenance.translationEfforts].sort((a, b) => a.year - b.year);
  }, [curatedProvenance]);

  const chapterMeta = useMemo(
    () => book.chapterOldestAges?.find((c) => c.chapter === chapter) ?? null,
    [book.chapterOldestAges, chapter],
  );

  const hasAssumption = Boolean(curatedProvenance?.hasTextualAssumption);
  const assumptionSummary =
    curatedProvenance?.assumptionSummary ||
    curatedProvenance?.consolidatedSolution.assumptionsRequired[0] ||
    null;

  // Pointer drag-to-dismiss handlers on header
  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    dragRef.current = { startY: e.clientY, startTime: performance.now(), active: true };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if capture is unsupported
    }
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const delta = Math.max(0, e.clientY - dragRef.current.startY);
    setDragY(delta);
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    const delta = Math.max(0, e.clientY - dragRef.current.startY);
    const elapsed = Math.max(1, performance.now() - dragRef.current.startTime);
    const velocity = delta / elapsed;

    if (delta > 96 || (delta > 38 && velocity > 0.45)) {
      void hapticLight();
      onClose();
    } else {
      setDragY(0);
    }
  };

  const handleImageLoad = (imagePath: string, e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) {
      const aspect = naturalWidth / naturalHeight;
      setImgAspectMap((prev) =>
        prev[imagePath] && Math.abs(prev[imagePath] - aspect) < 0.01
          ? prev
          : { ...prev, [imagePath]: aspect },
      );
    }
  };

  const handleTapEnglishWord = (token: EnglishToken, idx: number) => {
    if (!token.isWord || !token.cleanLower) return;
    void hapticSelection();
    setPinnedFocusWord(null);
    setClickedCropWord(null);
    setSelectedEnglishWord(token.cleanLower);
    setSelectedTokenIndex(idx);

    const linkedItem =
      token.linkedIndex !== null && allKeyWordItems[token.linkedIndex]
        ? allKeyWordItems[token.linkedIndex]
        : null;
    if (linkedItem && token.linkedIndex !== null) {
      if (token.linkedIndex >= 12 && !showAllWords) {
        setShowAllWords(true);
      }
      setSelectedWordIdx(token.linkedIndex);
      if (linkedItem.region) {
        setSelectedRegionId(linkedItem.region.id);
      }
    }

    // Keep Qumran witness selected first (NEVER jump from 1QIsa-a to Leningrad Codex on word tap!)
    if (primaryPixelWitnesses.length > 0) {
      const q: PixelLookupQuery = {
        strongs: linkedItem?.strongs ?? null,
        orig: linkedItem?.orig ?? null,
        ancient: linkedItem?.ancient ?? null,
        englishWord: token.cleanLower,
        gloss: linkedItem?.gloss ?? null,
      };
      setSelectedPixelWitnessIdx((prev) =>
        pickPreferredPixelWitnessIndex(
          primaryPixelWitnesses,
          q,
          prev,
          !useCuratedRegionsForKeyWords ? token.linkedIndex : null,
        ),
      );
    }
  };

  const handleSelectWordChip = (item: KeyWordBridgeItem, idx: number) => {
    void hapticSelection();
    setPinnedFocusWord(null);
    setClickedCropWord(null);
    setSelectedWordIdx(idx);
    setSelectedEnglishWord(null);
    setSelectedTokenIndex(null);
    if (item.region) {
      setSelectedRegionId(item.region.id);
    }

    // Keep Qumran witness selected first (NEVER jump from 1QIsa-a to Leningrad Codex on chip tap!)
    if (primaryPixelWitnesses.length > 0) {
      const q: PixelLookupQuery = {
        strongs: item.strongs ?? null,
        orig: item.orig ?? null,
        ancient: item.ancient ?? null,
        englishWord: null,
        gloss: item.gloss ?? null,
      };
      setSelectedPixelWitnessIdx((prev) =>
        pickPreferredPixelWitnessIndex(
          primaryPixelWitnesses,
          q,
          prev,
          !useCuratedRegionsForKeyWords ? idx : null,
        ),
      );
    }
  };

  const handleSelectCropWord = (witness: PixelWitnessEntry, wordIdx: number) => {
    const word = witness.words[wordIdx];
    if (!word) return;
    void hapticSelection();
    const indices = resolveSplitWordIndices(witness, wordIdx);
    const witnessKey = `${witness.manuscriptId}:${witness.folio}:${witness.precision}`;
    setPinnedFocusWord(null);
    setClickedCropWord({ witnessKey, indices, word });
    setSelectedEnglishWord(null);
    setSelectedTokenIndex(null);

    // Sync Layer 3 keyWordItems if we find a matching word
    const targetStrongs = normalizeStrongsKey(word.strongs);
    let matchedKeyIdx = -1;
    if (targetStrongs) {
      matchedKeyIdx = allKeyWordItems.findIndex(
        (k) => normalizeStrongsKey(k.strongs) === targetStrongs,
      );
    }
    if (matchedKeyIdx < 0 && word.orig) {
      matchedKeyIdx = allKeyWordItems.findIndex((k) => k.orig === word.orig);
    }
    if (matchedKeyIdx < 0 && !useCuratedRegionsForKeyWords && typeof word.idx === 'number' && allKeyWordItems[word.idx]) {
      matchedKeyIdx = word.idx;
    }
    if (matchedKeyIdx >= 12 && !showAllWords) {
      setShowAllWords(true);
    }
    if (matchedKeyIdx >= 0) {
      setSelectedWordIdx(matchedKeyIdx);
      const item = allKeyWordItems[matchedKeyIdx];
      if (item?.region) setSelectedRegionId(item.region.id);
    }
  };

  const handleStepRegion = (delta: number) => {
    if (!activeHighlight || activeHighlight.regions.length === 0) return;
    void hapticSelection();
    const len = activeHighlight.regions.length;
    const nextIdx = (activeRegionIndex + delta + len) % len;
    const nextRegion = activeHighlight.regions[nextIdx];
    setSelectedRegionId(nextRegion.id);
    setSelectedWordIdx(nextIdx);
    setSelectedEnglishWord(null);
    setSelectedTokenIndex(null);
  };

  const triggerWordSearchFromItem = (item: KeyWordBridgeItem, explicitEnglish?: string) => {
    void hapticLight();
    const englishWord =
      explicitEnglish || pickSearchableEnglishFromGloss(item.gloss, item.englishPhraseMatch);
    onClickWord({
      englishWord,
      originalWord: item.orig,
      transliteration: item.translit,
      gloss: item.gloss,
      strongs: item.strongs,
      sourceVerseRef: verseRef,
    });
  };

  const handleEnglishSearchAction = () => {
    if (!selectedEnglishWord) return;
    void hapticLight();
    const matchedIdx = englishTokens[selectedTokenIndex ?? -1]?.linkedIndex ?? null;
    const linked = matchedIdx !== null ? allKeyWordItems[matchedIdx] : null;
    if (linked) {
      triggerWordSearchFromItem(linked, selectedEnglishWord);
    } else if (
      pinnedFocusWord &&
      pinnedFocusWord.englishWord?.toLowerCase() === selectedEnglishWord
    ) {
      onClickWord({
        ...pinnedFocusWord,
        sourceVerseRef: verseRef,
      });
    } else if (activeWord) {
      triggerWordSearchFromItem(activeWord, selectedEnglishWord);
    } else {
      onClickWord({
        englishWord: selectedEnglishWord,
        sourceVerseRef: verseRef,
      });
    }
  };

  const safePixelWitnessIdx =
    selectedPixelWitnessIdx < primaryPixelWitnesses.length ? selectedPixelWitnessIdx : 0;
  const activePixelWitness: PixelWitnessEntry | null =
    primaryPixelWitnesses[safePixelWitnessIdx] ?? null;

  // Priority badge & age-advantage chip for the active exact-match witness
  const activeWitnessPriorityMeta = useMemo(() => {
    if (!activePixelWitness) return null;
    const activeMs = manuscriptsById.get(activePixelWitness.manuscriptId.toLowerCase());
    const badge = getSourcePriorityBadge(
      activePixelWitness.manuscriptId,
      activePixelWitness.dateDisplay,
      activeMs?.tradition,
      safePixelWitnessIdx === 0,
    );

    const activeYear = getManuscriptMidYear(
      activePixelWitness.manuscriptId,
      activePixelWitness.dateDisplay,
    );

    // Find a later complete codex to show age advantage (e.g. Leningrad Codex or Codex Vaticanus/Sinaiticus)
    let laterCodexName: string | null = null;
    let laterCodexYear = -Infinity;

    const preferredCodices = ['leningrad-codex', 'codex-vaticanus', 'codex-sinaiticus', 'aleppo-codex'];
    for (const cid of preferredCodices) {
      const match = primaryPixelWitnesses.find(
        (w) => w.manuscriptId.toLowerCase() === cid,
      );
      if (match) {
        const y = getManuscriptMidYear(match.manuscriptId, match.dateDisplay);
        if (y > activeYear + 20) {
          laterCodexName = match.manuscriptName.replace(/\s*\([^)]*\)\s*$/, '').trim();
          laterCodexYear = y;
          break;
        }
      }
    }

    if (!laterCodexName && primaryPixelWitnesses.length > 1) {
      const newest = primaryPixelWitnesses[primaryPixelWitnesses.length - 1];
      const y = getManuscriptMidYear(newest.manuscriptId, newest.dateDisplay);
      if (y > activeYear + 20) {
        laterCodexName = newest.manuscriptName.replace(/\s*\([^)]*\)\s*$/, '').trim();
        laterCodexYear = y;
      }
    }

    if (!laterCodexName && isOT && resolvedHebrewFolio) {
      const y = getManuscriptMidYear(
        resolvedHebrewFolio.manuscriptId,
        resolvedHebrewFolio.dateDisplay,
      );
      if (y > activeYear + 20) {
        laterCodexName = resolvedHebrewFolio.manuscriptName;
        laterCodexYear = y;
      }
    }

    const ageGap =
      laterCodexName && Number.isFinite(laterCodexYear)
        ? computeYearGap(activeYear, laterCodexYear)
        : 0;

    return {
      badge,
      ageAdvantageText:
        laterCodexName && ageGap >= 20
          ? `~${formatApproxYears(ageGap)} yrs older than ${laterCodexName}`
          : null,
    };
  }, [
    activePixelWitness,
    manuscriptsById,
    safePixelWitnessIdx,
    primaryPixelWitnesses,
    isOT,
    resolvedHebrewFolio,
  ]);

  const activePixelQuery: PixelLookupQuery | null = useMemo(() => {
    if (clickedCropWord) {
      return {
        strongs: clickedCropWord.word.strongs ?? null,
        orig: clickedCropWord.word.orig ?? null,
        ancient: clickedCropWord.word.fullAncient || clickedCropWord.word.ancient || null,
        englishWord: null,
        gloss: clickedCropWord.word.gloss ?? null,
      };
    }
    if (pinnedFocusWord) {
      return {
        strongs: pinnedFocusWord.strongs ?? activeWord?.strongs ?? null,
        orig: pinnedFocusWord.originalWord ?? activeWord?.orig ?? null,
        ancient: activeWord?.ancient ?? null,
        englishWord: selectedEnglishWord ?? pinnedFocusWord.englishWord ?? null,
        gloss: pinnedFocusWord.gloss ?? activeWord?.gloss ?? null,
      };
    }
    // If user tapped an unlinked English token (e.g. a function word), query by that word alone
    // so we either match it on the Qumran scroll or cleanly frame the whole verseBoxPct.
    if (
      selectedTokenIndex !== null &&
      selectedEnglishWord &&
      englishTokens[selectedTokenIndex]?.linkedIndex === null
    ) {
      return {
        strongs: null,
        orig: null,
        ancient: null,
        englishWord: selectedEnglishWord,
        gloss: null,
      };
    }
    if (activeWord || selectedEnglishWord) {
      return {
        strongs: activeWord?.strongs ?? null,
        orig: activeWord?.orig ?? null,
        ancient: activeWord?.ancient ?? null,
        englishWord: selectedEnglishWord ?? null,
        gloss: activeWord?.gloss ?? null,
      };
    }
    return null;
  }, [clickedCropWord, pinnedFocusWord, activeWord, selectedEnglishWord, selectedTokenIndex, englishTokens]);

  const activePixelMatchedIndices = useMemo(() => {
    if (!activePixelWitness) return [];
    const currentKey = `${activePixelWitness.manuscriptId}:${activePixelWitness.folio}:${activePixelWitness.precision}`;
    if (clickedCropWord && clickedCropWord.witnessKey === currentKey) {
      return clickedCropWord.indices;
    }
    const direct = findBestMatchingWordIndices(activePixelWitness, activePixelQuery);
    if (direct.length > 0) return direct;

    // Canonical word-position fallback (handles Qumran orthography/gloss differences cleanly)
    const isLinkedSelection =
      selectedTokenIndex === null || englishTokens[selectedTokenIndex]?.linkedIndex !== null;
    if (!useCuratedRegionsForKeyWords && isLinkedSelection && activeWordIndex >= 0) {
      const posIdx = activePixelWitness.words.findIndex((wd) => wd.idx === activeWordIndex);
      if (posIdx >= 0) return [posIdx];
    }

    return [];
  }, [
    activePixelWitness,
    activePixelQuery,
    clickedCropWord,
    selectedTokenIndex,
    englishTokens,
    useCuratedRegionsForKeyWords,
    activeWordIndex,
  ]);

  const activePixelPrimaryWord: PixelWordEntry | null =
    activePixelWitness && activePixelMatchedIndices.length > 0
      ? activePixelWitness.words[activePixelMatchedIndices[0]] ?? null
      : null;

  const activePixelCrop = useMemo(() => {
    if (!activePixelWitness) return null;
    return computePixelCropViewport(
      activePixelWitness,
      activePixelMatchedIndices,
      pixelViewMode,
      imgAspectMap[activePixelWitness.imagePath],
    );
  }, [activePixelWitness, activePixelMatchedIndices, pixelViewMode, imgAspectMap]);

  const activeStrongsCode =
    activePixelPrimaryWord?.strongs ||
    activeWord?.strongs ||
    pinnedFocusWord?.strongs ||
    null;

  const { entry: lexiconEntry, loading: loadingLexicon } = useLexiconEntry(
    isOpen ? activeStrongsCode : null,
  );

  useEffect(() => {
    setExpandedLexiconDef(false);
  }, [activeStrongsCode]);

  const historicalHighlightTerms = useMemo(
    () =>
      buildHistoricalHighlightTerms([
        selectedEnglishWord,
        pinnedFocusWord?.englishWord,
        activePixelPrimaryWord?.englishPhraseMatch,
        activePixelPrimaryWord?.gloss,
        activeWord?.englishPhraseMatch,
        activeWord?.gloss,
        lexiconEntry?.shortDef,
      ]),
    [
      selectedEnglishWord,
      pinnedFocusWord?.englishWord,
      activePixelPrimaryWord?.englishPhraseMatch,
      activePixelPrimaryWord?.gloss,
      activeWord?.englishPhraseMatch,
      activeWord?.gloss,
      lexiconEntry?.shortDef,
    ],
  );

  if (!isOpen) return null;

  const activeHighlightMs = activeHighlight
    ? manuscriptsById.get(activeHighlight.manuscriptId) ?? null
    : null;
  const activeFolioImgUrl = activeHighlight ? resolveAssetUrl(activeHighlight.imagePath) : '';
  const activeLoupe =
    activeHighlight && activeRegion
      ? computeLoupeGeometry(
          activeRegion.box,
          imgAspectMap[activeHighlight.imagePath] ?? 1.35,
          16 / 9,
        )
      : null;

  const hebrewFolioImgUrl = resolvedHebrewFolio ? resolveAssetUrl(resolvedHebrewFolio.imagePath) : '';
  const hebrewFolioLoupe = resolvedHebrewFolio
    ? computeLoupeGeometry(
        resolvedHebrewFolio.estimatedBox,
        imgAspectMap[resolvedHebrewFolio.imagePath] ?? 0.78,
        16 / 9,
      )
    : null;

  const greekFolioImgUrl = resolvedGreekFolio ? resolveAssetUrl(resolvedGreekFolio.imagePath) : '';
  const greekFolioLoupe = resolvedGreekFolio
    ? computeLoupeGeometry(
        resolvedGreekFolio.estimatedBox,
        imgAspectMap[resolvedGreekFolio.imagePath] ?? 0.78,
        16 / 9,
      )
    : null;

  const searchDisplayWord =
    selectedEnglishWord ||
    (activePixelPrimaryWord
      ? pickSearchableEnglishFromGloss(
          activePixelPrimaryWord.gloss,
          activePixelPrimaryWord.englishPhraseMatch,
        )
      : null) ||
    (activeWord ? pickSearchableEnglishFromGloss(activeWord.gloss, activeWord.englishPhraseMatch) : null);

  const canonicalActiveStrongs = normalizeStrongs(activeStrongsCode);
  const lexiconIsHebrew =
    lexiconEntry?.language === 'Hebrew' ||
    lexiconEntry?.language === 'Aramaic' ||
    (canonicalActiveStrongs ? canonicalActiveStrongs.startsWith('H') : isHebrewOrAramaic);
  const fullDefText = lexiconEntry?.fullDef?.trim() || '';
  const shouldTruncateFullDef = fullDefText.length > 260;
  const visibleFullDef =
    shouldTruncateFullDef && !expandedLexiconDef
      ? `${fullDefText.slice(0, 250).trimEnd()}…`
      : fullDefText;

  return (
    <div
      className="rps-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Reverse Provenance Stack for ${verseRef}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          void hapticLight();
          onClose();
        }
      }}
    >
      <div
        className={`rps-sheet ${isDragging ? 'is-dragging' : 'is-settling'}`}
        style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        {/* Sticky Top Drag Handle + Header + Tendril Spectrum Legend */}
        <header
          className="rps-header-wrap"
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          onPointerCancel={handleHeaderPointerUp}
        >
          <div className="rps-drag-zone" aria-hidden="true">
            <div className="rps-drag-pill" />
          </div>

          <div className="rps-header-top">
            <div className="rps-header-title-block">
              <div className="rps-kicker">
                <ScrollText size={11} />
                <span>Reverse Provenance Stack · Today → Ancient Scrolls</span>
              </div>
              <h2 className="rps-verse-title">{verseRef}</h2>
              <div className="rps-header-meta">
                <span>{book.testament}</span>
                <span className="rps-meta-dot">•</span>
                <span>{book.category}</span>
                <span className="rps-meta-dot">•</span>
                <span>{scriptLanguage}</span>
                {tendrils.length > 0 && (
                  <>
                    <span className="rps-meta-dot">•</span>
                    <span>{tendrils.length} light tendrils</span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              className="rps-close-btn"
              onClick={() => {
                void hapticLight();
                onClose();
              }}
              aria-label="Close provenance stack"
            >
              <X size={18} />
            </button>
          </div>

          {/* Light Tendril Age Spectrum Legend */}
          <div className="rps-spectrum-legend" aria-label="Light tendril age color spectrum">
            <div className="rps-spectrum-caption">
              <span>Tendril Light Age Spectrum</span>
              <span>Oldest → Younger</span>
            </div>
            <div className="rps-spectrum-dots">
              {TENDRIL_SPECTRUM_TIERS.map((tier) => {
                const isPresent = activeTendrilTierKeys.has(tier.key);
                return (
                  <span
                    key={tier.key}
                    className={`rps-spectrum-item ${isPresent ? 'is-present' : ''}`}
                  >
                    <span
                      className="rps-tendril-dot"
                      style={{
                        backgroundColor: tier.color,
                        boxShadow: `0 0 8px ${tier.color}`,
                      }}
                    />
                    <span>{tier.label}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </header>

        {/* Scrollable Reverse Stack (Top = Today's English -> Bottom = Oldest Ancient Scrolls) */}
        <div className="rps-body no-scrollbar" ref={bodyRef}>
          {initialSelectedWord && (
            <button
              type="button"
              className="rps-spotlight-banner"
              data-testid="rps-spotlight-banner"
              onClick={() => {
                void hapticLight();
                ancientScrollLayerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              <span className="rps-spotlight-left">
                <ZoomIn size={14} />
                <span>
                  Spotlighting{' '}
                  <strong>
                    &ldquo;{initialSelectedWord.englishWord || initialSelectedWord.originalWord}&rdquo;
                  </strong>
                  {activePixelPrimaryWord ? (
                    <>
                      {' '}· <span className="rps-spotlight-orig">{activePixelPrimaryWord.ancient || activePixelPrimaryWord.orig}</span>
                      {activePixelWitness ? ` on ${activePixelWitness.manuscriptName}` : ''}
                    </>
                  ) : initialSelectedWord.originalWord ? (
                    <> · {initialSelectedWord.originalWord}</>
                  ) : null}
                </span>
              </span>
              <ArrowDown size={14} />
            </button>
          )}
          <div className="rps-timeline">
            {/* ================================================================
                LAYER 1 (TOP): TRANSLATED ENGLISH TEXT & SELECTED WORD DEFINITION
               ================================================================ */}
            <section className="rps-layer" aria-label="Layer 1: Translated English Text and Word Definition">
              <span className="rps-layer-node">01</span>
              <div className="rps-layer-header">
                <div>
                  <div className="rps-layer-eyebrow">Layer 1 · Today &amp; Selected Word</div>
                  <h3 className="rps-layer-title">Translated English Text</h3>
                </div>
                <span className="rps-layer-badge">
                  {isEsvLive
                    ? 'ESV (Live)'
                    : useCuratedEsvWords && curatedProvenance
                      ? 'ESV (Curated)'
                      : isEsvFallback
                        ? 'BSB (ESV Fallback)'
                        : translationShortLabel}
                </span>
              </div>

              {loadingEnglish && !primaryEnglishDisplay ? (
                <div className="rps-loading-pill">Loading {translationShortLabel} verse text…</div>
              ) : primaryEnglishDisplay ? (
                <>
                  <p className="rps-english-verse">
                    {englishTokens.map((tok, idx) => {
                      if (!tok.isWord) {
                        return <React.Fragment key={idx}>{tok.text}</React.Fragment>;
                      }
                      const isLinked = tok.linkedIndex !== null;
                      const isSelectedByToken = selectedTokenIndex === idx;
                      const isMatchedByChip =
                        selectedTokenIndex === null &&
                        tok.linkedIndex !== null &&
                        tok.linkedIndex === activeWordIndex;
                      const isActive = isSelectedByToken || isMatchedByChip;

                      return (
                        <button
                          key={idx}
                          type="button"
                          className={`rps-en-word ${isLinked ? 'is-linked' : ''} ${
                            isActive ? 'is-active' : ''
                          }`}
                          onClick={() => handleTapEnglishWord(tok, idx)}
                        >
                          {tok.text}
                        </button>
                      );
                    })}
                  </p>

                  {isEsvLive && (
                    <p className="rps-esv-attribution" data-testid="rps-esv-attribution">
                      Scripture quotations are from the ESV® Bible, © 2001 by Crossway ·{' '}
                      <a
                        href={ESV_COPYRIGHT_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rps-esv-attribution-link"
                      >
                        esv.org
                      </a>
                    </p>
                  )}

                  {isEsvFallback && onOpenEsvKeyModal && (
                    <div className="rps-esv-fallback-bar">
                      <span>Showing BSB fallback for ESV</span>
                      <button
                        type="button"
                        className="rps-esv-fallback-btn"
                        onClick={() => {
                          void hapticSelection();
                          onOpenEsvKeyModal();
                        }}
                      >
                        <KeyRound size={11} aria-hidden="true" />
                        <span>Connect ESV Key</span>
                      </button>
                    </div>
                  )}

                  <p className="rps-word-hint">
                    Tap any word (golden-underlined words link straight to the ancient scroll letters below).
                  </p>

                  {selectedEnglishWord ? (
                    <button
                      type="button"
                      className="rps-search-action-btn"
                      onClick={handleEnglishSearchAction}
                    >
                      <span className="rps-search-action-left">
                        <Search size={14} />
                        <span className="rps-search-action-text">
                          Search &ldquo;{selectedEnglishWord}&rdquo; across all 66 books
                        </span>
                      </span>
                      <ArrowRight size={14} />
                    </button>
                  ) : searchDisplayWord ? (
                    <button
                      type="button"
                      className="rps-search-action-btn"
                      onClick={() =>
                        activeWord
                          ? triggerWordSearchFromItem(activeWord, searchDisplayWord)
                          : onClickWord({ englishWord: searchDisplayWord, sourceVerseRef: verseRef })
                      }
                    >
                      <span className="rps-search-action-left">
                        <Search size={14} />
                        <span className="rps-search-action-text">
                          Search &ldquo;{searchDisplayWord}&rdquo; across all 66 books
                        </span>
                      </span>
                      <ArrowRight size={14} />
                    </button>
                  ) : null}
                </>
              ) : (
                <div className="rps-loading-pill">
                  English verse text unavailable for {verseRef}.
                </div>
              )}

              {/* Original Word Definition Card (Lexicon) */}
              {(lexiconEntry || (loadingLexicon && canonicalActiveStrongs) || activePixelPrimaryWord || activeWord) && (
                <div className="rps-lexicon-card" data-testid="rps-lexicon-card">
                  <div className="rps-lexicon-eyebrow">
                    <span className="rps-lexicon-eyebrow-left">
                      <BookOpen size={12} />
                      <span>
                        Original {lexiconEntry?.language || scriptLanguage} Word Definition
                      </span>
                    </span>
                    <div className="rps-lexicon-badges">
                      {onOpenIntermediarySource && (
                        <button
                          type="button"
                          className="rps-source-shortcut-badge"
                          data-testid="rps-shortcut-lexicon"
                          onClick={() => {
                            void hapticSelection();
                            onOpenIntermediarySource(
                              lexiconIsHebrew ? 'hebrew-lexicon' : 'greek-lexicon',
                            );
                          }}
                          title={`Inspect ${lexiconIsHebrew ? 'Hebrew' : 'Greek'} Lexicon in 3D space`}
                        >
                          <span>{lexiconIsHebrew ? 'Hebrew Lexicon' : 'Greek Lexicon'}</span>
                          <ArrowRight size={10} />
                        </button>
                      )}
                      {canonicalActiveStrongs && (
                        <span className="rps-lexicon-strongs">{canonicalActiveStrongs}</span>
                      )}
                    </div>
                  </div>

                  {lexiconEntry ? (
                    <>
                      <div className="rps-lexicon-head">
                        <div className="rps-lexicon-lemma-block">
                          <span
                            className={`rps-lexicon-lemma ${
                              lexiconIsHebrew ? 'is-hebrew' : 'is-greek'
                            }`}
                          >
                            {lexiconEntry.lemma}
                          </span>
                          {lexiconEntry.translit && (
                            <span className="rps-lexicon-translit">{lexiconEntry.translit}</span>
                          )}
                          {lexiconEntry.pronunciation && (
                            <span className="rps-lexicon-pron">/{lexiconEntry.pronunciation}/</span>
                          )}
                        </div>
                        <div className="rps-lexicon-badges">
                          {lexiconEntry.partOfSpeech && (
                            <span className="rps-lexicon-pos">{lexiconEntry.partOfSpeech}</span>
                          )}
                        </div>
                      </div>

                      <p className="rps-lexicon-short">{lexiconEntry.shortDef}</p>

                      {visibleFullDef && (
                        <>
                          <p className="rps-lexicon-full">{visibleFullDef}</p>
                          {shouldTruncateFullDef && (
                            <button
                              type="button"
                              className="rps-lexicon-toggle"
                              onClick={() => setExpandedLexiconDef((prev) => !prev)}
                            >
                              {expandedLexiconDef ? 'Show shorter summary' : 'Read full lexical definition'}
                            </button>
                          )}
                        </>
                      )}

                      {lexiconEntry.derivation && (
                        <div className="rps-lexicon-root">
                          <strong>Root / Derivation:</strong> {lexiconEntry.derivation}
                        </div>
                      )}
                    </>
                  ) : loadingLexicon ? (
                    <div className="rps-loading-pill">
                      Loading lexical definition for {canonicalActiveStrongs}…
                    </div>
                  ) : (activePixelPrimaryWord || activeWord) ? (
                    <>
                      <div className="rps-lexicon-head">
                        <div className="rps-lexicon-lemma-block">
                          <span
                            className={`rps-lexicon-lemma ${
                              isHebrewOrAramaic ? 'is-hebrew' : 'is-greek'
                            }`}
                          >
                            {activePixelPrimaryWord?.orig || activeWord?.orig}
                          </span>
                          {(activePixelPrimaryWord?.translit || activeWord?.translit) && (
                            <span className="rps-lexicon-translit">
                              {activePixelPrimaryWord?.translit || activeWord?.translit}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="rps-lexicon-short">
                        &ldquo;{activePixelPrimaryWord?.gloss || activeWord?.gloss}&rdquo;
                      </p>
                    </>
                  ) : null}
                </div>
              )}

              {/* Curated ESV Wording & Footnotes (when present in verseProvenances) */}
              {curatedProvenance && (
                <div className="rps-esv-subcard">
                  <div className="rps-esv-subcard-head">
                    <span className="rps-esv-label">Curated ESV Wording &amp; Footnotes</span>
                    <button
                      type="button"
                      className={`rps-mini-toggle-btn ${useCuratedEsvWords ? 'is-active' : ''}`}
                      onClick={() => {
                        void hapticSelection();
                        setUseCuratedEsvWords((prev) => !prev);
                        setSelectedEnglishWord(null);
                        setSelectedTokenIndex(null);
                      }}
                    >
                      {useCuratedEsvWords
                        ? `Back to ${translationShortLabel}`
                        : 'Inspect ESV Words'}
                    </button>
                  </div>
                  <p className="rps-esv-quote">&ldquo;{curatedProvenance.esvText}&rdquo;</p>
                  {curatedProvenance.esvFootnotes.length > 0 && (
                    <ul className="rps-footnotes-list">
                      {curatedProvenance.esvFootnotes.map((fn, i) => (
                        <li key={i}>{fn}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>

            <div className="rps-back-arrow-row" aria-hidden="true">
              <span>↓ Direct ancient scroll pixel evidence</span>
            </div>

            {/* ================================================================
                LAYER 2: SURVIVING ANCIENT SOURCE COPIES (ZOOMED SCROLL PIXELS)
               ================================================================ */}
            <section
              ref={ancientScrollLayerRef}
              className="rps-layer is-oldest-layer"
              aria-label="Layer 2: Surviving Ancient Source Copies"
              data-testid="rps-layer-2"
            >
              <span className="rps-layer-node is-gold">02</span>
              <div className="rps-layer-header">
                <div>
                  <div className="rps-layer-eyebrow">Layer 2 · Oldest Physical Evidence</div>
                  <h3 className="rps-layer-title">Surviving Ancient Source Copies</h3>
                </div>
                <span className="rps-layer-badge is-gold">
                  {primaryPixelWitnesses.length > 0
                    ? activePixelWitness?.precision === 'hand-verified-word'
                      ? 'Hand-Verified Pixels'
                      : 'Exact Word Pixels'
                    : primaryExactHighlights.length > 0
                      ? 'Exact Word Boxes'
                      : resolvedHebrewFolio
                        ? 'Actual Hebrew Folio'
                        : resolvedGreekFolio
                          ? 'Actual Greek Folio'
                          : `${contributingBookshelf.length} Sources`}
                </span>
              </div>

              {/* Omitted in earliest codices note (e.g., Mark 16:9-20 / John 7:53-8:11 in Sinaiticus/Vaticanus) */}
              {omittedInWitnesses.length > 0 && (
                <div className="rps-omitted-note" role="note">
                  <AlertTriangle size={14} className="rps-assumption-icon" />
                  <span>
                    <strong>Textual Witness Note:</strong>{' '}
                    {omittedInWitnesses
                      .map((id) => manuscriptsById.get(id)?.name || id)
                      .join(', ')}{' '}
                    {omittedInWitnesses.length === 1 ? 'omits' : 'omit'} {verseRef} in the
                    original firsthand text.
                  </span>
                </div>
              )}

              {/* Qumran Source Photograph Card (Case 2) OR Text-Only Earliest Surviving Attestation Banner (Case 3 / NT Papyri) */}
              {earliestSurvivingBanner && (
                <aside
                  className={`rps-earliest-banner ${
                    earliestSurvivingBanner.variant === 'papyrus' ? 'is-papyrus' : 'is-dss'
                  } ${earliestSurvivingBanner.qumranPhotoPath ? 'has-qumran-photo' : ''}`}
                  data-testid="rps-earliest-attestation-banner"
                  data-manuscript-id={earliestSurvivingBanner.manuscript.id}
                  data-has-qumran-photo={earliestSurvivingBanner.qumranPhotoPath ? 'true' : 'false'}
                  aria-label={
                    earliestSurvivingBanner.qumranPhotoPath
                      ? 'Qumran Dead Sea Scroll witness photograph'
                      : 'Earliest surviving attestation'
                  }
                >
                  <div className="rps-earliest-top">
                    <span className="rps-earliest-kicker">
                      <Sparkles size={11} />
                      <span>
                        {earliestSurvivingBanner.qumranPhotoPath
                          ? '★ Qumran · Dead Sea Scroll'
                          : 'Earliest Surviving Source'}
                      </span>
                    </span>
                    {earliestSurvivingBanner.ageGap >= 20 &&
                      earliestSurvivingBanner.olderThanName && (
                        <span className="rps-age-advantage-chip">
                          ~{formatApproxYears(earliestSurvivingBanner.ageGap)} yrs older than{' '}
                          {earliestSurvivingBanner.olderThanName}
                        </span>
                      )}
                  </div>

                  <h4 className="rps-earliest-title">
                    {earliestSurvivingBanner.categoryLabel} ·{' '}
                    {earliestSurvivingBanner.manuscript.siglum ||
                      earliestSurvivingBanner.manuscript.name}{' '}
                    · {earliestSurvivingBanner.manuscript.dateDisplay}
                    {earliestSurvivingBanner.caveLabel
                      ? ` · ${earliestSurvivingBanner.caveLabel}`
                      : ''}
                  </h4>

                  {(earliestSurvivingBanner.caveLabel || earliestSurvivingBanner.coverageLabel) && (
                    <div className="rps-qumran-meta-row">
                      {earliestSurvivingBanner.manuscript.name &&
                        earliestSurvivingBanner.manuscript.siglum &&
                        !earliestSurvivingBanner.manuscript.name.includes(
                          earliestSurvivingBanner.manuscript.siglum,
                        ) && (
                          <span className="rps-qumran-meta-pill">
                            {earliestSurvivingBanner.manuscript.name}
                          </span>
                        )}
                      {earliestSurvivingBanner.coverageLabel && (
                        <span className="rps-qumran-meta-pill is-coverage">
                          Covers {book.abbreviation} {earliestSurvivingBanner.coverageLabel}
                        </span>
                      )}
                    </div>
                  )}

                  {earliestSurvivingBanner.qumranPhotoPath && (
                    <div className="rps-qumran-photo-wrap">
                      <button
                        type="button"
                        className="rps-qumran-photo-btn"
                        data-testid="rps-qumran-photo-preview"
                        onClick={() => {
                          void hapticSelection();
                          setQumranLightboxZoomed(false);
                          setQumranLightbox({
                            manuscript: earliestSurvivingBanner.manuscript,
                            caveLabel:
                              earliestSurvivingBanner.caveLabel || 'Qumran · Judean Desert',
                            coverageLabel: earliestSurvivingBanner.coverageLabel,
                            olderThanName: earliestSurvivingBanner.olderThanName,
                          });
                        }}
                        aria-label={`Zoom photograph of ${earliestSurvivingBanner.manuscript.name} (${earliestSurvivingBanner.manuscript.siglum})`}
                      >
                        <img
                          src={resolveAssetUrl(earliestSurvivingBanner.qumranPhotoPath)}
                          alt={`${earliestSurvivingBanner.manuscript.name} (${earliestSurvivingBanner.manuscript.siglum}) — Qumran Dead Sea Scroll witness for ${verseRef}`}
                          className="rps-qumran-photo-img"
                          data-testid="rps-qumran-scroll-img"
                          loading="eager"
                          decoding="async"
                          onError={() =>
                            setFailedQumranPhotos((prev) => ({
                              ...prev,
                              [earliestSurvivingBanner.manuscript.id]: true,
                            }))
                          }
                        />
                        <span className="rps-qumran-photo-zoom-pill" aria-hidden="true">
                          <ZoomIn size={11} />
                          <span>Tap to zoom</span>
                        </span>
                      </button>

                      <p className="rps-qumran-photo-caption">
                        <strong>Authentic Qumran Manuscript Photograph:</strong> Surviving{' '}
                        {earliestSurvivingBanner.manuscript.siglum ||
                          earliestSurvivingBanner.manuscript.name}{' '}
                        fragment/column ({earliestSurvivingBanner.manuscript.dateDisplay},{' '}
                        {earliestSurvivingBanner.caveLabel || 'Qumran'}) attesting this passage.
                        {earliestSurvivingBanner.olderThanName
                          ? ` Complete exact-pixel ${earliestSurvivingBanner.olderThanName} folio follows below.`
                          : ''}
                      </p>

                      {earliestSurvivingBanner.manuscript.imageCredit && (
                        <div className="rps-qumran-photo-credit">
                          {earliestSurvivingBanner.manuscript.imageCredit}
                        </div>
                      )}
                    </div>
                  )}

                  {earliestSurvivingBanner.snippet && (
                    <p className="rps-earliest-snippet">{earliestSurvivingBanner.snippet}</p>
                  )}

                  {earliestSurvivingBanner.otherWitnesses.length > 0 && (
                    <p className="rps-earliest-also">
                      Also attested by: {earliestSurvivingBanner.otherWitnesses.join(' · ')}
                    </p>
                  )}

                  <div className="rps-earliest-actions">
                    <div className="rps-earliest-actions-btns">
                      {onOpenIntermediarySource ? (
                        <button
                          type="button"
                          className="rps-earliest-btn"
                          data-testid="rps-earliest-attestation-btn"
                          onClick={() => {
                            void hapticSelection();
                            onOpenIntermediarySource(earliestSurvivingBanner.targetSourceId);
                          }}
                        >
                          <span>{earliestSurvivingBanner.buttonLabel}</span>
                          <ArrowRight size={13} />
                        </button>
                      ) : null}
                      {!earliestSurvivingBanner.qumranPhotoPath &&
                        (isQumranManuscript(earliestSurvivingBanner.manuscript) ||
                          isDeadSeaScrollSource(
                            earliestSurvivingBanner.manuscript.id,
                            earliestSurvivingBanner.manuscript.tradition,
                          )) &&
                        earliestSurvivingBanner.manuscript.sourceUrl && (
                          <a
                            href={earliestSurvivingBanner.manuscript.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rps-earliest-iaa-link"
                            data-testid="rps-qumran-iaa-link"
                            onClick={() => void hapticSelection()}
                          >
                            <span>View Official IAA Photo ↗</span>
                            <ExternalLink size={11} aria-hidden="true" />
                          </a>
                        )}
                    </div>
                    <span className="rps-earliest-no-photo-tag">
                      {earliestSurvivingBanner.qumranPhotoPath
                        ? 'Complete Masoretic folio below'
                        : 'Exact-match folio below'}
                    </span>
                  </div>
                </aside>
              )}

              {/* 5A-PIXELS: Wave 6 Exact Pixel Word Lookup Across All 66 Books */}
              {loadingPixels && primaryPixelWitnesses.length === 0 ? (
                <div className="rps-loading-pill">
                  Loading exact manuscript pixel coordinates…
                </div>
              ) : primaryPixelWitnesses.length > 0 && activePixelWitness && activePixelCrop ? (
                <div className="rps-pixel-inspector" data-testid="rps-pixel-inspector">
                  {/* Witness Switcher (Oldest extant witness ALWAYS first!) */}
                  {primaryPixelWitnesses.length > 1 && (
                    <div
                      className="rps-folio-tabs no-scrollbar"
                      role="tablist"
                      aria-label="Manuscript pixel witnesses"
                    >
                      {primaryPixelWitnesses.map((w, idx) => {
                        const isSelected = idx === safePixelWitnessIdx;
                        const wMs = manuscriptsById.get(w.manuscriptId.toLowerCase());
                        const wBadge = getSourcePriorityBadge(
                          w.manuscriptId,
                          w.dateDisplay,
                          wMs?.tradition,
                          idx === 0,
                        );
                        const isFirstForMs =
                          primaryPixelWitnesses.findIndex(
                            (other) =>
                              other.manuscriptId.toLowerCase() === w.manuscriptId.toLowerCase(),
                          ) === idx;
                        const folioSlug = (w.folio || String(idx))
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-|-$/g, '');
                        const tabTestId = isFirstForMs
                          ? `witness-tab-${w.manuscriptId}`
                          : `witness-tab-${w.manuscriptId}-${folioSlug}`;
                        return (
                          <button
                            key={`${w.manuscriptId}-${w.folio}-${w.precision}-${idx}`}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            className={`rps-folio-tab ${isSelected ? 'is-active' : ''} ${
                              wBadge?.isUltraAncient ? 'is-ultra-ancient' : ''
                            }`}
                            data-testid={tabTestId}
                            data-manuscript-id={w.manuscriptId}
                            data-ultra-ancient={wBadge?.isUltraAncient ? 'true' : undefined}
                            onClick={() => {
                              void hapticSelection();
                              setSelectedPixelWitnessIdx(idx);
                              setClickedCropWord(null);
                            }}
                          >
                            <Sparkles size={12} />
                            <span>{getPixelWitnessTabLabel(w, primaryPixelWitnesses)}</span>
                            {wBadge?.isUltraAncient && (
                              <span className="rps-tab-antiquity-tag">{wBadge.shortTag}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Active Witness Metadata + Oldest Extant Badge + Zoomed / Full Folio Toggle */}
                  <div className="rps-pixel-witness-bar">
                    <div className="rps-pixel-witness-info">
                      {activeWitnessPriorityMeta?.badge && (
                        <div className="rps-priority-row">
                          <span
                            className={`rps-oldest-badge is-${activeWitnessPriorityMeta.badge.kind}`}
                            data-testid="rps-oldest-source-badge"
                          >
                            {activeWitnessPriorityMeta.badge.label}
                          </span>
                          {activeWitnessPriorityMeta.ageAdvantageText && (
                            <span
                              className="rps-age-advantage-chip"
                              data-testid="rps-age-advantage-chip"
                            >
                              {activeWitnessPriorityMeta.ageAdvantageText}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="rps-witness-title-row">
                        <span
                          className="rps-tendril-dot"
                          style={{
                            backgroundColor: getTendrilColorForAge(
                              manuscriptsById.get(activePixelWitness.manuscriptId)?.ageYears2026 ??
                                (isOT ? 1018 : 1676),
                            ),
                            boxShadow: `0 0 8px ${getTendrilColorForAge(
                              manuscriptsById.get(activePixelWitness.manuscriptId)?.ageYears2026 ??
                                (isOT ? 1018 : 1676),
                            )}`,
                          }}
                        />
                        <strong className="rps-pixel-witness-name">
                          {activePixelWitness.manuscriptName.includes('(') || !activePixelWitness.siglum
                            ? activePixelWitness.manuscriptName
                            : `${activePixelWitness.manuscriptName} · ${activePixelWitness.siglum}`}
                        </strong>
                      </div>
                      <div className="rps-witness-age-line">
                        {activePixelWitness.dateDisplay} ·{' '}
                        {/^col\.?\s*\d+/i.test(activePixelWitness.folio)
                          ? activePixelWitness.folio
                          : `Folio ${activePixelWitness.folio}`}
                        {activePixelWitness.column &&
                        !/^col\.?\s*\d+/i.test(activePixelWitness.folio)
                          ? ` · Col. ${activePixelWitness.column}`
                          : ''}
                        {activePixelWitness.lineStart
                          ? ` · Lines ${activePixelWitness.lineStart}${
                              activePixelWitness.lineEnd &&
                              activePixelWitness.lineEnd !== activePixelWitness.lineStart
                                ? `–${activePixelWitness.lineEnd}`
                                : ''
                            }`
                          : ''}
                      </div>
                    </div>

                    <div
                      className="rps-view-toggle"
                      role="group"
                      aria-label="Manuscript zoom mode"
                    >
                      <button
                        type="button"
                        className={`rps-view-toggle-btn ${
                          pixelViewMode === 'zoomed' ? 'is-active' : ''
                        }`}
                        data-testid="toggle-zoomed-scroll"
                        onClick={() => {
                          void hapticSelection();
                          setPixelViewMode('zoomed');
                        }}
                      >
                        <ZoomIn size={12} />
                        <span>Zoomed Scroll Text</span>
                      </button>
                      <button
                        type="button"
                        className={`rps-view-toggle-btn ${
                          pixelViewMode === 'full' ? 'is-active' : ''
                        }`}
                        data-testid="toggle-full-folio"
                        onClick={() => {
                          void hapticSelection();
                          setPixelViewMode('full');
                        }}
                      >
                        <Maximize2 size={12} />
                        <span>Full Folio</span>
                      </button>
                    </div>
                  </div>

                  {/* Zoomed-In High-Detail Crop OR Full Folio with Exact Pixel Bounding Boxes */}
                  <div
                    className="rps-pixel-viewport"
                    data-testid="rps-pixel-viewport"
                    data-view-mode={pixelViewMode}
                    data-manuscript-id={activePixelWitness.manuscriptId}
                    style={{
                      aspectRatio: String(activePixelCrop.viewportAspect),
                    }}
                  >
                    <div
                      className="rps-pixel-stage"
                      style={{
                        width: `${(100 / activePixelCrop.cropW) * 100}%`,
                        height: `${(100 / activePixelCrop.cropH) * 100}%`,
                        left: `${(-activePixelCrop.cropX / activePixelCrop.cropW) * 100}%`,
                        top: `${(-activePixelCrop.cropY / activePixelCrop.cropH) * 100}%`,
                      }}
                    >
                      <img
                        src={resolveAssetUrl(activePixelWitness.imagePath)}
                        alt={`${activePixelWitness.manuscriptName} ${activePixelWitness.folio} (${verseRef})`}
                        className="rps-pixel-img"
                        onLoad={(e) => handleImageLoad(activePixelWitness.imagePath, e)}
                      />

                      {/* Subtle Non-Blocking Verse Boundary Outline in Full Folio Mode or Verse-Fallback Zoom */}
                      {(pixelViewMode === 'full' || activePixelMatchedIndices.length === 0) &&
                        activePixelWitness.verseBoxPct && (
                          <div
                            className="rps-pixel-verse-frame"
                            style={{
                              left: `${activePixelWitness.verseBoxPct.x}%`,
                              top: `${activePixelWitness.verseBoxPct.y}%`,
                              width: `${activePixelWitness.verseBoxPct.w}%`,
                              height: `${activePixelWitness.verseBoxPct.h}%`,
                            }}
                            aria-hidden="true"
                          />
                        )}

                      {/* Clickable Word Bounding Boxes */}
                      <div className="rps-pixel-overlay">
                        {activePixelWitness.words.map((wd, wIdx) => {
                          const isMatched = activePixelMatchedIndices.includes(wIdx);
                          const boxStyle: React.CSSProperties = {
                            left: `${wd.pct.x}%`,
                            top: `${wd.pct.y}%`,
                            width: `${wd.pct.w}%`,
                            height: `${wd.pct.h}%`,
                          };
                          return (
                            <button
                              key={`${wd.idx}-${wIdx}-${wd.line ?? 0}`}
                              type="button"
                              className={`rps-pixel-word-box ${isMatched ? 'is-matched' : ''}`}
                              style={boxStyle}
                              data-word-idx={wIdx}
                              data-matched={isMatched ? 'true' : 'false'}
                              data-ancient={wd.ancient}
                              onClick={() => handleSelectCropWord(activePixelWitness, wIdx)}
                              aria-label={`${wd.ancient || wd.orig} — ${wd.gloss}${
                                wd.strongs ? ` (${wd.strongs})` : ''
                              }`}
                              title={`${wd.ancient || wd.orig} · "${wd.gloss}"`}
                            />
                          );
                        })}
                      </div>
                    </div>

                    <span className="rps-loupe-zoom-badge">
                      {pixelViewMode === 'zoomed'
                        ? `${activePixelCrop.zoomFactor.toFixed(1)}× actual scroll zoom`
                        : 'Full folio'}
                    </span>
                  </div>

                  {/* Selected / Highlighted Word Exact Readout Card */}
                  {activePixelPrimaryWord ? (
                    <div className="rps-loupe-card" data-testid="rps-pixel-word-card">
                      <div className="rps-loupe-header">
                        <span className="rps-loupe-title">
                          <Sparkles size={14} />
                          <span>
                            Exact Manuscript Word
                            {activePixelMatchedIndices.length > 1
                              ? ` (${activePixelMatchedIndices.length} highlighted parts)`
                              : ''}
                          </span>
                        </span>
                        {activePixelPrimaryWord.line !== undefined && (
                          <span className="rps-pixel-line-pill">
                            Line {activePixelPrimaryWord.line}
                            {activePixelWitness.column ? ` · Col. ${activePixelWitness.column}` : ''}
                          </span>
                        )}
                      </div>

                      <div className="rps-loupe-metrics">
                        <div className="rps-loupe-metric">
                          <span className="rps-loupe-metric-label">Ancient Scroll Letters</span>
                          <span
                            className={`rps-loupe-ancient ${
                              isHebrewOrAramaic && !isGreekWitnessLanguage(activePixelWitness)
                                ? 'is-hebrew'
                                : 'is-greek'
                            }`}
                          >
                            {activePixelPrimaryWord.fullAncient || activePixelPrimaryWord.ancient}
                          </span>
                          <span className="rps-loupe-sub">
                            px ({activePixelPrimaryWord.px.x}, {activePixelPrimaryWord.px.y},{' '}
                            {activePixelPrimaryWord.px.w}×{activePixelPrimaryWord.px.h})
                          </span>
                        </div>

                        <div className="rps-loupe-metric">
                          <span className="rps-loupe-metric-label">Critical Form &amp; Gloss</span>
                          <span
                            className={`rps-loupe-critical ${
                              isHebrewOrAramaic && !isGreekWitnessLanguage(activePixelWitness)
                                ? 'is-hebrew'
                                : 'is-greek'
                            }`}
                          >
                            {activePixelPrimaryWord.orig}
                          </span>
                          <span className="rps-loupe-sub">
                            &ldquo;{activePixelPrimaryWord.gloss}&rdquo;
                            {activePixelPrimaryWord.strongs
                              ? ` · ${activePixelPrimaryWord.strongs}`
                              : ''}
                          </span>
                        </div>
                      </div>

                      {lexiconEntry && (
                        <div className="rps-pixel-lexicon-box" data-testid="rps-pixel-lexicon">
                          <div className="rps-pixel-lexicon-head">
                            <span className="rps-pixel-lexicon-label">
                              {lexiconEntry.language} Lexicon · {lexiconEntry.strongs}
                              {lexiconEntry.partOfSpeech ? ` · ${lexiconEntry.partOfSpeech}` : ''}
                            </span>
                            {onOpenIntermediarySource && (
                              <button
                                type="button"
                                className="rps-source-shortcut-badge"
                                onClick={() => {
                                  void hapticSelection();
                                  onOpenIntermediarySource(
                                    lexiconIsHebrew ? 'hebrew-lexicon' : 'greek-lexicon',
                                  );
                                }}
                                title={`Inspect ${lexiconEntry.language} Lexicon in 3D space`}
                              >
                                <span>Inspect Lexicon</span>
                                <ArrowRight size={10} />
                              </button>
                            )}
                          </div>
                          <div className="rps-pixel-lexicon-short">{lexiconEntry.shortDef}</div>
                          {lexiconEntry.derivation && (
                            <div className="rps-pixel-lexicon-detail">
                              <strong>Root:</strong> {lexiconEntry.derivation}
                            </div>
                          )}
                        </div>
                      )}

                      {activePixelPrimaryWord.letterGuide && (
                        <div className="rps-letter-guide">
                          <strong>How to Spot These Letters:</strong>{' '}
                          {activePixelPrimaryWord.letterGuide}
                        </div>
                      )}

                      <p className="rps-pixel-tap-hint">
                        Tap any glowing outline on the ancient scroll above to inspect neighboring words directly on the manuscript.
                      </p>

                      <button
                        type="button"
                        className="rps-find-uses-btn"
                        style={{ marginTop: 8 }}
                        data-testid="rps-pixel-search-btn"
                        onClick={() => {
                          void hapticLight();
                          const eng =
                            selectedEnglishWord ||
                            pickSearchableEnglishFromGloss(
                              activePixelPrimaryWord.gloss,
                              activePixelPrimaryWord.englishPhraseMatch,
                            );
                          onClickWord({
                            englishWord: eng,
                            originalWord: activePixelPrimaryWord.orig,
                            transliteration: activePixelPrimaryWord.translit || activeWord?.translit,
                            gloss: activePixelPrimaryWord.gloss,
                            strongs: activePixelPrimaryWord.strongs || activeWord?.strongs,
                            sourceVerseRef: verseRef,
                          });
                        }}
                      >
                        <span className="rps-search-action-left">
                          <Search size={13} />
                          <span className="rps-search-action-text">
                            Search &ldquo;{searchDisplayWord || activePixelPrimaryWord.orig}&rdquo; across all 66 books
                          </span>
                        </span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  ) : (
                    <div className="rps-letter-guide" style={{ marginTop: 8 }}>
                      <strong>Verse Region Highlighted:</strong> Tap any word outline on the{' '}
                      {activePixelWitness.manuscriptName} crop above to spotlight its exact pixels.
                    </div>
                  )}

                  {activePixelWitness.imageCredit && (
                    <div className="rps-credit-line">{activePixelWitness.imageCredit}</div>
                  )}
                </div>
              ) : (
                <>
                  {/* Fallback 5A: Curated Exact Folio Highlight Match */}
                  {activeHighlight && activeRegion && activeLoupe && (
                    <div>
                      {primaryExactHighlights.length > 1 && (
                        <div
                          className="rps-folio-tabs no-scrollbar"
                          role="tablist"
                          aria-label="Exact folio witnesses"
                        >
                          {primaryExactHighlights.map((folio, idx) => {
                            const fMs = manuscriptsById.get(folio.manuscriptId);
                            const fBadge = fMs
                              ? getSourcePriorityBadge(
                                  folio.manuscriptId,
                                  fMs.dateDisplay,
                                  fMs.tradition,
                                  idx === 0,
                                )
                              : null;
                            const isSelected = idx === selectedFolioIdx;
                            return (
                              <button
                                key={`${folio.manuscriptId}-${folio.folioLabel}`}
                                type="button"
                                role="tab"
                                aria-selected={isSelected}
                                className={`rps-folio-tab ${isSelected ? 'is-active' : ''} ${
                                  fBadge?.isUltraAncient ? 'is-ultra-ancient' : ''
                                }`}
                                onClick={() => {
                                  void hapticSelection();
                                  setSelectedFolioIdx(idx);
                                }}
                              >
                                <Sparkles size={12} />
                                <span>
                                  {fMs ? `${fMs.siglum} (${fMs.dateDisplay})` : folio.folioLabel}
                                </span>
                                {fBadge?.isUltraAncient && (
                                  <span className="rps-tab-antiquity-tag">{fBadge.shortTag}</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div style={{ marginBottom: 8 }}>
                        {activeHighlightMs && (() => {
                          const hBadge = getSourcePriorityBadge(
                            activeHighlightMs.id,
                            activeHighlightMs.dateDisplay,
                            activeHighlightMs.tradition,
                            selectedFolioIdx === 0,
                          );
                          return hBadge ? (
                            <div className="rps-priority-row">
                              <span
                                className={`rps-oldest-badge is-${hBadge.kind}`}
                                data-testid="rps-oldest-source-badge"
                              >
                                {hBadge.label}
                              </span>
                            </div>
                          ) : null;
                        })()}
                        <div className="rps-witness-title-row">
                          {activeHighlightMs && (
                            <span
                              className="rps-tendril-dot"
                              style={{
                                backgroundColor: getTendrilColorForAge(
                                  activeHighlightMs.ageYears2026,
                                ),
                                boxShadow: `0 0 8px ${getTendrilColorForAge(
                                  activeHighlightMs.ageYears2026,
                                )}`,
                              }}
                            />
                          )}
                          <strong style={{ fontSize: 13.5, color: '#f4ece0' }}>
                            {activeHighlightMs
                              ? `${activeHighlightMs.name} (${activeHighlightMs.siglum})`
                              : activeHighlight.folioLabel}
                          </strong>
                        </div>
                        {activeHighlightMs && (
                          <div className="rps-witness-age-line">
                            {activeHighlightMs.dateDisplay} ·{' '}
                            {formatAgeYears(activeHighlightMs.ageYears2026)} ·{' '}
                            {activeHighlightMs.repository}
                          </div>
                        )}
                        <p className="rps-stage-note" style={{ marginTop: 4 }}>
                          {activeHighlight.scriptDescription}
                        </p>
                      </div>

                      <div className="rps-folio-canvas">
                        <img
                          src={activeFolioImgUrl}
                          alt={activeHighlight.folioLabel}
                          className="rps-folio-canvas-img"
                          onLoad={(e) => handleImageLoad(activeHighlight.imagePath, e)}
                        />
                        <div className="rps-folio-overlay">
                          {activeHighlight.regions.map((region, idx) => {
                            const isActive = region.id === activeRegion.id;
                            return (
                              <button
                                key={region.id}
                                type="button"
                                className={`rps-region-box ${isActive ? 'is-active' : ''}`}
                                style={{
                                  left: `${region.box.x}%`,
                                  top: `${region.box.y}%`,
                                  width: `${region.box.width}%`,
                                  height: `${region.box.height}%`,
                                }}
                                onClick={() => {
                                  void hapticSelection();
                                  setSelectedRegionId(region.id);
                                  setSelectedWordIdx(idx);
                                  setSelectedEnglishWord(null);
                                  setSelectedTokenIndex(null);
                                }}
                                aria-label={`${region.label}: ${region.ancientLetters}`}
                              >
                                <span className="rps-region-tag">{idx + 1}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="rps-loupe-card">
                        <div className="rps-loupe-header">
                          <span className="rps-loupe-title">
                            <ZoomIn size={14} />
                            <span>
                              Magnified Letter Loupe · #{activeRegionIndex + 1} of{' '}
                              {activeHighlight.regions.length}
                            </span>
                          </span>

                          {activeHighlight.regions.length > 1 && (
                            <div className="rps-loupe-nav">
                              <button
                                type="button"
                                className="rps-loupe-nav-btn"
                                onClick={() => handleStepRegion(-1)}
                                aria-label="Previous highlighted region"
                              >
                                <ChevronLeft size={14} />
                              </button>
                              <button
                                type="button"
                                className="rps-loupe-nav-btn"
                                onClick={() => handleStepRegion(1)}
                                aria-label="Next highlighted region"
                              >
                                <ChevronRight size={14} />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="rps-loupe-viewport">
                          <img
                            src={activeFolioImgUrl}
                            alt={`Magnified detail: ${activeRegion.label}`}
                            className="rps-loupe-zoom-img"
                            style={{
                              width: `${activeLoupe.scale * 100}%`,
                              transform: `translate(-${activeLoupe.cx}%, -${activeLoupe.cy}%)`,
                            }}
                          />
                          <div
                            className="rps-loupe-reticle"
                            style={{
                              width: `${activeLoupe.reticleWidthPct}%`,
                              height: `${activeLoupe.reticleHeightPct}%`,
                            }}
                          />
                          <span className="rps-loupe-zoom-badge">
                            {activeLoupe.scale.toFixed(1)}× zoom
                          </span>
                        </div>

                        <div className="rps-loupe-metrics">
                          <div className="rps-loupe-metric">
                            <span className="rps-loupe-metric-label">Ancient Letters</span>
                            <span
                              className={`rps-loupe-ancient ${
                                isHebrewOrAramaic ? 'is-hebrew' : 'is-greek'
                              }`}
                            >
                              {activeRegion.ancientLetters}
                            </span>
                            <span className="rps-loupe-sub">{activeRegion.label}</span>
                          </div>

                          <div className="rps-loupe-metric">
                            <span className="rps-loupe-metric-label">Critical &amp; Gloss</span>
                            <span
                              className={`rps-loupe-critical ${
                                isHebrewOrAramaic ? 'is-hebrew' : 'is-greek'
                              }`}
                            >
                              {activeRegion.originalWord}
                            </span>
                            <span className="rps-loupe-sub">
                              {activeRegion.transliteration} · &ldquo;{activeRegion.englishGloss}&rdquo;
                            </span>
                          </div>
                        </div>

                        <div className="rps-letter-guide">
                          <strong>How to Spot These Letters:</strong> {activeRegion.letterGuide}
                        </div>

                        <button
                          type="button"
                          className="rps-find-uses-btn"
                          style={{ marginTop: 9 }}
                          onClick={() =>
                            activeWord
                              ? triggerWordSearchFromItem(activeWord)
                              : onClickWord({
                                  englishWord: pickSearchableEnglishFromGloss(
                                    activeRegion.englishGloss,
                                    activeRegion.englishPhraseMatch,
                                  ),
                                  originalWord: activeRegion.originalWord,
                                  transliteration: activeRegion.transliteration,
                                  gloss: activeRegion.englishGloss,
                                  sourceVerseRef: verseRef,
                                })
                          }
                        >
                          <span className="rps-search-action-left">
                            <Search size={13} />
                            <span>Search this word across the Bible</span>
                          </span>
                          <ArrowRight size={13} />
                        </button>
                      </div>

                      <div className="rps-credit-line">{activeHighlight.imageCredit}</div>
                    </div>
                  )}

                  {/* Fallback 5B: Actual Hebrew Folio (Leningrad Codex B19A) */}
                  {isOT && resolvedHebrewFolio && hebrewFolioLoupe && (
                    <div
                      className="rps-witness-card"
                      style={{
                        marginTop: activeHighlight ? 14 : 0,
                        borderColor: 'rgba(246, 200, 95, 0.32)',
                      }}
                    >
                      <div className="rps-witness-top">
                        <div>
                          <div className="rps-witness-title-row">
                            <span
                              className="rps-tendril-dot"
                              style={{
                                backgroundColor: getTendrilColorForAge(1018),
                                boxShadow: `0 0 8px ${getTendrilColorForAge(1018)}`,
                              }}
                            />
                            <h4 className="rps-witness-name">
                              Actual Hebrew Folio — {resolvedHebrewFolio.manuscriptName}
                            </h4>
                          </div>
                          <div className="rps-witness-age-line">
                            Folio {resolvedHebrewFolio.folio} ·{' '}
                            {resolvedHebrewFolio.verseRangeLabel} ·{' '}
                            {resolvedHebrewFolio.dateDisplay}
                          </div>
                        </div>
                        <span className="rps-witness-siglum">Hebrew</span>
                      </div>

                      <div className="rps-folio-canvas">
                        <img
                          src={hebrewFolioImgUrl}
                          alt={`${resolvedHebrewFolio.manuscriptName} Folio ${resolvedHebrewFolio.folio} (${verseRef} in Hebrew)`}
                          className="rps-folio-canvas-img"
                          onLoad={(e) => handleImageLoad(resolvedHebrewFolio.imagePath, e)}
                        />
                        <div className="rps-folio-overlay">
                          <div
                            className="rps-region-box is-active"
                            style={{
                              left: `${resolvedHebrewFolio.estimatedBox.x}%`,
                              top: `${resolvedHebrewFolio.estimatedBox.y}%`,
                              width: `${resolvedHebrewFolio.estimatedBox.width}%`,
                              height: `${resolvedHebrewFolio.estimatedBox.height}%`,
                            }}
                          >
                            <span className="rps-region-tag">עב</span>
                          </div>
                        </div>
                      </div>

                      <div className="rps-loupe-card" style={{ marginTop: 4 }}>
                        <div className="rps-loupe-header">
                          <span className="rps-loupe-title">
                            <ZoomIn size={14} />
                            <span>
                              Hebrew Column Loupe · {resolvedHebrewFolio.columnLabel}
                            </span>
                          </span>
                        </div>

                        <div className="rps-loupe-viewport">
                          <img
                            src={hebrewFolioImgUrl}
                            alt={`Zoomed Hebrew column for ${verseRef}`}
                            className="rps-loupe-zoom-img"
                            style={{
                              width: `${hebrewFolioLoupe.scale * 100}%`,
                              transform: `translate(-${hebrewFolioLoupe.cx}%, -${hebrewFolioLoupe.cy}%)`,
                            }}
                          />
                          <div
                            className="rps-loupe-reticle"
                            style={{
                              width: `${hebrewFolioLoupe.reticleWidthPct}%`,
                              height: `${hebrewFolioLoupe.reticleHeightPct}%`,
                            }}
                          />
                          <span className="rps-loupe-zoom-badge">
                            {hebrewFolioLoupe.scale.toFixed(1)}× Hebrew zoom
                          </span>
                        </div>

                        <div className="rps-letter-guide">
                          <strong>Actual Hebrew Scroll Page:</strong> Folio{' '}
                          {resolvedHebrewFolio.folio} (
                          {resolvedHebrewFolio.columnLabel.toLowerCase()}) preserves the Hebrew
                          text of {resolvedHebrewFolio.verseRangeLabel} in{' '}
                          {resolvedHebrewFolio.columns} right-to-left columns with Tiberian vowel
                          marks.
                          {resolvedHebrewFolio.note ? ` ${resolvedHebrewFolio.note}.` : ''}
                        </div>
                      </div>

                      <div className="rps-credit-line">{resolvedHebrewFolio.imageCredit}</div>
                    </div>
                  )}

                  {isOT && !resolvedHebrewFolio && loadingFolioIndex && !activeHighlight && (
                    <div className="rps-loading-pill">Loading Leningrad Codex Hebrew folio…</div>
                  )}

                  {/* Fallback 5B-NT: Actual Greek Folio */}
                  {!isOT && resolvedGreekFolio && greekFolioLoupe && (
                    <div
                      className="rps-witness-card"
                      style={{
                        marginTop: activeHighlight ? 14 : 0,
                        borderColor: 'rgba(94, 194, 230, 0.34)',
                      }}
                    >
                      <div className="rps-witness-top">
                        <div>
                          <div className="rps-witness-title-row">
                            <span
                              className="rps-tendril-dot"
                              style={{
                                backgroundColor: getTendrilColorForAge(
                                  resolvedGreekFolio.ageYears2026 ?? 1676,
                                ),
                                boxShadow: `0 0 8px ${getTendrilColorForAge(
                                  resolvedGreekFolio.ageYears2026 ?? 1676,
                                )}`,
                              }}
                            />
                            <h4 className="rps-witness-name">
                              Actual Greek Folio — {resolvedGreekFolio.manuscriptName}
                            </h4>
                          </div>
                          <div className="rps-witness-age-line">
                            Folio {resolvedGreekFolio.folio} · {resolvedGreekFolio.verseRangeLabel}{' '}
                            · {resolvedGreekFolio.dateDisplay}
                          </div>
                        </div>
                        <span className="rps-witness-siglum">Greek</span>
                      </div>

                      <div className="rps-folio-canvas">
                        <img
                          src={greekFolioImgUrl}
                          alt={`${resolvedGreekFolio.manuscriptName} Folio ${resolvedGreekFolio.folio} (${verseRef} in Greek)`}
                          className="rps-folio-canvas-img"
                          onLoad={(e) => handleImageLoad(resolvedGreekFolio.imagePath, e)}
                        />
                        <div className="rps-folio-overlay">
                          <div
                            className="rps-region-box is-active"
                            style={{
                              left: `${resolvedGreekFolio.estimatedBox.x}%`,
                              top: `${resolvedGreekFolio.estimatedBox.y}%`,
                              width: `${resolvedGreekFolio.estimatedBox.width}%`,
                              height: `${resolvedGreekFolio.estimatedBox.height}%`,
                            }}
                          >
                            <span className="rps-region-tag">ΕΛ</span>
                          </div>
                        </div>
                      </div>

                      <div className="rps-loupe-card" style={{ marginTop: 4 }}>
                        <div className="rps-loupe-header">
                          <span className="rps-loupe-title">
                            <ZoomIn size={14} />
                            <span>Greek Column Loupe · {resolvedGreekFolio.columnLabel}</span>
                          </span>
                        </div>

                        <div className="rps-loupe-viewport">
                          <img
                            src={greekFolioImgUrl}
                            alt={`Zoomed Greek column for ${verseRef}`}
                            className="rps-loupe-zoom-img"
                            style={{
                              width: `${greekFolioLoupe.scale * 100}%`,
                              transform: `translate(-${greekFolioLoupe.cx}%, -${greekFolioLoupe.cy}%)`,
                            }}
                          />
                          <div
                            className="rps-loupe-reticle"
                            style={{
                              width: `${greekFolioLoupe.reticleWidthPct}%`,
                              height: `${greekFolioLoupe.reticleHeightPct}%`,
                            }}
                          />
                          <span className="rps-loupe-zoom-badge">
                            {greekFolioLoupe.scale.toFixed(1)}× Greek zoom
                          </span>
                        </div>

                        <div className="rps-letter-guide">
                          <strong>Actual Greek Codex Page:</strong> Folio{' '}
                          {resolvedGreekFolio.folio} (
                          {resolvedGreekFolio.columnLabel.toLowerCase()}) preserves the unspaced
                          Greek majuscule text of {resolvedGreekFolio.verseRangeLabel}.
                        </div>
                      </div>

                      <div className="rps-credit-line">{resolvedGreekFolio.imageCredit}</div>
                    </div>
                  )}
                </>
              )}

              {/* Concise 1-line note when NO exact page/verse photograph exists for this verse */}
              {!loadingPixels &&
                primaryPixelWitnesses.length === 0 &&
                !activeHighlight &&
                !(isOT && resolvedHebrewFolio) &&
                !(isOT && loadingFolioIndex) &&
                !(!isOT && resolvedGreekFolio) && (
                  <p className="rps-no-exact-photo-note" data-testid="rps-no-exact-photo-note">
                    {omittedInWitnesses.length > 0
                      ? `No 4th-century folio photograph exists for ${verseRef} because the earliest codices omit this passage in the firsthand text.`
                      : `No exact-page folio photograph is cataloged for ${verseRef}—tap any contributing source on the bookshelf below to inspect it in 3D space.`}
                  </p>
                )}

              {/* Exact-match Secondary Translation Pixel Witnesses (when pixel-aligned for this exact verse) */}
              {secondaryPixelWitnesses.length > 0 && (
                <div className="rps-witness-list" style={{ marginTop: 12 }}>
                  <div className="rps-witness-subheading">
                    Exact-Verse Greek Septuagint Witness (LXX)
                  </div>

                  {secondaryPixelWitnesses.map((sw, sIdx) => {
                    const secCrop = computePixelCropViewport(
                      sw,
                      [],
                      'zoomed',
                      imgAspectMap[sw.imagePath],
                    );
                    return (
                      <article
                        key={`sec-pix-${sw.manuscriptId}-${sIdx}`}
                        className="rps-witness-card"
                        style={{ borderColor: 'rgba(94, 194, 230, 0.28)' }}
                      >
                        <div className="rps-witness-top">
                          <div>
                            <div className="rps-witness-title-row">
                              <span
                                className="rps-tendril-dot"
                                style={{
                                  backgroundColor: '#5ec2e6',
                                  boxShadow: '0 0 8px #5ec2e6',
                                }}
                              />
                              <h4 className="rps-witness-name">
                                {sw.manuscriptName} ({sw.siglum})
                              </h4>
                            </div>
                            <div className="rps-witness-age-line">
                              {sw.dateDisplay} · {sw.language} Translation Witness · {sw.folio}
                            </div>
                          </div>
                          <span className="rps-witness-siglum">LXX</span>
                        </div>

                        <div
                          className="rps-pixel-viewport"
                          style={{ aspectRatio: String(secCrop.viewportAspect) }}
                        >
                          <div
                            className="rps-pixel-stage"
                            style={{
                              width: `${(100 / secCrop.cropW) * 100}%`,
                              height: `${(100 / secCrop.cropH) * 100}%`,
                              left: `${(-secCrop.cropX / secCrop.cropW) * 100}%`,
                              top: `${(-secCrop.cropY / secCrop.cropH) * 100}%`,
                            }}
                          >
                            <img
                              src={resolveAssetUrl(sw.imagePath)}
                              alt={`${sw.manuscriptName} ${sw.folio}`}
                              className="rps-pixel-img"
                              onLoad={(e) => handleImageLoad(sw.imagePath, e)}
                            />
                            <div className="rps-pixel-overlay">
                              {sw.words.map((wd, wIdx) => (
                                <div
                                  key={wIdx}
                                  className="rps-pixel-word-box is-matched"
                                  style={{
                                    left: `${wd.pct.x}%`,
                                    top: `${wd.pct.y}%`,
                                    width: `${wd.pct.w}%`,
                                    height: `${wd.pct.h}%`,
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Compact Contributing Sources Bookshelf */}
              <div
                className="rps-bookshelf-wrap"
                data-testid="rps-sources-bookshelf"
                aria-label="Contributing Sources Bookshelf"
              >
                <div className="rps-bookshelf-header">
                  <span className="rps-bookshelf-title">
                    <BookOpen size={12} />
                    <span>Contributing Sources Bookshelf</span>
                  </span>
                  <span className="rps-bookshelf-hint">
                    Tap a book to inspect in 3D space →
                  </span>
                </div>

                <div className="rps-bookshelf-stage">
                  <div
                    className="rps-bookshelf-spines no-scrollbar"
                    role="list"
                    aria-label="Source books contributing to this verse"
                  >
                    {contributingBookshelf.map((src, idx) => {
                      const isExactWitness = exactIntermediaryIdSet.has(src.id);
                      const isUltraAncient = isBookshelfSourceUltraAncient(src);
                      const spineAntiquityLabel =
                        src.id === 'dead-sea-scrolls'
                          ? '★ DSS'
                          : src.id === 'early-papyri' || src.id === 'nt-papyri'
                            ? '★ PAPYRI'
                            : isUltraAncient
                              ? '★ BCE'
                              : idx === 0 && (src.category === 'codex' || src.category === 'corpus')
                                ? '★ OLDEST'
                                : null;
                      return (
                        <button
                          key={src.id}
                          type="button"
                          role="listitem"
                          className={`rps-book-spine${isExactWitness ? ' is-exact-witness' : ''}${
                            isUltraAncient ? ' is-ultra-ancient' : ''
                          }`}
                          data-testid={`rps-bookshelf-spine-${src.id}`}
                          data-source-id={src.id}
                          data-ultra-ancient={isUltraAncient ? 'true' : undefined}
                          style={
                            {
                              '--spine-color': src.spineColor,
                              '--cover-color': src.coverColor,
                              '--accent-color': src.accentColor,
                            } as React.CSSProperties
                          }
                          onClick={() => {
                            void hapticSelection();
                            onOpenIntermediarySource?.(src.id);
                          }}
                          aria-label={`Inspect ${src.title} (${src.dateDisplay}) in 3D space`}
                          title={`${src.title} · ${src.dateDisplay}`}
                        >
                          {spineAntiquityLabel && (
                            <span
                              className="rps-spine-antiquity-badge"
                              data-testid={`rps-spine-antiquity-${src.id}`}
                              aria-hidden="true"
                            >
                              {spineAntiquityLabel}
                            </span>
                          )}
                          <span className="rps-spine-band is-top" aria-hidden="true" />
                          <span className="rps-spine-date">{src.dateDisplay}</span>
                          <span className="rps-spine-title">{src.shortTitle}</span>
                          <span className="rps-spine-band is-bottom" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                  <div className="rps-bookshelf-ledge" aria-hidden="true" />
                </div>
              </div>
            </section>
            <div className="rps-back-arrow-row" aria-hidden="true">
              <span>↓ Raw unspaced scroll script</span>
            </div>

            {/* ================================================================
                LAYER 3: ANCIENT UNSPACED SCROLL SCRIPT
               ================================================================ */}
            <section className="rps-layer" aria-label="Layer 3: Ancient Unspaced Scroll Script">
              <span className="rps-layer-node is-amber">03</span>
              <div className="rps-layer-header">
                <div>
                  <div className="rps-layer-eyebrow">Layer 3 · Raw Scribal Script</div>
                  <h3 className="rps-layer-title">Ancient Unspaced Scroll Script</h3>
                </div>
                <span className="rps-layer-badge">
                  {isHebrewOrAramaic ? 'Unpointed Consonants' : 'SCRIPTIO CONTINUA'}
                </span>
              </div>

              {loadingOriginal && !ancientScriptDisplay ? (
                <div className="rps-loading-pill">Loading ancient script…</div>
              ) : ancientScriptDisplay ? (
                <div
                  className={`rps-script-box ${
                    isHebrewOrAramaic ? 'is-ancient-hebrew' : 'is-ancient-greek'
                  }`}
                >
                  {renderHighlightedScript(
                    ancientScriptDisplay,
                    activeWord?.ancient,
                    isHebrewOrAramaic ? 'hebrew-ancient' : 'greek-ancient',
                    activeAncientRange,
                    [activeWord?.orig],
                  )}
                </div>
              ) : (
                <div className="rps-loading-pill">Ancient unspaced script unavailable.</div>
              )}

              <p className="rps-stage-note">
                {isHebrewOrAramaic
                  ? 'Ancient Hebrew scrolls preserved consonants only—without vowel dots or accents—read right to left.'
                  : 'Early Greek scrolls wrote continuous capital letters with zero spaces between words (scriptio continua).'}
              </p>
            </section>


            <div className="rps-back-arrow-row" aria-hidden="true">
              <span>↓ Pointed &amp; critical edition</span>
            </div>

            {/* ================================================================
                LAYER 4: CONSOLIDATED CRITICAL TEXT & ASSUMPTIONS (BHS / NA28)
               ================================================================ */}
            <section className="rps-layer" aria-label="Layer 4: Critical Text and Key Words">
              <span className="rps-layer-node is-sapphire">04</span>
              <div className="rps-layer-header">
                <div>
                  <div className="rps-layer-eyebrow">Layer 4 · Critical Edition</div>
                  <h3 className="rps-layer-title">Consolidated Text &amp; Assumptions</h3>
                </div>
                {onOpenIntermediarySource ? (
                  <button
                    type="button"
                    className="rps-layer-badge rps-layer-badge-btn"
                    data-testid="rps-shortcut-critical-edition"
                    onClick={() => {
                      void hapticSelection();
                      onOpenIntermediarySource(isOT ? 'bhs' : 'na28');
                    }}
                    title={`Inspect ${isOT ? 'Biblia Hebraica Stuttgartensia (BHS)' : 'Nestle-Aland 28 (NA28)'} in 3D space`}
                  >
                    <span>{isOT ? `BHS (${scriptLanguage})` : 'NA28 / UBS5'}</span>
                    <ArrowRight size={10} />
                  </button>
                ) : (
                  <span className="rps-layer-badge">
                    {isOT ? `BHS (${scriptLanguage})` : 'NA28 / UBS5'}
                  </span>
                )}
              </div>

              {loadingOriginal && !criticalTextDisplay ? (
                <div className="rps-loading-pill">Loading critical {scriptLanguage} text…</div>
              ) : criticalTextDisplay ? (
                <div className={`rps-script-box ${isHebrewOrAramaic ? 'is-hebrew' : 'is-greek'}`}>
                  {renderHighlightedScript(
                    criticalTextDisplay,
                    activeWord?.orig,
                    isHebrewOrAramaic ? 'hebrew-pointed' : 'greek-accented',
                    activeCriticalRange,
                    [activeWord?.ancient],
                  )}
                </div>
              ) : (
                <div className="rps-loading-pill">Critical text unavailable for this verse.</div>
              )}

              {hasAssumption && assumptionSummary && (
                <div className="rps-assumption-callout" role="note">
                  <AlertTriangle size={15} className="rps-assumption-icon" />
                  <div>
                    <strong>Textual Choice / Scholarly Assumption:</strong> {assumptionSummary}
                    {curatedProvenance &&
                      curatedProvenance.consolidatedSolution.assumptionsRequired.length > 1 && (
                        <ul className="rps-assumption-list">
                          {curatedProvenance.consolidatedSolution.assumptionsRequired
                            .slice(0, 2)
                            .map((a, idx) => (
                              <li key={idx}>{a}</li>
                            ))}
                        </ul>
                      )}
                  </div>
                </div>
              )}

              {!hasAssumption && chapterMeta?.hasTextualVariantNote && chapterMeta.note && (
                <p className="rps-stage-note">{chapterMeta.note}</p>
              )}

              {/* Interactive Original Key Word Chips */}
              {keyWordItems.length > 0 && (
                <div className="rps-keyword-section">
                  <div className="rps-keyword-label-row">
                    <span>
                      {activeHighlight
                        ? 'Scroll-Identified Key Words'
                        : `Original ${scriptLanguage} Key Words`}
                    </span>
                    {!activeHighlight && (originalVerse?.words.length ?? 0) > 12 && (
                      <button
                        type="button"
                        className="rps-mini-toggle-btn"
                        onClick={() => setShowAllWords((prev) => !prev)}
                      >
                        {showAllWords
                          ? 'Show fewer'
                          : `All ${originalVerse?.words.length} words`}
                      </button>
                    )}
                  </div>

                  <div className="rps-keyword-chips" role="group" aria-label="Original key words">
                    {keyWordItems.map((item, idx) => {
                      const isActive = activeWord?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`rps-word-chip ${isActive ? 'is-active' : ''}`}
                          onClick={() => handleSelectWordChip(item, idx)}
                          aria-pressed={isActive}
                        >
                          {item.regionNumber !== undefined && (
                            <span className="rps-chip-num">{item.regionNumber}</span>
                          )}
                          <span
                            className={`rps-chip-orig ${
                              isHebrewOrAramaic ? 'is-hebrew' : 'is-greek'
                            }`}
                          >
                            {item.orig}
                          </span>
                          <span className="rps-chip-meta">
                            <span className="rps-chip-translit">{item.translit}</span>
                            <span className="rps-chip-gloss">&ldquo;{item.gloss}&rdquo;</span>
                          </span>
                          {item.strongs && (
                            <span className="rps-chip-strongs">{item.strongs}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {activeWord && (
                    <div className="rps-active-word-panel">
                      <div className="rps-active-word-row">
                        <div className="rps-active-word-main">
                          <span
                            className={`rps-active-orig-lg ${
                              isHebrewOrAramaic ? 'is-hebrew' : 'is-greek'
                            }`}
                          >
                            {activeWord.orig}
                          </span>
                          <span className="rps-active-translit">
                            {activeWord.translit} · &ldquo;{activeWord.gloss}&rdquo;
                          </span>
                        </div>
                        {activeWord.strongs && (
                          <span className="rps-chip-strongs">{activeWord.strongs}</span>
                        )}
                      </div>

                      <button
                        type="button"
                        className="rps-find-uses-btn"
                        onClick={() => triggerWordSearchFromItem(activeWord)}
                      >
                        <span className="rps-search-action-left">
                          <Search size={13} />
                          <span>Find all uses in Bible</span>
                        </span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>


            <div className="rps-back-arrow-row" aria-hidden="true">
              <span>↓ 500-year English translation propagation</span>
            </div>

            {/* ================================================================
                LAYER 5 (BOTTOM): ENGLISH BIBLE TRANSLATION PROPAGATION
               ================================================================ */}
            <section
              className="rps-layer"
              aria-label="Layer 5: English Bible Translation Propagation"
              data-testid="rps-layer-5"
            >
              <span className="rps-layer-node">05</span>
              <div className="rps-layer-header">
                <div>
                  <div className="rps-layer-eyebrow">Layer 5 · 1526 → Today</div>
                  <h3 className="rps-layer-title">English Bible Translation Propagation</h3>
                </div>
                <span className="rps-layer-badge">
                  {historicalExamples.length > 0
                    ? `${historicalExamples.length + (primaryEnglishDisplay ? 1 : 0)} Editions`
                    : '500-Year Chain'}
                </span>
              </div>

              <div
                className="rps-hist-chain-pills no-scrollbar"
                role="list"
                aria-label="Chronological English Bible chain"
              >
                {historicalExamples.map((ex, idx) => (
                  <React.Fragment key={ex.id}>
                    {idx > 0 && (
                      <span className="rps-lineage-arrow" aria-hidden="true">
                        →
                      </span>
                    )}
                    <span className="rps-hist-pill" role="listitem">
                      <span className="rps-hist-pill-year">{ex.year}</span>
                      <span>{ex.shortName}</span>
                    </span>
                  </React.Fragment>
                ))}
                {curatedProvenance?.esvText && !isEsvLive && (
                  <>
                    {historicalExamples.length > 0 && (
                      <span className="rps-lineage-arrow" aria-hidden="true">
                        →
                      </span>
                    )}
                    <span className="rps-hist-pill" role="listitem">
                      <span className="rps-hist-pill-year">2001</span>
                      <span>ESV</span>
                    </span>
                  </>
                )}
                {primaryEnglishDisplay && (
                  <>
                    {(historicalExamples.length > 0 || (curatedProvenance?.esvText && !isEsvLive)) && (
                      <span className="rps-lineage-arrow" aria-hidden="true">
                        →
                      </span>
                    )}
                    <span className="rps-hist-pill is-modern" role="listitem">
                      <span className="rps-hist-pill-year">
                        {isEsvLive
                          ? '2001'
                          : translationId.toLowerCase() === 'web'
                            ? '2000'
                            : '2023'}
                      </span>
                      <span>{translationShortLabel}</span>
                    </span>
                  </>
                )}
              </div>

              {loadingHistorical && historicalExamples.length === 0 ? (
                <div className="rps-loading-pill">
                  Loading earlier English translations for {verseRef}…
                </div>
              ) : (
                <div className="rps-hist-cascade" data-testid="rps-historical-propagation">
                  {historicalExamples.map((ex) => {
                    const curatedMatch = curatedEffortsChronological.find(
                      (eff) =>
                        eff.year === ex.year ||
                        eff.version.toLowerCase().includes(ex.id.toLowerCase()),
                    );
                    return (
                      <article
                        key={ex.id}
                        className="rps-hist-card"
                        data-testid={`rps-hist-card-${ex.id}`}
                      >
                        <div className="rps-hist-card-head">
                          <div className="rps-hist-name-group">
                            <span className="rps-hist-year">{ex.year}</span>
                            <span className="rps-hist-name">{ex.name}</span>
                          </div>
                          <span className="rps-hist-badge">{ex.license}</span>
                        </div>
                        <p className="rps-hist-quote">
                          &ldquo;{renderHighlightedHistoricalVerse(ex.text, historicalHighlightTerms)}&rdquo;
                        </p>
                        <p className="rps-hist-era">
                          {curatedMatch?.textualChoiceNote || ex.eraNote}
                        </p>
                      </article>
                    );
                  })}

                  {curatedProvenance?.esvText && !isEsvLive && (
                    <article className="rps-hist-card" data-testid="rps-hist-card-esv">
                      <div className="rps-hist-card-head">
                        <div className="rps-hist-name-group">
                          <span className="rps-hist-year">2001</span>
                          <span className="rps-hist-name">English Standard Version (ESV)</span>
                        </div>
                        <span className="rps-hist-badge">Curated Note</span>
                      </div>
                      <p className="rps-hist-quote">
                        &ldquo;
                        {renderHighlightedHistoricalVerse(
                          curatedProvenance.esvText,
                          historicalHighlightTerms,
                        )}
                        &rdquo;
                      </p>
                      <p className="rps-hist-era">
                        {curatedProvenance.esvResult.renderingNote}
                      </p>
                    </article>
                  )}

                  {primaryEnglishDisplay && (
                    <article className="rps-hist-card is-modern" data-testid="rps-hist-card-modern">
                      <div className="rps-hist-card-head">
                        <div className="rps-hist-name-group">
                          <span className="rps-hist-year">
                            {isEsvLive
                              ? '2001'
                              : translationId.toLowerCase() === 'web'
                                ? '2000'
                                : '2023'}
                          </span>
                          <span className="rps-hist-name">
                            {isEsvLive
                              ? 'English Standard Version (ESV) (Live)'
                              : isEsvFallback
                                ? 'Berean Standard Bible (BSB) (ESV Fallback)'
                                : `${translationMeta?.name || translationShortLabel} (Current)`}
                          </span>
                        </div>
                        <span className="rps-hist-badge">{translationShortLabel}</span>
                      </div>
                      <p className="rps-hist-quote">
                        &ldquo;
                        {renderHighlightedHistoricalVerse(
                          primaryEnglishDisplay,
                          historicalHighlightTerms,
                        )}
                        &rdquo;
                      </p>
                      <p className="rps-hist-era">
                        {isOT
                          ? 'Modern critical Hebrew edition integrating Dead Sea Scrolls & Leningrad Codex B19A.'
                          : 'Modern critical Greek edition anchored on early Egyptian papyri & 4th-century uncial codices.'}
                      </p>
                    </article>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Tap-to-Zoom Fullscreen Qumran Scroll Photograph Lightbox */}
      {qumranLightbox && qumranLightbox.manuscript.imagePath && (
        <div
          className="rps-qumran-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Full photograph of ${qumranLightbox.manuscript.name}`}
          data-testid="rps-qumran-lightbox"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              void hapticLight();
              setQumranLightbox(null);
              setQumranLightboxZoomed(false);
            }
          }}
        >
          <div className="rps-qumran-lightbox-panel">
            <div className="rps-qumran-lightbox-head">
              <div className="rps-qumran-lightbox-titles">
                <span className="rps-earliest-kicker">
                  <Sparkles size={11} />
                  <span>
                    ★ Qumran · {qumranLightbox.caveLabel} · {qumranLightbox.manuscript.dateDisplay}
                  </span>
                </span>
                <h4 className="rps-qumran-lightbox-name">
                  {qumranLightbox.manuscript.name}
                  {qumranLightbox.manuscript.siglum &&
                  !qumranLightbox.manuscript.name.includes(qumranLightbox.manuscript.siglum)
                    ? ` (${qumranLightbox.manuscript.siglum})`
                    : ''}
                </h4>
              </div>
              <div className="rps-qumran-lightbox-controls">
                <button
                  type="button"
                  className={`rps-qumran-lb-zoom-btn ${qumranLightboxZoomed ? 'is-active' : ''}`}
                  data-testid="rps-qumran-lightbox-zoom-toggle"
                  onClick={() => {
                    void hapticSelection();
                    setQumranLightboxZoomed((prev) => !prev);
                  }}
                >
                  <ZoomIn size={13} />
                  <span>{qumranLightboxZoomed ? 'Fit' : '2× Zoom'}</span>
                </button>
                <button
                  type="button"
                  className="rps-close-btn"
                  data-testid="rps-qumran-lightbox-close"
                  onClick={() => {
                    void hapticLight();
                    setQumranLightbox(null);
                    setQumranLightboxZoomed(false);
                  }}
                  aria-label="Close Qumran photograph viewer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div
              className={`rps-qumran-lightbox-stage ${qumranLightboxZoomed ? 'is-zoomed' : ''}`}
              onClick={() => {
                void hapticSelection();
                setQumranLightboxZoomed((prev) => !prev);
              }}
            >
              <img
                src={resolveAssetUrl(qumranLightbox.manuscript.imagePath)}
                alt={`${qumranLightbox.manuscript.name} (${qumranLightbox.manuscript.siglum}) full photograph`}
                className="rps-qumran-lightbox-img"
              />
            </div>

            <div className="rps-qumran-lightbox-foot">
              <p className="rps-qumran-photo-caption">
                <strong>{qumranLightbox.manuscript.siglum || qumranLightbox.manuscript.name}:</strong>{' '}
                {qumranLightbox.coverageLabel
                  ? `Attests ${book.name} ${qumranLightbox.coverageLabel}. `
                  : ''}
                {qumranLightbox.manuscript.repository}
              </p>
              {qumranLightbox.manuscript.imageCredit && (
                <div className="rps-qumran-photo-credit">
                  {qumranLightbox.manuscript.imageCredit}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReverseProvenanceSheet;
