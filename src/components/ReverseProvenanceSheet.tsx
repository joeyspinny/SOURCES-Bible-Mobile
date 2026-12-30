import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Maximize2,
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
import { getTextualCriticismInsight } from '../data/textualCriticismInsights';
import { getWordInsights } from '../data/wordInsights';
import { useBibleManifest, useBookText, useOriginalBookText } from '../hooks/useBibleText';
import { assetUrl } from '../utils/assetUrl';
import { getModalPortalRoot } from '../utils/portalRoot';
import {
  resolveGreekFolioForVerse,
  resolveHebrewFolioForVerse,
  useFolioIndex,
} from '../hooks/useFolioIndex';
import {
  findBestMatchingWordIndices,
  resolveSplitWordIndices,
  useVersePixels,
  type PixelBox,
  type PixelLookupQuery,
  type PixelWitnessEntry,
  type PixelWordEntry,
} from '../hooks/usePixelLookup';
import { useLexiconEntry, normalizeStrongs } from '../hooks/useLexicon';
import { useHistoricalVerseExamples } from '../hooks/useHistoricalTranslations';
import type { SupportedCodexId } from '../hooks/useCodexFolioData';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { getPlaytestVoterUid, OPS_WORKER_URL } from '../utils/dailyGamesApi';
import { getContributorName } from '../utils/campaignApi';
import { trackEngagementEvent } from '../utils/authEngagementApi';
import {
  DEFAULT_OPS_CACHE_TTL_MS,
  OPS_CACHE_PREFIXES,
  getOrFetchCached,
  invalidateValidationAndCampaignCaches,
} from '../utils/opsCache';
import {
  extractQumranCaveLabel,
  formatManuscriptCoverageForBook,
  getEarliestAttestingManuscriptsForVerse,
  getManuscriptMidYear,
  isDeadSeaScrollSource,
  isGreekWitnessLanguage,
  isPreDssHebrewSource,
  isQumranManuscript,
  isUltraAncientSource,
  sortBookshelfSourcesOldestFirst,
  sortExactHighlightsOldestFirst,
  sortPixelWitnessesOldestFirst,
} from '../utils/sourcePriority';
import { getCollectionForManuscript, getTraditionLabel } from '../constants/traditions';
import '../styles/reverseStack.css';
import '../styles/reverseProvenance.css';

type UserWordVerdict = 'yes' | 'down' | 'fix';
type WordBoxVisualState = 'confirmed' | 'user-validated' | 'proposed' | 'flagged' | 'ai';

interface WordValidationRecord {
  wordKey: string;
  manuscriptId: string;
  wordIdx: number;
  status: string;
  displayState?: string;
  validatedBy?: string | null;
  yesVotes?: number;
  noVotes?: number;
  flagged?: boolean;
  userVerdict?: UserWordVerdict | null;
  userProposedBoxPct?: PixelBox | null;
  aiBoxPct: PixelBox | null;
  validatedBoxPct: PixelBox | null;
  latestProposalBoxPct?: PixelBox | null;
  displayBoxPct?: PixelBox | null;
  effectiveBoxPct: PixelBox | null;
  proposedByName?: string | null;
  proposedByUid?: string | null;
  confirmedByNames?: string[];
  needsSecondWitness?: boolean;
}

interface LocalViewerVote {
  verdict: UserWordVerdict;
  proposedBoxPct?: PixelBox | null;
  boxPct?: PixelBox | null;
  xpEarned: number;
  updatedAt?: number;
}

const USER_VOTES_STORAGE_KEY = 'sources_word_user_votes_v1';
const LEGACY_VIEWER_VOTES_STORAGE_KEY = 'scrollseek_viewer_voted_v1';
const VOTER_UID_STORAGE_KEY = 'scrollseek_voter_uid_v1';
const EXPEDITION_XP_STORAGE_KEY = 'scrollseek_expedition_xp';

function getScrollSeekVoterUid(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'voter_anon_ssr';
  }
  try {
    const existing = window.localStorage.getItem(VOTER_UID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const fallback = getPlaytestVoterUid();
    const uid =
      fallback && fallback !== 'voter_anon_ssr'
        ? fallback
        : typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `voter_${crypto.randomUUID()}`
          : `voter_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VOTER_UID_STORAGE_KEY, uid);
    return uid;
  } catch {
    return getPlaytestVoterUid();
  }
}

function clampViewerBoxPct(box: PixelBox): PixelBox {
  const w = Math.max(0.8, Math.min(96, Number(box.w) || 4));
  const h = Math.max(0.8, Math.min(96, Number(box.h) || 2.5));
  const x = Math.max(0, Math.min(100 - w, Number(box.x) || 0));
  const y = Math.max(0, Math.min(100 - h, Number(box.y) || 0));
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    w: Math.round(w * 100) / 100,
    h: Math.round(h * 100) / 100,
  };
}

function readStoredViewerVotes(): Record<string, LocalViewerVote> {
  if (typeof window === 'undefined') return {};
  try {
    const raw =
      window.localStorage.getItem(USER_VOTES_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_VIEWER_VOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalViewerVote>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function resolveWordBoxVisualState(
  record: WordValidationRecord | null,
  localVote: LocalViewerVote | null,
  myVoterUid: string,
  wordMeta?: { status?: string; alignerMethod?: string; precision?: string },
): {
  state: WordBoxVisualState;
  stateClass: string;
  badgeLabel: string;
  userVerdict: UserWordVerdict | null;
  isConfirmed: boolean;
  isFlagged: boolean;
  isForeignProposal: boolean;
  proposedByName: string | null;
} {
  const isServerConfirmed = Boolean(
    (record?.status === 'validated' || record?.displayState === 'validated') &&
      (!record.validatedBy ||
        record.validatedBy === 'super_user' ||
        record.validatedBy === 'community_consensus'),
  );
  const isServerProposed = Boolean(
    record && (record.status === 'proposed' || record.displayState === 'proposed'),
  );
  const isOwnProposal = Boolean(
    isServerProposed && record?.proposedByUid && record.proposedByUid === myVoterUid,
  );
  const isForeignProposal = Boolean(isServerProposed && !isOwnProposal);

  const userVerdict: UserWordVerdict | null =
    localVote?.verdict ??
    (record?.userVerdict === 'yes' || record?.userVerdict === 'down' || record?.userVerdict === 'fix'
      ? record.userVerdict
      : null);

  const proposerName = record?.proposedByName?.trim() || null;

  if (isServerConfirmed || (isForeignProposal && userVerdict === 'yes')) {
    const names = Array.isArray(record?.confirmedByNames)
      ? record.confirmedByNames.filter(Boolean)
      : [];
    const badgeLabel =
      names.length > 0
        ? `✓ Confirmed by ${names.join(' & ')}`
        : isForeignProposal && userVerdict === 'yes' && proposerName
          ? `✓ Confirmed (${proposerName} & ${getContributorName()})`
          : '✓ Confirmed';
    return {
      state: 'confirmed',
      stateClass: 'is-box-confirmed',
      badgeLabel,
      userVerdict,
      isConfirmed: true,
      isFlagged: false,
      isForeignProposal: false,
      proposedByName: proposerName,
    };
  }

  if (userVerdict === 'fix' || isOwnProposal) {
    return {
      state: 'user-validated',
      stateClass: 'is-box-user-validated',
      badgeLabel: 'Validated by you · Awaiting 2nd witness',
      userVerdict,
      isConfirmed: false,
      isFlagged: false,
      isForeignProposal: false,
      proposedByName: proposerName,
    };
  }

  if (userVerdict === 'down') {
    return {
      state: 'flagged',
      stateClass: 'is-box-flagged',
      badgeLabel: 'Flagged',
      userVerdict,
      isConfirmed: false,
      isFlagged: true,
      isForeignProposal: false,
      proposedByName: proposerName,
    };
  }

  if (isForeignProposal) {
    const labelName = proposerName || 'a fellow steward';
    return {
      state: 'proposed',
      stateClass: 'is-box-proposed',
      badgeLabel: `Proposed by ${labelName} · Confirm as 2nd witness?`,
      userVerdict,
      isConfirmed: false,
      isFlagged: false,
      isForeignProposal: true,
      proposedByName: labelName,
    };
  }

  if (userVerdict === 'yes') {
    const awaiting = Boolean(
      record?.needsSecondWitness ||
        record?.status === 'pending_consensus' ||
        Number(record?.yesVotes || 0) === 1,
    );
    return {
      state: 'user-validated',
      stateClass: 'is-box-user-validated',
      badgeLabel: awaiting ? 'Validated by you · Awaiting 2nd witness' : 'Validated by you',
      userVerdict,
      isConfirmed: false,
      isFlagged: false,
      isForeignProposal: false,
      proposedByName: proposerName,
    };
  }

  const isFlagged = Boolean(
    record?.flagged || record?.displayState === 'flagged' || Number(record?.noVotes || 0) > 0,
  );
  if (isFlagged) {
    return {
      state: 'flagged',
      stateClass: 'is-box-flagged',
      badgeLabel: 'Flagged',
      userVerdict,
      isConfirmed: false,
      isFlagged: true,
      isForeignProposal: false,
      proposedByName: proposerName,
    };
  }

  if (wordMeta?.status === 'needs_review') {
    return {
      state: 'flagged',
      stateClass: 'is-box-flagged',
      badgeLabel: 'Needs review',
      userVerdict,
      isConfirmed: false,
      isFlagged: true,
      isForeignProposal: false,
      proposedByName: proposerName,
    };
  }

  const isKrakenCtc =
    wordMeta?.alignerMethod === 'kraken_ctc_wfst_v1' ||
    wordMeta?.precision === 'kraken-ctc-verified';

  return {
    state: 'ai',
    stateClass: 'is-box-ai',
    badgeLabel:
      Number(record?.yesVotes || 0) === 1
        ? '1 witness · Needs 2nd'
        : isKrakenCtc
          ? 'Kraken CTC'
          : 'Gemini labeled',
    userVerdict,
    isConfirmed: false,
    isFlagged: false,
    isForeignProposal: false,
    proposedByName: proposerName,
  };
}

function incrementExpeditionXp(delta: number): void {
  if (!delta || typeof window === 'undefined') return;
  try {
    const prev = Number(window.localStorage.getItem(EXPEDITION_XP_STORAGE_KEY) || '0');
    const safePrev = Number.isFinite(prev) ? prev : 0;
    window.localStorage.setItem(EXPEDITION_XP_STORAGE_KEY, String(safePrev + delta));
  } catch {
    // ignore storage errors
  }
}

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
  initialManuscriptId?: string | null;
  initialWordIndex?: number | null;
  initialWordText?: string | null;
  autoHighlightReview?: boolean;
  onClose: () => void;
  onZoomOutToScroll?: () => void;
  onClickWord: (query: WordSearchQuery) => void;
  onOpenIntermediarySource?: (sourceId: string) => void;
  onOpenCodexFolio?: (params: {
    codexId: SupportedCodexId;
    folio: string;
    verseRef: string;
    wordIndex?: number;
  }) => void;
  codexReaderOpen?: boolean;
  onBeforeFirstFix?: (proceed: () => void) => void;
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
  wordOrdinal?: number;
}

type MatchMode = 'hebrew-ancient' | 'hebrew-pointed' | 'greek-ancient' | 'greek-accented';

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

const GREEK_CHAR_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;

const UNCIAL_GREEK_MANUSCRIPT_IDS = new Set([
  'codex-sinaiticus',
  'codex-vaticanus',
  'codex-alexandrinus',
  'codex-bezae',
  'codex-washingtonianus',
  'p1',
  'p9',
  'p13',
  'p46',
  'p52',
  'p66',
  'p72',
  'p75',
  'p-fouad-266',
]);

const NON_GREEK_CODEX_IDS = new Set([
  'codex-amiatinus',
  'codex-ambrosianus-syriac',
]);

export function isUncialGreekManuscript(manuscriptId?: string, language?: string): boolean {
  if (!manuscriptId) return false;
  const id = manuscriptId.trim().toLowerCase();
  if (!id || NON_GREEK_CODEX_IDS.has(id)) return false;
  if (language && !/greek/i.test(language)) return false;
  return UNCIAL_GREEK_MANUSCRIPT_IDS.has(id) || /^(codex-|p\d|p-)/i.test(id);
}

export function formatManuscriptWordScript(
  text: string,
  manuscriptId?: string,
  language?: string,
): string {
  if (!text) return text;
  const hasGreek = GREEK_CHAR_RE.test(text);
  const isGreekLang = Boolean(language && /greek/i.test(language));
  if (!hasGreek && !isGreekLang) return text;
  if (!isUncialGreekManuscript(manuscriptId, language ?? (hasGreek ? 'Greek' : undefined))) {
    return text;
  }
  if (!hasGreek) return text;
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/ς/g, 'Σ');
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

const EXTENDED_ENGLISH_ALIASES: Record<string, string[]> = {
  ...ENGLISH_TOKEN_ALIASES,
  never: ['not', 'no'],
  betray: ['treacherous', 'treacherously', 'traitor', 'deal'],
  betrayed: ['treacherous', 'treacherously', 'traitor', 'deal'],
  betraying: ['treacherous', 'treacherously', 'traitor', 'deal'],
  finish: ['finishing', 'complete', 'completing'],
  finished: ['finishing', 'complete', 'completing'],
  behold: ['lo', 'see', 'look', 'here'],
  sorrow: ['woe', 'grief', 'affliction'],
  unto: ['to', 'for', 'toward'],
  shall: ['will'],
  darling: ['friend', 'beloved', 'love'],
  streaming: ['descended', 'descend', 'go', 'flow'],
  lamp: ['lamp', 'light'],
  path: ['pathway', 'path', 'way'],
  feet: ['foot', 'feet'],
};

function extractAllEnglishTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 1);
}

function stemEnglishSimple(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length <= 3) return w;
  for (const suffix of ['ingly', 'edly', 'ing', 'ies', 'ied', 'ers', 'est', 'ed', 'es', 'ly', 'er', 's', 'e']) {
    if (w.length > suffix.length + 2 && w.endsWith(suffix)) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  return w;
}

function doesTokenMatchItem(cleanLower: string, item: KeyWordBridgeItem): boolean {
  if (!cleanLower || cleanLower.length < 2 || ENGLISH_STOP_WORDS.has(cleanLower)) return false;
  const candidateTokens = new Set<string>([
    ...extractEnglishKeywordTokens(item.englishPhraseMatch ?? ''),
    ...extractEnglishKeywordTokens(item.gloss),
  ]);
  if (candidateTokens.has(cleanLower)) return true;
  const aliases = EXTENDED_ENGLISH_ALIASES[cleanLower];
  if (aliases && aliases.some((a) => candidateTokens.has(a))) return true;
  const stem = stemEnglishSimple(cleanLower);
  for (const c of candidateTokens) {
    if (stem.length >= 3 && stemEnglishSimple(c) === stem) return true;
    if (
      cleanLower.length >= 4 &&
      c.length >= 4 &&
      (c.startsWith(cleanLower.slice(0, 4)) || cleanLower.startsWith(c.slice(0, 4)))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Maps EVERY alphabetical English word token to a valid index in `allKeyWordItems`
 * (Priority 1: exact gloss / alias / stem match breaking ties by proportional word position;
 *  Priority 2: fuzzy prefix / translit root / nearest proportional neighbor fallback).
 */
function resolveEnglishWordLinkIndex(
  cleanLower: string,
  engWordIdx: number,
  totalEngWords: number,
  items: KeyWordBridgeItem[],
): number | null {
  if (items.length === 0) return null;
  if (items.length === 1) return 0;

  const proportionalIdx = Math.max(
    0,
    Math.min(
      items.length - 1,
      Math.round((engWordIdx / Math.max(1, totalEngWords - 1)) * (items.length - 1)),
    ),
  );

  if (!cleanLower) return proportionalIdx;

  const isStopOrShort = cleanLower.length < 2 || ENGLISH_STOP_WORDS.has(cleanLower);
  const aliases = EXTENDED_ENGLISH_ALIASES[cleanLower] ?? [];
  const cleanStem = stemEnglishSimple(cleanLower);

  let bestIdx = -1;
  let bestScore = 0;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const allTokens = new Set<string>([
      ...extractAllEnglishTokens(item.englishPhraseMatch ?? ''),
      ...extractAllEnglishTokens(item.gloss),
    ]);
    const translitTokens = extractAllEnglishTokens(item.translit ?? '');

    let baseScore = 0;

    if (allTokens.has(cleanLower)) {
      baseScore = isStopOrShort ? 78 : 100;
    } else if (aliases.some((a) => allTokens.has(a))) {
      baseScore = 92;
    } else if (!isStopOrShort) {
      for (const c of allTokens) {
        if (c.length < 3) continue;
        if (cleanStem.length >= 3 && stemEnglishSimple(c) === cleanStem) {
          baseScore = Math.max(baseScore, 88);
        } else if (
          cleanLower.length >= 4 &&
          c.length >= 4 &&
          (c.startsWith(cleanLower.slice(0, 4)) || cleanLower.startsWith(c.slice(0, 4)))
        ) {
          baseScore = Math.max(baseScore, 80);
        } else if (
          cleanLower.length >= 3 &&
          c.length >= 3 &&
          c.slice(0, 3) === cleanLower.slice(0, 3)
        ) {
          baseScore = Math.max(baseScore, 56);
        }
      }
      if (baseScore === 0 && cleanLower.length >= 3) {
        for (const t of translitTokens) {
          if (t.length >= 3 && t.slice(0, 3) === cleanLower.slice(0, 3)) {
            baseScore = Math.max(baseScore, 54);
          }
        }
      }
    }

    if (baseScore > 0) {
      const distPenalty = Math.abs(i - proportionalIdx) * 1.75;
      const effective = baseScore - distPenalty;
      if (effective > bestScore) {
        bestScore = effective;
        bestIdx = i;
      }
    }
  }

  return bestIdx >= 0 ? bestIdx : proportionalIdx;
}

function normalizeStrongsKey(s?: string | null): string {
  const m = String(s || '')
    .trim()
    .toUpperCase()
    .match(/^([GH])0*(\d+)$/);
  return m ? `${m[1]}${Number(m[2])}` : '';
}

function stripDatesFromText(text?: string | null): string {
  if (!text) return '';
  return text
    .replace(/\(\s*(?:c\.\s*)?(?:\d+(?:st|nd|rd|th)?\s*(?:c\.|century)?|\d{1,4})(?:\s*[-–—]\s*(?:\d+(?:st|nd|rd|th)?\s*(?:c\.|century)?|\d{1,4}))?\s*(?:BCE|CE)\s*\)/gi, '')
    .replace(/(?:^|[·•,;]\s*|\s+)(?:c\.\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?\s*(?:BCE|CE)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s·—–-]+|[\s·—–-]+$/g, '')
    .trim();
}

function formatSlideTitle(name: string, siglum?: string): string {
  const cleaned = stripDatesFromText(name).trim();
  if (!siglum) return cleaned;
  const cleanSiglum = stripDatesFromText(siglum).split(/\s*\(/)[0].trim();
  if (cleanSiglum && !cleaned.includes(cleanSiglum)) {
    return `${cleaned} (${cleanSiglum})`;
  }
  return cleaned;
}

function formatConciseFolioLabel(
  rawFolio?: string | null,
  column?: number,
  manuscriptName?: string,
): string | null {
  const raw = stripDatesFromText(rawFolio);
  if (!raw || raw === '—' || raw === '-') return null;

  const folMatch = raw.match(/\b(fol\.?\s*\d+[rv]?)\b/i);
  if (folMatch) return folMatch[1];

  if (/sense-line/i.test(raw)) return 'Sense-line Uncial';

  let cleaned = raw;
  if (manuscriptName) {
    const baseName = stripDatesFromText(manuscriptName).replace(/\s*\([^)]*\)\s*/g, '').trim();
    if (baseName && cleaned.toLowerCase().startsWith(baseName.toLowerCase())) {
      cleaned = cleaned.slice(baseName.length).replace(/^[\s·—–-]+/, '').trim();
    }
  }

  let label = cleaned;
  if (/^\d+[rv]?$/i.test(cleaned)) {
    label = `Folio ${cleaned}`;
  } else if (/^p\.?\s*\d+$/i.test(cleaned)) {
    label = cleaned.replace(/^p\.?\s*/i, 'p. ');
  }

  if (column && !/col\.?\s*\d+/i.test(label)) {
    label = `${label} · Col. ${column}`;
  }
  return label;
}

type CarouselSlide =
  | {
      kind: 'qumran-photo';
      key: string;
      manuscriptId: string;
      midYear: number;
      title: string;
      dateDisplay: string;
      folioLabel: string | null;
      imagePath: string;
      manuscript: Manuscript;
      caveLabel: string | null;
      coverageLabel: string | null;
      olderThanName: string | null;
      targetSourceId: string;
      imageCredit?: string;
    }
  | {
      kind: 'pixel';
      key: string;
      manuscriptId: string;
      midYear: number;
      title: string;
      dateDisplay: string;
      folioLabel: string | null;
      witness: PixelWitnessEntry;
      isSecondaryLxx?: boolean;
    }
  | {
      kind: 'curated-folio';
      key: string;
      manuscriptId: string;
      midYear: number;
      title: string;
      dateDisplay: string;
      folioLabel: string | null;
      highlight: ExactFolioHighlight;
    }
  | {
      kind: 'estimated-folio';
      key: string;
      manuscriptId: string;
      midYear: number;
      title: string;
      dateDisplay: string;
      folioLabel: string | null;
      rawFolio?: string | null;
      imagePath: string;
      estimatedBox: { x: number; y: number; width: number; height: number };
      guideText: string;
      altText: string;
      zoomAltText: string;
      imageCredit?: string;
    };

function isSupportedCodexId(id?: string | null): id is SupportedCodexId {
  return (
    id === 'codex-vaticanus' ||
    id === 'codex-sinaiticus' ||
    id === 'leningrad-codex'
  );
}

function extractCodexFolioFromSlide(slide: CarouselSlide | null): {
  codexId: SupportedCodexId;
  folio: string;
} | null {
  if (!slide) return null;
  const rawId = slide.manuscriptId.trim().toLowerCase();
  if (!isSupportedCodexId(rawId)) return null;

  let rawFolio: string | null = null;
  if (slide.kind === 'pixel') {
    rawFolio = slide.witness.folio?.trim() || null;
  } else if (slide.kind === 'estimated-folio') {
    rawFolio = slide.rawFolio?.trim() || null;
  } else if (slide.kind === 'curated-folio') {
    const label = slide.highlight.folioLabel || '';
    if (rawId === 'codex-vaticanus') {
      const m = label.match(/\bp\.?\s*(\d{3,4})\b/i);
      if (m) rawFolio = `p.${m[1]}`;
    } else {
      const m = label.match(/\b(\d{1,3}[rv])\b/i);
      if (m) rawFolio = m[1].toLowerCase();
    }
  }

  if (!rawFolio || rawFolio === '—' || rawFolio === '-') return null;
  if (rawId === 'codex-vaticanus') {
    const m = rawFolio.match(/^p\.?\s*(\d{3,4})$/i);
    if (!m) return null;
    return { codexId: rawId, folio: `p.${m[1]}` };
  }
  const m = rawFolio.match(/^(?:fol\.?\s*|f\.?\s*)?0*(\d{1,3}[rv])$/i);
  if (!m) return null;
  return { codexId: rawId, folio: m[1].toLowerCase() };
}

function getSlideMatchedWordIndices(
  witness: PixelWitnessEntry,
  query: PixelLookupQuery | null,
  activeWordIndex: number,
  useCuratedRegionsForKeyWords: boolean,
  clickedCropWord: { witnessKey: string; indices: number[]; word: PixelWordEntry } | null,
): number[] {
  const currentKey = `${witness.manuscriptId}:${witness.folio}:${witness.precision}`;
  if (clickedCropWord && clickedCropWord.witnessKey === currentKey) {
    return clickedCropWord.indices;
  }

  const direct = findBestMatchingWordIndices(witness, query);
  if (direct.length > 0) {
    if (!useCuratedRegionsForKeyWords && direct.length > 1 && activeWordIndex >= 0) {
      const exactPos = direct.find((idx) => witness.words[idx]?.idx === activeWordIndex);
      if (exactPos !== undefined) {
        return resolveSplitWordIndices(witness, exactPos);
      }
    }
    return direct;
  }

  if (!useCuratedRegionsForKeyWords && activeWordIndex >= 0) {
    const posIdx = witness.words.findIndex((wd) => wd.idx === activeWordIndex);
    if (posIdx >= 0) {
      return resolveSplitWordIndices(witness, posIdx);
    }
  }

  return [];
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

function matchesManuscriptId(slideManuscriptId: string, targetRaw: string): boolean {
  const s = (slideManuscriptId || '').trim().toLowerCase();
  const t = (targetRaw || '').trim().toLowerCase();
  if (!s || !t) return false;
  if (s === t) return true;
  const is1qisaTarget =
    t === '1qisa' || t === '1qisaa' || t === '1qisa-a' || t === 'dss-isaiah' || t === 'qumran-isaiah';
  if (is1qisaTarget && (s === '1qisa-a' || s.startsWith('1qisa'))) return true;
  const isVaticanusTarget = t === 'vaticanus' || t === 'codex-vaticanus' || t === 'vat';
  if (isVaticanusTarget && s === 'codex-vaticanus') return true;
  const isSinaiticusTarget = t === 'sinaiticus' || t === 'codex-sinaiticus' || t === 'sin';
  if (isSinaiticusTarget && s === 'codex-sinaiticus') return true;
  const isLeningradTarget =
    t === 'leningrad' || t === 'leningrad-codex' || t === 'b19a' || t === 'mt';
  if (isLeningradTarget && s === 'leningrad-codex') return true;
  const isAlexandrinusTarget = t === 'alexandrinus' || t === 'codex-alexandrinus';
  if (isAlexandrinusTarget && s === 'codex-alexandrinus') return true;
  const isAleppoTarget = t === 'aleppo' || t === 'aleppo-codex';
  if (isAleppoTarget && s === 'aleppo-codex') return true;
  if (t.length >= 4 && (s.includes(t) || t.includes(s))) return true;
  return false;
}

function normalizeScriptTokenForMatch(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0591-\u05C7\u0300-\u036f]/g, '')
    .replace(/\u05BE/g, '')
    .toLowerCase()
    .replace(/ς/g, 'σ')
    .trim();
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
  tendrils: _tendrils,
  initialSelectedWord,
  initialManuscriptId = null,
  initialWordIndex = null,
  initialWordText = null,
  autoHighlightReview = false,
  onClose,
  onZoomOutToScroll,
  onClickWord,
  onOpenIntermediarySource,
  onOpenCodexFolio,
  codexReaderOpen = false,
  onBeforeFirstFix,
}) => {
  const isOT = book.testament === 'OT';
  const verseRef = `${book.name} ${chapter}:${verse}`;

  // Data hooks (lazy, cached in memory)
  const { manifest } = useBibleManifest();
  const {
    chapters: bookChapters,
    loading: loadingEnglish,
    activeTranslation,
    copyright: bookCopyright,
    fallbackNotice: bookFallbackNotice,
    partialNotice: bookPartialNotice,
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
  const [sheetEntered, setSheetEntered] = useState(false);
  const [isPinchingOut, setIsPinchingOut] = useState(false);
  const [pinchScale, setPinchScale] = useState(1);
  const [pinchOpacity, setPinchOpacity] = useState(1);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startY: number; startTime: number; active: boolean }>({
    startY: 0,
    startTime: 0,
    active: false,
  });
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    triggered: boolean;
    wheelAccum: number;
    wheelResetTimer: number;
  }>({
    active: false,
    startDist: 0,
    triggered: false,
    wheelAccum: 0,
    wheelResetTimer: 0,
  });
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const programmaticScrollTargetRef = useRef<{ idx: number; until: number } | null>(null);
  const appliedDeepTargetRef = useRef<string | null>(null);

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [slideViewModes, setSlideViewModes] = useState<Record<string, 'zoomed' | 'full'>>({});
  const [notesExpanded, setNotesExpanded] = useState(false);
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
  const [expandedLexiconDef, setExpandedLexiconDef] = useState(false);
  const [imgAspectMap, setImgAspectMap] = useState<Record<string, number>>({});
  const [failedQumranPhotos, setFailedQumranPhotos] = useState<Record<string, boolean>>({});
  const [qumranLightbox, setQumranLightbox] = useState<{
    manuscript: Manuscript;
    caveLabel: string;
    coverageLabel: string | null;
    olderThanName: string | null;
  } | null>(null);

  const [viewportZoomMap, setViewportZoomMap] = useState<
    Record<string, { zoom: number; panX: number; panY: number }>
  >({});
  const viewportZoomRef = useRef<Record<string, { zoom: number; panX: number; panY: number }>>({});
  const activePointersRef = useRef<Map<string, Map<number, { x: number; y: number }>>>(new Map());
  const gestureSessionRef = useRef<{
    key: string;
    mode: 'pan' | 'pinch';
    panStartX: number;
    panStartY: number;
    startPanX: number;
    startPanY: number;
    pinchStartDist: number;
    pinchStartZoom: number;
    pinchStartPanX: number;
    pinchStartPanY: number;
    pinchStartMidX: number;
    pinchStartMidY: number;
    movedDist: number;
  } | null>(null);
  const suppressNextClickUntilRef = useRef<Record<string, number>>({});
  const zoomableViewportElsRef = useRef<
    Record<string, { el: HTMLElement | null; isFullFolio: boolean; isEditing: boolean }>
  >({});
  const qumranStageRef = useRef<HTMLDivElement | null>(null);
  const pixelStageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [validationByKey, setValidationByKey] = useState<Record<string, WordValidationRecord>>({});
  const [localVotedByKey, setLocalVotedByKey] = useState<Record<string, LocalViewerVote>>(() =>
    readStoredViewerVotes(),
  );
  const [editingBoxState, setEditingBoxState] = useState<{
    slideKey: string;
    wordKey: string;
    boxPct: PixelBox;
    saving: boolean;
  } | null>(null);
  const [submittingVoteKey, setSubmittingVoteKey] = useState<string | null>(null);
  const voteSeqByWordRef = useRef<Record<string, number>>({});
  const pixelViewportRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const boxDragRef = useRef<{
    pointerId: number;
    slideKey: string;
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
    startX: number;
    startY: number;
    startBox: PixelBox;
    preDragSnapshot: PixelBox;
    stageW: number;
    stageH: number;
    moved: boolean;
  } | null>(null);

  const qumranLightboxOpenRef = useRef(false);
  qumranLightboxOpenRef.current = Boolean(qumranLightbox);

  const editingBoxActiveRef = useRef(false);
  editingBoxActiveRef.current = Boolean(editingBoxState);

  const zoomOutCallbackRef = useRef<() => void>(() => {
    (onZoomOutToScroll ?? onClose)();
  });
  zoomOutCallbackRef.current = () => {
    (onZoomOutToScroll ?? onClose)();
  };

  const DEFAULT_VIEWPORT_ZOOM = { zoom: 1, panX: 0, panY: 0 };

  const clampZoomPan = (
    rawZoom: number,
    rawPanX: number,
    rawPanY: number,
    vpW: number,
    vpH: number,
  ) => {
    const zoom = Math.max(1, Math.min(5, rawZoom));
    if (zoom <= 1.01) {
      return { zoom: 1, panX: 0, panY: 0 };
    }
    const minX = Math.min(0, vpW * (1 - zoom));
    const minY = Math.min(0, vpH * (1 - zoom));
    return {
      zoom: Math.round(zoom * 1000) / 1000,
      panX: Math.max(minX, Math.min(0, rawPanX)),
      panY: Math.max(minY, Math.min(0, rawPanY)),
    };
  };

  const setZoomStateForKey = (
    key: string,
    next: { zoom: number; panX: number; panY: number },
  ) => {
    viewportZoomRef.current = { ...viewportZoomRef.current, [key]: next };
    setViewportZoomMap((prev) => ({ ...prev, [key]: next }));
  };

  const resetZoomStateForKey = (key: string) => {
    setZoomStateForKey(key, { zoom: 1, panX: 0, panY: 0 });
  };

  const applyZoomAroundClientPoint = (
    key: string,
    vpEl: HTMLElement | null,
    targetZoom: number,
    focalClientX?: number,
    focalClientY?: number,
  ) => {
    const rect = vpEl?.getBoundingClientRect();
    const vpW = rect?.width || 300;
    const vpH = rect?.height || 220;
    const cur = viewportZoomRef.current[key] ?? DEFAULT_VIEWPORT_ZOOM;
    const clampedTarget = Math.max(1, Math.min(5, targetZoom));
    if (clampedTarget <= 1.01) {
      resetZoomStateForKey(key);
      return;
    }
    const mx = focalClientX !== undefined && rect ? focalClientX - rect.left : vpW / 2;
    const my = focalClientY !== undefined && rect ? focalClientY - rect.top : vpH / 2;
    const lx = (mx - cur.panX) / cur.zoom;
    const ly = (my - cur.panY) / cur.zoom;
    const nextPanX = mx - lx * clampedTarget;
    const nextPanY = my - ly * clampedTarget;
    setZoomStateForKey(key, clampZoomPan(clampedTarget, nextPanX, nextPanY, vpW, vpH));
  };

  // Language-strict + strictly oldest-first partition (DSS & pre-310 CE papyri ALWAYS first!)
  const { primary: primaryPixelWitnesses, secondary: secondaryPixelWitnesses } = useMemo(
    () => sortPixelWitnessesOldestFirst(rawPixelWitnesses, isOT),
    [rawPixelWitnesses, isOT],
  );

  // Fetch live human-validation statuses for the current verse (graceful silent fallback offline)
  useEffect(() => {
    if (!isOpen || !book?.id || !chapter || !verse) return;
    const controller = new AbortController();
    const voterUid = getScrollSeekVoterUid();
    const cacheKey = `${OPS_CACHE_PREFIXES.VALIDATIONS_WORD}${OPS_WORKER_URL}:${encodeURIComponent(book.id)}:${chapter}:${verse}:${encodeURIComponent(voterUid)}`;
    const url = `${OPS_WORKER_URL}/api/validations/word?book=${encodeURIComponent(book.id)}&chapter=${chapter}&verse=${verse}&voterUid=${encodeURIComponent(voterUid)}`;
    getOrFetchCached<Record<string, WordValidationRecord>>(
      cacheKey,
      async () => {
        const res = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as { ok?: boolean; items?: WordValidationRecord[] } | null;
        if (!data?.ok) {
          throw new Error('Unexpected response from word validation server');
        }
        if (!Array.isArray(data.items)) {
          return {};
        }
        const nextMap: Record<string, WordValidationRecord> = {};
        for (const item of data.items) {
          if (item && item.wordKey) {
            nextMap[item.wordKey] = item;
          }
        }
        return nextMap;
      },
      { ttlMs: DEFAULT_OPS_CACHE_TTL_MS, persistSession: true, signal: controller.signal },
    )
      .then((nextMap) => {
        if (controller.signal.aborted) return;
        setValidationByKey(nextMap);
      })
      .catch(() => {
        // Silent offline fallback
      });
    return () => controller.abort();
  }, [isOpen, book?.id, chapter, verse]);

  // Reset per-verse state when opened, verse changes, or initialSelectedWord changes
  useEffect(() => {
    appliedDeepTargetRef.current = null;
    if (!isOpen) {
      pinchRef.current.active = false;
      pinchRef.current.startDist = 0;
      pinchRef.current.triggered = false;
      pinchRef.current.wheelAccum = 0;
      if (pinchRef.current.wheelResetTimer) {
        window.clearTimeout(pinchRef.current.wheelResetTimer);
        pinchRef.current.wheelResetTimer = 0;
      }
      setSheetEntered(false);
      setIsPinchingOut(false);
      setPinchScale(1);
      setPinchOpacity(1);
      setEditingBoxState(null);
      viewportZoomRef.current = {};
      setViewportZoomMap({});
      activePointersRef.current.clear();
      gestureSessionRef.current = null;
      return;
    }
    setDragY(0);
    setIsDragging(false);
    setSheetEntered(false);
    setIsPinchingOut(false);
    setPinchScale(1);
    setPinchOpacity(1);
    pinchRef.current.active = false;
    pinchRef.current.startDist = 0;
    pinchRef.current.triggered = false;
    pinchRef.current.wheelAccum = 0;
    if (pinchRef.current.wheelResetTimer) {
      window.clearTimeout(pinchRef.current.wheelResetTimer);
      pinchRef.current.wheelResetTimer = 0;
    }
    setActiveSlideIndex(0);
    setSlideViewModes({});
    viewportZoomRef.current = {};
    setViewportZoomMap({});
    activePointersRef.current.clear();
    gestureSessionRef.current = null;
    suppressNextClickUntilRef.current = {};
    setNotesExpanded(false);
    setClickedCropWord(null);
    setSelectedTokenIndex(null);
    setExpandedLexiconDef(false);
    setQumranLightbox(null);
    setEditingBoxState(null);
    setSubmittingVoteKey(null);
    programmaticScrollTargetRef.current = null;
    if (carouselRef.current) {
      carouselRef.current.scrollLeft = 0;
    }
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }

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
    }
  }, [
    isOpen,
    book.id,
    chapter,
    verse,
    initialSelectedWord,
    initialManuscriptId,
    initialWordIndex,
    initialWordText,
  ]);

  useEffect(() => {
    setEditingBoxState(null);
  }, [activeSlideIndex, selectedWordIdx, selectedTokenIndex]);

  // 2-finger pinch-in & Ctrl+wheel zoom-out back to zoomed-in scroll
  useEffect(() => {
    if (!isOpen) return;
    const sheetEl = sheetRef.current;
    if (!sheetEl) return;

    const isInsideManuscriptViewport = (target: EventTarget | null) =>
      Boolean(
        target instanceof HTMLElement &&
          target.closest(
            '.rps-pixel-viewport, .rps-folio-canvas, .rps-loupe-viewport, .rps-qumran-lightbox-stage',
          ),
      );

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

    const applyPreviewFromRatio = (ratio: number) => {
      const progress = Math.min(1, Math.max(0, (0.96 - ratio) / (0.96 - 0.80)));
      const nextScale = Math.max(0.86, Math.min(1.0, 1.0 - progress * 0.14));
      const nextOpacity = Math.max(0.85, Math.min(1.0, 1.0 - progress * 0.15));
      setSheetEntered(true);
      setIsPinchingOut(true);
      setPinchScale(nextScale);
      setPinchOpacity(nextOpacity);
    };

    const resetPreview = () => {
      setIsPinchingOut(false);
      setPinchScale(1);
      setPinchOpacity(1);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (qumranLightboxOpenRef.current || editingBoxActiveRef.current) return;
      if (isInsideManuscriptViewport(e.target)) return;
      if (e.touches.length < 2) return;

      // Cancel any active 1-finger header drag if a 2-finger pinch begins
      if (dragRef.current.active) {
        dragRef.current.active = false;
        setIsDragging(false);
        setDragY(0);
      }

      const dist = getTouchDist(e.touches[0], e.touches[1]);
      if (dist > 8) {
        pinchRef.current.active = true;
        pinchRef.current.startDist = dist;
        pinchRef.current.triggered = false;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (qumranLightboxOpenRef.current || editingBoxActiveRef.current) return;
      if (isInsideManuscriptViewport(e.target)) return;
      if (e.touches.length < 2) return;

      const p = pinchRef.current;
      const dist = getTouchDist(e.touches[0], e.touches[1]);
      if (!p.active) {
        if (dist > 8) {
          p.active = true;
          p.startDist = dist;
          p.triggered = false;
        }
        return;
      }
      if (p.triggered) return;

      const ratio = dist / Math.max(1, p.startDist);
      if (ratio < 0.96) {
        if (e.cancelable) e.preventDefault();
        applyPreviewFromRatio(ratio);
      } else {
        resetPreview();
      }

      if (ratio < 0.80) {
        p.triggered = true;
        p.active = false;
        void hapticLight();
        zoomOutCallbackRef.current();
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchRef.current.active = false;
        pinchRef.current.startDist = 0;
        if (!pinchRef.current.triggered) {
          resetPreview();
        }
      }
    };

    const handleWheel = (e: globalThis.WheelEvent) => {
      if (!e.ctrlKey) return;
      if (qumranLightboxOpenRef.current || editingBoxActiveRef.current) return;
      if (isInsideManuscriptViewport(e.target)) return;
      if (e.cancelable) e.preventDefault();

      const p = pinchRef.current;
      if (p.triggered) return;

      if (p.wheelResetTimer) {
        window.clearTimeout(p.wheelResetTimer);
        p.wheelResetTimer = 0;
      }

      if (e.deltaY <= 0 && p.wheelAccum === 0) {
        resetPreview();
        return;
      }

      p.wheelAccum = Math.max(0, p.wheelAccum + e.deltaY);
      const WHEEL_THRESHOLD = 90;
      const ratioLike = 1 - Math.min(0.24, (p.wheelAccum / WHEEL_THRESHOLD) * 0.20);

      if (ratioLike < 0.96) {
        applyPreviewFromRatio(ratioLike);
      } else {
        resetPreview();
      }

      if (p.wheelAccum >= WHEEL_THRESHOLD || ratioLike < 0.80) {
        p.triggered = true;
        p.wheelAccum = 0;
        void hapticLight();
        zoomOutCallbackRef.current();
        return;
      }

      p.wheelResetTimer = window.setTimeout(() => {
        p.wheelAccum = 0;
        p.wheelResetTimer = 0;
        if (!p.triggered) {
          resetPreview();
        }
      }, 280);
    };

    sheetEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    sheetEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    sheetEl.addEventListener('touchend', handleTouchEnd, { passive: true });
    sheetEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    sheetEl.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      if (pinchRef.current.wheelResetTimer) {
        window.clearTimeout(pinchRef.current.wheelResetTimer);
        pinchRef.current.wheelResetTimer = 0;
      }
      sheetEl.removeEventListener('touchstart', handleTouchStart);
      sheetEl.removeEventListener('touchmove', handleTouchMove);
      sheetEl.removeEventListener('touchend', handleTouchEnd);
      sheetEl.removeEventListener('touchcancel', handleTouchEnd);
      sheetEl.removeEventListener('wheel', handleWheel);
    };
  }, [isOpen]);

  // Escape key dismissal (cancels box editor or Qumran lightbox first if open, otherwise closes sheet)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (
          codexReaderOpen ||
          e.defaultPrevented ||
          document.querySelector(
            '.fb-backdrop, .gt-layer, .ws-backdrop, .isv-overlay, .codex-reader-overlay',
          )
        ) {
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        if (editingBoxState) {
          setEditingBoxState(null);
        } else if (qumranLightbox) {
          setQumranLightbox(null);
          resetZoomStateForKey('qumran-lightbox');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose, qumranLightbox, editingBoxState, codexReaderOpen]);

  // Global pointer drag/resize handling for inline box editor (zoom-compensated via live stage getBoundingClientRect)
  useEffect(() => {
    if (!editingBoxState) {
      boxDragRef.current = null;
      return;
    }

    const onPointerMove = (e: PointerEvent) => {
      const drag = boxDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const slidePointers = activePointersRef.current.get(drag.slideKey);
      if (slidePointers && slidePointers.size >= 2) return;

      const moved = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (moved > 3) {
        drag.moved = true;
        suppressNextClickUntilRef.current[drag.slideKey] = performance.now() + 450;
      }

      const stageRect = pixelStageRefs.current[drag.slideKey]?.getBoundingClientRect();
      const stageW = stageRect && stageRect.width > 0 ? stageRect.width : drag.stageW;
      const stageH = stageRect && stageRect.height > 0 ? stageRect.height : drag.stageH;

      const dxPct = ((e.clientX - drag.startX) / Math.max(1, stageW)) * 100;
      const dyPct = ((e.clientY - drag.startY) / Math.max(1, stageH)) * 100;
      const b = drag.startBox;
      let next: PixelBox = { ...b };

      if (drag.mode === 'move') {
        next = { x: b.x + dxPct, y: b.y + dyPct, w: b.w, h: b.h };
      } else if (drag.mode === 'nw') {
        const nx = Math.min(b.x + b.w - 0.8, b.x + dxPct);
        const ny = Math.min(b.y + b.h - 0.8, b.y + dyPct);
        next = { x: nx, y: ny, w: b.x + b.w - nx, h: b.y + b.h - ny };
      } else if (drag.mode === 'ne') {
        const ny = Math.min(b.y + b.h - 0.8, b.y + dyPct);
        next = { x: b.x, y: ny, w: Math.max(0.8, b.w + dxPct), h: b.y + b.h - ny };
      } else if (drag.mode === 'sw') {
        const nx = Math.min(b.x + b.w - 0.8, b.x + dxPct);
        next = { x: nx, y: b.y, w: b.x + b.w - nx, h: Math.max(0.8, b.h + dyPct) };
      } else if (drag.mode === 'se') {
        next = { x: b.x, y: b.y, w: Math.max(0.8, b.w + dxPct), h: Math.max(0.8, b.h + dyPct) };
      } else if (drag.mode === 'n') {
        const ny = Math.min(b.y + b.h - 0.8, b.y + dyPct);
        next = { x: b.x, y: ny, w: b.w, h: b.y + b.h - ny };
      } else if (drag.mode === 's') {
        next = { x: b.x, y: b.y, w: b.w, h: Math.max(0.8, b.h + dyPct) };
      } else if (drag.mode === 'e') {
        next = { x: b.x, y: b.y, w: Math.max(0.8, b.w + dxPct), h: b.h };
      } else if (drag.mode === 'w') {
        const nx = Math.min(b.x + b.w - 0.8, b.x + dxPct);
        next = { x: nx, y: b.y, w: b.x + b.w - nx, h: b.h };
      }

      const clamped = clampViewerBoxPct(next);
      setEditingBoxState((prev) => (prev ? { ...prev, boxPct: clamped } : null));
    };

    const onPointerUp = (e: PointerEvent) => {
      if (boxDragRef.current && boxDragRef.current.pointerId === e.pointerId) {
        if (boxDragRef.current.moved) {
          suppressNextClickUntilRef.current[boxDragRef.current.slideKey] =
            performance.now() + 450;
        }
        boxDragRef.current = null;
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [Boolean(editingBoxState)]);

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

  const normalizedTranslationId = useMemo(() => {
    const raw = (activeTranslation || translationId || 'esv').toLowerCase();
    if (raw === 'web') return 'web';
    if (raw === 'bsb') return 'bsb';
    return 'esv';
  }, [activeTranslation, translationId]);

  const translationMeta = useMemo(() => {
    return manifest?.translations.find((t) => t.id.toLowerCase() === normalizedTranslationId) ?? null;
  }, [manifest, normalizedTranslationId]);

  const translationShortLabel =
    translationMeta?.shortName || normalizedTranslationId.toUpperCase();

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
    primaryExactHighlights[0] ?? null;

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
    if (
      !pinnedFocusWord &&
      ((initialWordIndex !== null && initialWordIndex !== undefined) ||
        Boolean(initialWordText && initialWordText.trim()))
    ) {
      if (originalVerse?.words?.length) {
        let foundIdx = -1;
        if (
          initialWordIndex !== null &&
          initialWordIndex !== undefined &&
          Number.isFinite(initialWordIndex) &&
          initialWordIndex >= 0 &&
          initialWordIndex < originalVerse.words.length
        ) {
          foundIdx = initialWordIndex;
        } else if (initialWordText && initialWordText.trim()) {
          const normNeedle = normalizeScriptTokenForMatch(initialWordText);
          foundIdx = originalVerse.words.findIndex((w) => {
            const normOrig = normalizeScriptTokenForMatch(w.orig || w.ancient || '');
            return Boolean(
              normNeedle &&
                normOrig &&
                (normOrig === normNeedle ||
                  normOrig.includes(normNeedle) ||
                  normNeedle.includes(normOrig)),
            );
          });
        }
        if (foundIdx >= 0) {
          if (foundIdx >= 12) setShowAllWords(true);
          setSelectedWordIdx(foundIdx);
        }
      }
      return;
    }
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
  }, [
    useCuratedRegionsForKeyWords,
    originalVerse,
    pinnedFocusWord,
    initialWordIndex,
    initialWordText,
  ]);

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

  // Displayed clickable verse text (BSB / WEB)
  const primaryEnglishDisplay =
    englishTextFromBook ?? curatedProvenance?.esvText ?? null;

  const englishTokens: EnglishToken[] = useMemo(() => {
    if (!primaryEnglishDisplay) return [];
    const parts = primaryEnglishDisplay.split(/([A-Za-z0-9'’-]+|[^A-Za-z0-9'’-]+)/g).filter(Boolean);
    const totalEngWords = parts.reduce((acc, p) => (/[A-Za-z]/.test(p) ? acc + 1 : acc), 0);
    let wordCounter = 0;
    return parts.map((part) => {
      const isWord = /[A-Za-z]/.test(part);
      const cleanLower = isWord
        ? part.toLowerCase().replace(/^['’-]+|['’-]+$/g, '')
        : '';
      if (!isWord) {
        return { text: part, isWord: false, cleanLower: '', linkedIndex: null };
      }
      const wordOrdinal = wordCounter;
      wordCounter += 1;
      const linkedIndex = resolveEnglishWordLinkIndex(
        cleanLower,
        wordOrdinal,
        totalEngWords,
        allKeyWordItems,
      );
      return { text: part, isWord: true, cleanLower, linkedIndex, wordOrdinal };
    });
  }, [primaryEnglishDisplay, allKeyWordItems]);

  // Compute exact-match manuscript IDs & oldest-first contributing sources bookshelf for this verse
  const { contributingBookshelf, exactIntermediaryIdSet } = useMemo(() => {
    const exactIds = new Set<string>();
    for (const w of primaryPixelWitnesses) exactIds.add(w.manuscriptId);
    for (const w of secondaryPixelWitnesses) exactIds.add(w.manuscriptId);
    for (const h of primaryExactHighlights) exactIds.add(h.manuscriptId);
    for (const h of secondaryExactHighlights) exactIds.add(h.manuscriptId);
    if (resolvedHebrewFolio) exactIds.add(resolvedHebrewFolio.manuscriptId);
    if (resolvedGreekFolio) exactIds.add(resolvedGreekFolio.manuscriptId);

    const shelfWitnessIds = new Set<string>(exactIds);
    if (curatedProvenance?.originalScrolls) {
      for (const s of curatedProvenance.originalScrolls) {
        if (s.manuscriptId) shelfWitnessIds.add(s.manuscriptId);
      }
    }
    const chWitnessIds =
      book.chapterOldestAges?.find((c) => c.chapter === chapter)?.witnessManuscriptIds ?? [];
    for (const wId of chWitnessIds) {
      shelfWitnessIds.add(wId);
    }

    const shelf: IntermediarySourceBook[] = sortBookshelfSourcesOldestFirst(
      getContributingBookshelfForVerse(book, chapter, verse, shelfWitnessIds),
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
    curatedProvenance,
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

  // Oldest exact-match folio photograph metadata for this verse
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

  // Earliest Surviving Source (authentic Qumran photo or minimal 1-line witness callout)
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

    const matchedCollection = getCollectionForManuscript(primaryMs.id);
    let categoryLabel = matchedCollection?.label ?? getTraditionLabel(primaryMs.tradition);
    let buttonLabel = 'About Dead Sea Scrolls';
    let targetSourceId = 'dead-sea-scrolls';
    let variant: 'dss' | 'papyrus' = 'dss';

    if (isDeadSeaScrollSource(primaryMs.id, primaryMs.tradition)) {
      categoryLabel = matchedCollection
        ? `Dead Sea Scrolls · ${matchedCollection.shortLabel}`
        : 'Dead Sea Scrolls';
      buttonLabel = 'About Dead Sea Scrolls';
      targetSourceId = 'dead-sea-scrolls';
      variant = 'dss';
    } else if (isQumranManuscript(primaryMs)) {
      categoryLabel = 'Dead Sea Scrolls (Qumran LXX)';
      buttonLabel = 'About Dead Sea Scrolls';
      targetSourceId = 'dead-sea-scrolls';
      variant = 'dss';
    } else if (isPreDssHebrewSource(primaryMs.id, primaryMs.tradition)) {
      categoryLabel = 'Ancient Hebrew';
      buttonLabel = 'About Dead Sea Scrolls';
      targetSourceId = 'dead-sea-scrolls';
      variant = 'dss';
    } else if (primaryMs.tradition === 'nt_papyri') {
      categoryLabel = matchedCollection?.label ?? 'Early NT Papyri';
      buttonLabel = 'About Early Papyri';
      targetSourceId = INTERMEDIARY_SOURCES_BY_ID['early-papyri']
        ? 'early-papyri'
        : INTERMEDIARY_SOURCES_BY_ID['nt-papyri']
          ? 'nt-papyri'
          : 'na28';
      variant = 'papyrus';
    } else if (primaryMs.tradition === 'septuagint') {
      categoryLabel = matchedCollection?.label ?? 'Septuagint (LXX)';
      buttonLabel = 'About Septuagint (LXX)';
      targetSourceId = 'septuagint-lxx';
      variant = 'papyrus';
    } else if (primaryMs.tradition === 'syriac_peshitta') {
      categoryLabel = 'Syriac Peshitta';
      buttonLabel = 'About Syriac Peshitta';
      targetSourceId = INTERMEDIARY_SOURCES_BY_ID['syriac-peshitta']
        ? 'syriac-peshitta'
        : 'bhs';
      variant = 'dss';
    } else if (primaryMs.tradition === 'latin_vulgate') {
      categoryLabel = 'Latin Vulgate';
      buttonLabel = 'About Latin Vulgate';
      targetSourceId = INTERMEDIARY_SOURCES_BY_ID['latin-vulgate']
        ? 'latin-vulgate'
        : 'bhs';
      variant = 'dss';
    }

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
      olderThanName: oldestExactPhotoMeta?.name ?? null,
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
    if (pinchRef.current.active) return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    setSheetEntered(true);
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

  const carouselSlides: CarouselSlide[] = useMemo(() => {
    const primarySlides: CarouselSlide[] = [];
    const seenKeys = new Set<string>();

    if (earliestSurvivingBanner && earliestSurvivingBanner.qumranPhotoPath) {
      const ms = earliestSurvivingBanner.manuscript;
      const key = `qumran:${ms.id}:${earliestSurvivingBanner.qumranPhotoPath}`;
      seenKeys.add(key);
      primarySlides.push({
        kind: 'qumran-photo',
        key,
        manuscriptId: ms.id,
        midYear: getManuscriptMidYear(ms.id, ms.dateDisplay),
        title: formatSlideTitle(ms.name, ms.siglum),
        dateDisplay: ms.dateDisplay,
        folioLabel: earliestSurvivingBanner.caveLabel,
        imagePath: earliestSurvivingBanner.qumranPhotoPath,
        manuscript: ms,
        caveLabel: earliestSurvivingBanner.caveLabel,
        coverageLabel: earliestSurvivingBanner.coverageLabel,
        olderThanName: earliestSurvivingBanner.olderThanName,
        targetSourceId: earliestSurvivingBanner.targetSourceId,
        imageCredit: stripDatesFromText(ms.imageCredit) || undefined,
      });
    }

    for (const w of primaryPixelWitnesses) {
      const folioSlug = (w.folio || '').trim().toLowerCase();
      const key = `pixel:${w.manuscriptId.toLowerCase()}:${folioSlug}:${w.imagePath.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      primarySlides.push({
        kind: 'pixel',
        key,
        manuscriptId: w.manuscriptId,
        midYear: getManuscriptMidYear(w.manuscriptId, w.dateDisplay),
        title: formatSlideTitle(w.manuscriptName),
        dateDisplay: w.dateDisplay,
        folioLabel: formatConciseFolioLabel(w.folio, w.column, w.manuscriptName),
        witness: w,
      });
    }

    if (primaryPixelWitnesses.length === 0) {
      for (const h of primaryExactHighlights) {
        const hMs = manuscriptsById.get(h.manuscriptId) ?? null;
        const key = `curated:${h.manuscriptId.toLowerCase()}:${h.folioLabel.toLowerCase()}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        primarySlides.push({
          kind: 'curated-folio',
          key,
          manuscriptId: h.manuscriptId,
          midYear: getManuscriptMidYear(h.manuscriptId, hMs?.dateDisplay),
          title: formatSlideTitle(hMs?.name || h.folioLabel, hMs?.siglum),
          dateDisplay: hMs?.dateDisplay || '',
          folioLabel: formatConciseFolioLabel(h.folioLabel, undefined, hMs?.name),
          highlight: h,
        });
      }

      if (isOT && resolvedHebrewFolio) {
        const key = `est-he:${resolvedHebrewFolio.manuscriptId.toLowerCase()}:${resolvedHebrewFolio.folio}`;
        const alreadyInCurated = primaryExactHighlights.some(
          (h) => h.manuscriptId.toLowerCase() === resolvedHebrewFolio.manuscriptId.toLowerCase(),
        );
        if (!alreadyInCurated && !seenKeys.has(key)) {
          seenKeys.add(key);
          primarySlides.push({
            kind: 'estimated-folio',
            key,
            manuscriptId: resolvedHebrewFolio.manuscriptId,
            midYear: getManuscriptMidYear(
              resolvedHebrewFolio.manuscriptId,
              resolvedHebrewFolio.dateDisplay,
            ),
            title: formatSlideTitle(resolvedHebrewFolio.manuscriptName),
            dateDisplay: resolvedHebrewFolio.dateDisplay,
            folioLabel: formatConciseFolioLabel(
              resolvedHebrewFolio.folio,
              undefined,
              resolvedHebrewFolio.manuscriptName,
            ),
            rawFolio: resolvedHebrewFolio.folio,
            imagePath: resolvedHebrewFolio.imagePath,
            estimatedBox: resolvedHebrewFolio.estimatedBox,
            guideText: `${resolvedHebrewFolio.verseRangeLabel} in ${resolvedHebrewFolio.columns} right-to-left Hebrew columns.`,
            altText: `${resolvedHebrewFolio.manuscriptName} Folio ${resolvedHebrewFolio.folio} (${verseRef} in Hebrew)`,
            zoomAltText: `Zoomed Hebrew column for ${verseRef}`,
            imageCredit: stripDatesFromText(resolvedHebrewFolio.imageCredit) || undefined,
          });
        }
      }

      if (!isOT && resolvedGreekFolio) {
        const key = `est-gr:${resolvedGreekFolio.manuscriptId.toLowerCase()}:${resolvedGreekFolio.folio}`;
        const alreadyInCurated = primaryExactHighlights.some(
          (h) => h.manuscriptId.toLowerCase() === resolvedGreekFolio.manuscriptId.toLowerCase(),
        );
        if (!alreadyInCurated && !seenKeys.has(key)) {
          seenKeys.add(key);
          primarySlides.push({
            kind: 'estimated-folio',
            key,
            manuscriptId: resolvedGreekFolio.manuscriptId,
            midYear: getManuscriptMidYear(
              resolvedGreekFolio.manuscriptId,
              resolvedGreekFolio.dateDisplay,
            ),
            title: formatSlideTitle(resolvedGreekFolio.manuscriptName),
            dateDisplay: resolvedGreekFolio.dateDisplay,
            folioLabel: formatConciseFolioLabel(
              resolvedGreekFolio.folio,
              undefined,
              resolvedGreekFolio.manuscriptName,
            ),
            rawFolio: resolvedGreekFolio.folio,
            imagePath: resolvedGreekFolio.imagePath,
            estimatedBox: resolvedGreekFolio.estimatedBox,
            guideText: `Unspaced Greek majuscule text of ${resolvedGreekFolio.verseRangeLabel}.`,
            altText: `${resolvedGreekFolio.manuscriptName} Folio ${resolvedGreekFolio.folio} (${verseRef} in Greek)`,
            zoomAltText: `Zoomed Greek column for ${verseRef}`,
            imageCredit: stripDatesFromText(resolvedGreekFolio.imageCredit) || undefined,
          });
        }
      }
    }

    primarySlides.sort((a, b) => a.midYear - b.midYear);

    const secondarySlides: CarouselSlide[] = [];
    for (const sw of secondaryPixelWitnesses) {
      const folioSlug = (sw.folio || '').trim().toLowerCase();
      const key = `sec-pixel:${sw.manuscriptId.toLowerCase()}:${folioSlug}:${sw.imagePath.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      secondarySlides.push({
        kind: 'pixel',
        key,
        manuscriptId: sw.manuscriptId,
        midYear: getManuscriptMidYear(sw.manuscriptId, sw.dateDisplay),
        title: `Septuagint (LXX) · ${formatSlideTitle(sw.manuscriptName, sw.siglum)}`,
        dateDisplay: sw.dateDisplay,
        folioLabel: formatConciseFolioLabel(sw.folio, sw.column, sw.manuscriptName),
        witness: sw,
        isSecondaryLxx: true,
      });
    }

    return [...primarySlides, ...secondarySlides];
  }, [
    earliestSurvivingBanner,
    primaryPixelWitnesses,
    secondaryPixelWitnesses,
    primaryExactHighlights,
    manuscriptsById,
    isOT,
    resolvedHebrewFolio,
    resolvedGreekFolio,
    verseRef,
  ]);

  const safeActiveSlideIndex =
    carouselSlides.length > 0 ? Math.min(activeSlideIndex, carouselSlides.length - 1) : 0;
  const activeSlide: CarouselSlide | null = carouselSlides[safeActiveSlideIndex] ?? null;

  const scrollToSlide = (targetIdx: number, instant = false) => {
    if (carouselSlides.length === 0) return;
    const clamped = Math.max(0, Math.min(carouselSlides.length - 1, targetIdx));
    setActiveSlideIndex(clamped);
    const track = carouselRef.current;
    if (!track) return;
    const slideEl = track.querySelector<HTMLElement>(`[data-slide-idx="${clamped}"]`);
    if (!slideEl) return;
    const padLeft = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    const left = Math.max(0, slideEl.offsetLeft - track.offsetLeft - padLeft);
    programmaticScrollTargetRef.current = {
      idx: clamped,
      until: instant ? 0 : performance.now() + 450,
    };
    track.scrollTo({ left, behavior: instant ? 'auto' : 'smooth' });
  };

  const handleCarouselScroll = () => {
    const activeSlideZoom = activeSlide ? (viewportZoomRef.current[activeSlide.key]?.zoom ?? 1) : 1;
    if (activeSlideZoom > 1.02 || editingBoxState) return;
    const track = carouselRef.current;
    if (!track || carouselSlides.length <= 1) return;

    const prog = programmaticScrollTargetRef.current;
    if (prog && performance.now() < prog.until) {
      return;
    }
    programmaticScrollTargetRef.current = null;

    if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 6) {
      setActiveSlideIndex(carouselSlides.length - 1);
      return;
    }

    const children = Array.from(track.querySelectorAll<HTMLElement>('[data-slide-idx]'));
    if (children.length === 0) return;
    const padLeft = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    const currentLeft = track.scrollLeft + track.offsetLeft + padLeft;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (const child of children) {
      const idx = Number(child.dataset.slideIdx ?? '0');
      const dist = Math.abs(child.offsetLeft - currentLeft);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    }
    setActiveSlideIndex(bestIdx);
  };

  // Prioritize the oldest exact-match slide when opened via word search
  useEffect(() => {
    if (!isOpen || !pinnedFocusWord || carouselSlides.length <= 1) return;
    const query: PixelLookupQuery = {
      strongs: pinnedFocusWord.strongs ?? null,
      orig: pinnedFocusWord.originalWord ?? null,
      englishWord: pinnedFocusWord.englishWord ?? null,
      gloss: pinnedFocusWord.gloss ?? null,
    };
    const pixelSlides = carouselSlides
      .map((slide, slideIdx) => ({ slide, slideIdx }))
      .filter(
        (entry): entry is { slide: Extract<CarouselSlide, { kind: 'pixel' }>; slideIdx: number } =>
          entry.slide.kind === 'pixel',
      );
    if (pixelSlides.length === 0) return;
    const preferredPixelIdx = pickPreferredPixelWitnessIndex(
      pixelSlides.map((p) => p.slide.witness),
      query,
      0,
    );
    const targetSlideIdx = pixelSlides[preferredPixelIdx]?.slideIdx ?? 0;
    if (targetSlideIdx !== safeActiveSlideIndex) {
      scrollToSlide(targetSlideIdx, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, pinnedFocusWord, carouselSlides.length]);

  // Select exact manuscript witness & word index when opened via 2nd-witness deep link
  useEffect(() => {
    if (!isOpen || loadingPixels || carouselSlides.length === 0) return;
    const hasMsTarget = Boolean(initialManuscriptId && initialManuscriptId.trim());
    const hasIdxTarget =
      initialWordIndex !== null &&
      initialWordIndex !== undefined &&
      Number.isFinite(initialWordIndex) &&
      initialWordIndex >= 0;
    const hasTextTarget = Boolean(initialWordText && initialWordText.trim());

    if (!hasMsTarget && !hasIdxTarget && !hasTextTarget) return;

    const deepKey = `${book.id}:${chapter}:${verse}:${initialManuscriptId ?? ''}:${initialWordIndex ?? ''}:${initialWordText ?? ''}:${autoHighlightReview ? '1' : '0'}`;
    if (appliedDeepTargetRef.current === deepKey) return;

    const findWordIndexInWitness = (witness: PixelWitnessEntry): number => {
      if (!witness.words.length) return -1;
      if (hasIdxTarget && initialWordIndex !== null) {
        const byCanonicalIdx = witness.words.findIndex((wd) => wd.idx === initialWordIndex);
        if (byCanonicalIdx >= 0) return byCanonicalIdx;
        if (initialWordIndex < witness.words.length) return initialWordIndex;
      }
      if (hasTextTarget && initialWordText) {
        const normNeedle = normalizeScriptTokenForMatch(initialWordText);
        if (normNeedle) {
          const byScript = witness.words.findIndex((wd) => {
            const cands = [wd.orig, wd.ancient, wd.fullAncient].filter(Boolean) as string[];
            return cands.some((c) => {
              const normC = normalizeScriptTokenForMatch(c);
              return Boolean(
                normC &&
                  (normC === normNeedle || normC.includes(normNeedle) || normNeedle.includes(normC)),
              );
            });
          });
          if (byScript >= 0) return byScript;
        }
        const lowerNeedle = initialWordText.trim().toLowerCase();
        const byGloss = witness.words.findIndex((wd) =>
          (wd.gloss || '').toLowerCase().includes(lowerNeedle),
        );
        if (byGloss >= 0) return byGloss;
      }
      return -1;
    };

    let targetSlideIdx = -1;
    if (hasMsTarget && initialManuscriptId) {
      // Prefer pixel slide matching manuscriptId that also contains the requested word
      targetSlideIdx = carouselSlides.findIndex(
        (slide) =>
          slide.kind === 'pixel' &&
          matchesManuscriptId(slide.manuscriptId, initialManuscriptId) &&
          findWordIndexInWitness(slide.witness) >= 0,
      );
      if (targetSlideIdx < 0) {
        targetSlideIdx = carouselSlides.findIndex(
          (slide) =>
            slide.kind === 'pixel' &&
            matchesManuscriptId(slide.manuscriptId, initialManuscriptId),
        );
      }
      if (targetSlideIdx < 0) {
        targetSlideIdx = carouselSlides.findIndex((slide) =>
          matchesManuscriptId(slide.manuscriptId, initialManuscriptId),
        );
      }
    }

    if (targetSlideIdx < 0 && (hasIdxTarget || hasTextTarget)) {
      targetSlideIdx = carouselSlides.findIndex(
        (slide) => slide.kind === 'pixel' && findWordIndexInWitness(slide.witness) >= 0,
      );
    }

    if (targetSlideIdx < 0) {
      targetSlideIdx = carouselSlides.findIndex((slide) => slide.kind === 'pixel');
    }
    if (targetSlideIdx < 0) targetSlideIdx = 0;

    appliedDeepTargetRef.current = deepKey;

    const chosenSlide = carouselSlides[targetSlideIdx];
    scrollToSlide(targetSlideIdx, true);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        scrollToSlide(targetSlideIdx, true);
      });
    }

    if (chosenSlide && chosenSlide.kind === 'pixel' && chosenSlide.witness.words.length > 0) {
      const wIdx = findWordIndexInWitness(chosenSlide.witness);
      const resolvedWIdx = wIdx >= 0 ? wIdx : 0;
      const word = chosenSlide.witness.words[resolvedWIdx];
      if (word) {
        const indices = resolveSplitWordIndices(chosenSlide.witness, resolvedWIdx);
        const witnessKey = `${chosenSlide.witness.manuscriptId}:${chosenSlide.witness.folio}:${chosenSlide.witness.precision}`;
        setPinnedFocusWord(null);
        setClickedCropWord({ witnessKey, indices, word });
        setSelectedEnglishWord(null);
        setSelectedTokenIndex(null);

        let matchedKeyIdx = -1;
        const targetStrongs = normalizeStrongsKey(word.strongs);
        if (targetStrongs) {
          matchedKeyIdx = allKeyWordItems.findIndex(
            (k) => normalizeStrongsKey(k.strongs) === targetStrongs,
          );
        }
        if (matchedKeyIdx < 0 && word.orig) {
          matchedKeyIdx = allKeyWordItems.findIndex((k) => k.orig === word.orig);
        }
        if (
          matchedKeyIdx < 0 &&
          !useCuratedRegionsForKeyWords &&
          typeof word.idx === 'number' &&
          allKeyWordItems[word.idx]
        ) {
          matchedKeyIdx = word.idx;
        }
        if (matchedKeyIdx >= 12) {
          setShowAllWords(true);
        }
        if (matchedKeyIdx >= 0) {
          setSelectedWordIdx(matchedKeyIdx);
          const item = allKeyWordItems[matchedKeyIdx];
          if (item?.region) setSelectedRegionId(item.region.id);
        }
      }
    }

    if (autoHighlightReview && typeof window !== 'undefined') {
      window.setTimeout(() => {
        const bodyEl = bodyRef.current;
        const valBar = bodyEl?.querySelector<HTMLElement>('[data-testid="rps-validation-bar"]');
        if (bodyEl && valBar) {
          const bRect = bodyEl.getBoundingClientRect();
          const vRect = valBar.getBoundingClientRect();
          if (vRect.bottom > bRect.bottom - 8) {
            const delta = vRect.bottom - bRect.bottom + 14;
            bodyEl.scrollBy({ top: delta, behavior: 'smooth' });
          }
        }
      }, 120);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    loadingPixels,
    carouselSlides,
    book.id,
    chapter,
    verse,
    initialManuscriptId,
    initialWordIndex,
    initialWordText,
    autoHighlightReview,
  ]);

  const syncCarouselToWord = (query: PixelLookupQuery, origWordIdx: number | null) => {
    if (carouselSlides.length <= 1) return;
    const currentSlide = carouselSlides[safeActiveSlideIndex];
    if (!currentSlide || currentSlide.kind !== 'pixel') return;

    const currentMatches = getSlideMatchedWordIndices(
      currentSlide.witness,
      query,
      origWordIdx ?? -1,
      useCuratedRegionsForKeyWords,
      null,
    );
    if (currentMatches.length > 0) return;

    const currentMsId = currentSlide.manuscriptId.toLowerCase();
    const siblingIdx = carouselSlides.findIndex((slide, idx) => {
      if (idx === safeActiveSlideIndex || slide.kind !== 'pixel') return false;
      if (slide.manuscriptId.toLowerCase() !== currentMsId) return false;
      return (
        getSlideMatchedWordIndices(
          slide.witness,
          query,
          origWordIdx ?? -1,
          useCuratedRegionsForKeyWords,
          null,
        ).length > 0
      );
    });
    if (siblingIdx >= 0) {
      scrollToSlide(siblingIdx);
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

    const q: PixelLookupQuery = {
      strongs: linkedItem?.strongs ?? null,
      orig: linkedItem?.orig ?? null,
      ancient: linkedItem?.ancient ?? null,
      englishWord: token.cleanLower,
      gloss: linkedItem?.gloss ?? null,
    };
    syncCarouselToWord(q, token.linkedIndex);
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

    const q: PixelLookupQuery = {
      strongs: item.strongs ?? null,
      orig: item.orig ?? null,
      ancient: item.ancient ?? null,
      englishWord: null,
      gloss: item.gloss ?? null,
    };
    syncCarouselToWord(q, idx);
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

  const activePixelWitness: PixelWitnessEntry | null =
    activeSlide?.kind === 'pixel'
      ? activeSlide.witness
      : primaryPixelWitnesses[0] ?? null;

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
    return getSlideMatchedWordIndices(
      activePixelWitness,
      activePixelQuery,
      activeWordIndex,
      useCuratedRegionsForKeyWords,
      clickedCropWord,
    );
  }, [
    activePixelWitness,
    activePixelQuery,
    activeWordIndex,
    useCuratedRegionsForKeyWords,
    clickedCropWord,
  ]);

  const activePixelPrimaryWord: PixelWordEntry | null =
    activePixelWitness && activePixelMatchedIndices.length > 0
      ? activePixelWitness.words[activePixelMatchedIndices[0]] ?? null
      : null;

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

  const textualCriticismInsight = useMemo(
    () => getTextualCriticismInsight(book.id, chapter, verse),
    [book.id, chapter, verse],
  );

  const activeSlideLanguageForInsights =
    activeSlide?.kind === 'pixel'
      ? activeSlide.witness.language
      : activeSlide
        ? manuscriptsById.get(activeSlide.manuscriptId)?.language ?? scriptLanguage
        : scriptLanguage;

  const wordInsights = useMemo(
    () =>
      getWordInsights({
        strongs: activeStrongsCode,
        originalWord:
          activePixelPrimaryWord?.orig || activeWord?.orig || pinnedFocusWord?.originalWord || null,
        ancientWord:
          activePixelPrimaryWord?.fullAncient ||
          activePixelPrimaryWord?.ancient ||
          activeWord?.ancient ||
          null,
        gloss: activePixelPrimaryWord?.gloss || activeWord?.gloss || pinnedFocusWord?.gloss || null,
        manuscriptId: activeSlide?.manuscriptId ?? activePixelWitness?.manuscriptId ?? null,
        language: activeSlideLanguageForInsights,
      }),
    [
      activeStrongsCode,
      activePixelPrimaryWord,
      activeWord,
      pinnedFocusWord,
      activeSlide,
      activePixelWitness,
      activeSlideLanguageForInsights,
    ],
  );

  const getEffectiveWordBox = (
    manuscriptId: string,
    wordIdx: number,
    fallbackPct: PixelBox,
    slideKey?: string,
  ): {
    box: PixelBox;
    record: WordValidationRecord | null;
    localVote: LocalViewerVote | null;
    visualState: WordBoxVisualState;
    stateClass: string;
    badgeLabel: string;
    userVerdict: UserWordVerdict | null;
    isHumanVerified: boolean;
    isForeignProposal: boolean;
    proposedByName: string | null;
  } => {
    const wordKey = `${manuscriptId}:${book.id}:${chapter}:${verse}:${wordIdx}`;
    const record = validationByKey[wordKey] ?? null;
    const localVote = localVotedByKey[wordKey] ?? null;
    const voterUid = getScrollSeekVoterUid();
    const matchedWitness =
      activePixelWitness && activePixelWitness.manuscriptId === manuscriptId
        ? activePixelWitness
        : null;
    const matchedWord = matchedWitness?.words.find((item) => item.idx === wordIdx) ?? null;
    const resolved = resolveWordBoxVisualState(record, localVote, voterUid, {
      status: matchedWord?.status,
      alignerMethod: matchedWord?.alignerMethod,
      precision: matchedWitness?.precision,
    });
    const userProposedBox =
      resolved.userVerdict === 'fix'
        ? (localVote?.proposedBoxPct ??
            localVote?.boxPct ??
            record?.userProposedBoxPct ??
            null)
        : null;
    const proposalBox =
      record?.status === 'proposed' || record?.displayState === 'proposed'
        ? (record.displayBoxPct ?? record.latestProposalBoxPct ?? null)
        : null;

    let box = fallbackPct;
    if (
      editingBoxState &&
      editingBoxState.wordKey === wordKey &&
      (!slideKey || editingBoxState.slideKey === slideKey)
    ) {
      box = editingBoxState.boxPct;
    } else if (resolved.isConfirmed) {
      box =
        record?.validatedBoxPct ??
        record?.displayBoxPct ??
        record?.latestProposalBoxPct ??
        fallbackPct;
    } else if (userProposedBox) {
      box = userProposedBox;
    } else if (proposalBox) {
      box = proposalBox;
    } else if (record?.status === 'validated' && record.validatedBoxPct) {
      box = record.validatedBoxPct;
    } else if (record?.displayBoxPct) {
      box = record.displayBoxPct;
    }

    return {
      box,
      record,
      localVote,
      visualState: resolved.state,
      stateClass: resolved.stateClass,
      badgeLabel: resolved.badgeLabel,
      userVerdict: resolved.userVerdict,
      isHumanVerified: resolved.isConfirmed,
      isForeignProposal: resolved.isForeignProposal,
      proposedByName: resolved.proposedByName,
    };
  };

  const submitViewerValidationVote = async (params: {
    witness: PixelWitnessEntry;
    wordIdx: number;
    origWord: string;
    ancientWord: string;
    translit: string;
    gloss: string;
    englishPhrase: string;
    baseBoxPct: PixelBox;
    verdict: UserWordVerdict;
    proposedBoxPct?: PixelBox;
  }) => {
    const {
      witness,
      wordIdx,
      origWord,
      ancientWord,
      translit,
      gloss,
      englishPhrase,
      baseBoxPct,
      verdict,
      proposedBoxPct,
    } = params;
    const wordKey = `${witness.manuscriptId}:${book.id}:${chapter}:${verse}:${wordIdx}`;
    const proposed =
      verdict === 'fix' && proposedBoxPct ? clampViewerBoxPct(proposedBoxPct) : null;
    const defaultXp = verdict === 'fix' ? 25 : verdict === 'down' ? 10 : 15;
    const seq = (voteSeqByWordRef.current[wordKey] || 0) + 1;
    voteSeqByWordRef.current[wordKey] = seq;

    const prevVote = localVotedByKey[wordKey] ?? null;
    const shouldAwardLocalXp = prevVote?.verdict !== verdict || (verdict === 'fix' && Boolean(proposed));

    // Optimistically persist user vote & proposed box immediately (even offline)
    if (shouldAwardLocalXp) {
      incrementExpeditionXp(defaultXp);
    }
    setLocalVotedByKey((prev) => {
      const next: Record<string, LocalViewerVote> = {
        ...prev,
        [wordKey]: {
          verdict,
          proposedBoxPct: proposed,
          boxPct: proposed ?? undefined,
          xpEarned: defaultXp,
          updatedAt: Date.now(),
        },
      };
      try {
        window.localStorage.setItem(USER_VOTES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    setEditingBoxState(null);
    setSubmittingVoteKey(wordKey);

    try {
      const voterUid = getScrollSeekVoterUid();
      const contributorName = getContributorName();
      const res = await fetch(`${OPS_WORKER_URL}/api/validations/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wordKey,
          verdict,
          ...(verdict === 'fix' && proposed ? { proposedBoxPct: proposed } : {}),
          voterUid,
          contributorName,
          source: 'mobile_viewer',
          wordMeta: {
            wordKey,
            manuscriptId: witness.manuscriptId,
            manuscriptName: witness.manuscriptName,
            siglum: witness.siglum || '',
            dateDisplay: witness.dateDisplay || '',
            language: witness.language || (isHebrewOrAramaic ? 'Hebrew' : 'Greek'),
            folio: witness.folio || '',
            imagePath: witness.imagePath,
            imageWidth: witness.imageWidth || 1200,
            imageHeight: witness.imageHeight || 800,
            bookId: book.id,
            bookName: book.name,
            chapter,
            verse,
            wordIdx,
            origWord: origWord || verseRef,
            ancientWord: ancientWord || origWord || '',
            translit: translit || '',
            gloss: gloss || '',
            fullVerseEn: primaryEnglishDisplay || '',
            englishPhrase: englishPhrase || '',
            precisionSource: witness.precision || 'ai',
            aiBoxPct: baseBoxPct,
          },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          status?: string;
          displayState?: string;
          displayBoxPct?: PixelBox | null;
          effectiveBoxPct?: PixelBox | null;
          latestProposalBoxPct?: PixelBox | null;
          proposedByName?: string | null;
          proposedByUid?: string | null;
          confirmedByNames?: string[];
          needsSecondWitness?: boolean;
          validatedBy?: string | null;
          yesVotes?: number;
          noVotes?: number;
          flagged?: boolean;
          userVerdict?: UserWordVerdict | null;
          userProposedBoxPct?: PixelBox | null;
          xpEarned?: number;
          validatedBoxPct?: PixelBox | null;
        };
        if (data?.ok) {
          invalidateValidationAndCampaignCaches();
        }
        if (data?.ok && voteSeqByWordRef.current[wordKey] === seq) {
          const resolvedXp =
            typeof data.xpEarned === 'number' && data.xpEarned > 0 ? data.xpEarned : defaultXp;
          setValidationByKey((prev) => {
            const prevRec = prev[wordKey];
            const nextValidatedBox = data.validatedBoxPct ?? prevRec?.validatedBoxPct ?? null;
            const nextDisplayBox =
              data.displayBoxPct ??
              nextValidatedBox ??
              data.latestProposalBoxPct ??
              proposed ??
              prevRec?.displayBoxPct ??
              baseBoxPct;
            return {
              ...prev,
              [wordKey]: {
                wordKey,
                manuscriptId: witness.manuscriptId,
                wordIdx,
                status: data.status || prevRec?.status || 'pending_consensus',
                displayState: data.displayState ?? prevRec?.displayState,
                validatedBy: data.validatedBy ?? prevRec?.validatedBy ?? null,
                yesVotes: typeof data.yesVotes === 'number' ? data.yesVotes : prevRec?.yesVotes,
                noVotes: typeof data.noVotes === 'number' ? data.noVotes : prevRec?.noVotes,
                flagged: typeof data.flagged === 'boolean' ? data.flagged : prevRec?.flagged,
                userVerdict: data.userVerdict ?? verdict,
                userProposedBoxPct:
                  data.userProposedBoxPct ?? proposed ?? prevRec?.userProposedBoxPct ?? null,
                aiBoxPct: prevRec?.aiBoxPct || baseBoxPct,
                validatedBoxPct: nextValidatedBox,
                latestProposalBoxPct:
                  data.latestProposalBoxPct ?? proposed ?? prevRec?.latestProposalBoxPct ?? null,
                displayBoxPct: nextDisplayBox,
                effectiveBoxPct: data.effectiveBoxPct ?? nextDisplayBox,
                proposedByName:
                  data.proposedByName !== undefined
                    ? data.proposedByName
                    : verdict === 'fix'
                      ? contributorName
                      : prevRec?.proposedByName ?? null,
                proposedByUid:
                  data.proposedByUid !== undefined
                    ? data.proposedByUid
                    : verdict === 'fix'
                      ? voterUid
                      : prevRec?.proposedByUid ?? null,
                confirmedByNames: Array.isArray(data.confirmedByNames)
                  ? data.confirmedByNames
                  : prevRec?.confirmedByNames,
                needsSecondWitness:
                  typeof data.needsSecondWitness === 'boolean'
                    ? data.needsSecondWitness
                    : prevRec?.needsSecondWitness,
              },
            };
          });
          if (resolvedXp !== defaultXp) {
            setLocalVotedByKey((prev) => {
              const cur = prev[wordKey];
              if (!cur) return prev;
              const next = {
                ...prev,
                [wordKey]: { ...cur, xpEarned: resolvedXp },
              };
              try {
                window.localStorage.setItem(USER_VOTES_STORAGE_KEY, JSON.stringify(next));
              } catch {
                // ignore storage errors
              }
              return next;
            });
          }
          if (verdict === 'fix') {
            void trackEngagementEvent('propose_mapping_fix', {
              source: 'mobile_viewer',
              wordKey,
              bookId: book.id,
              chapter,
              verse,
            });
          } else if (verdict === 'yes') {
            void trackEngagementEvent('validate_word', {
              source: 'mobile_viewer',
              wordKey,
              bookId: book.id,
              chapter,
              verse,
            });
          }
        }
      }
    } catch {
      // Silent offline fallback: optimistic local state already saved
    } finally {
      if (voteSeqByWordRef.current[wordKey] === seq) {
        setSubmittingVoteKey((cur) => (cur === wordKey ? null : cur));
      }
    }
  };

  const handleViewportPointerDown = (
    key: string,
    vpEl: HTMLElement | null,
    e: React.PointerEvent<HTMLElement>,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('.rps-zoom-controls, .rps-corner-toggle')) {
      return;
    }

    let ptrMap = activePointersRef.current.get(key);
    if (!ptrMap) {
      ptrMap = new Map();
      activePointersRef.current.set(key, ptrMap);
    }
    ptrMap.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (ptrMap.size === 2) {
      // Cancel any accidental 1-finger box drag/resize immediately and restore pre-drag snapshot
      if (boxDragRef.current) {
        const snapshot = boxDragRef.current.preDragSnapshot;
        boxDragRef.current = null;
        setEditingBoxState((prev) => (prev ? { ...prev, boxPct: snapshot } : null));
      }
      suppressNextClickUntilRef.current[key] = performance.now() + 500;
      const pts = Array.from(ptrMap.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const rect = vpEl?.getBoundingClientRect();
      const cur = viewportZoomRef.current[key] ?? DEFAULT_VIEWPORT_ZOOM;
      gestureSessionRef.current = {
        key,
        mode: 'pinch',
        panStartX: 0,
        panStartY: 0,
        startPanX: cur.panX,
        startPanY: cur.panY,
        pinchStartDist: dist,
        pinchStartZoom: cur.zoom,
        pinchStartPanX: cur.panX,
        pinchStartPanY: cur.panY,
        pinchStartMidX: (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0),
        pinchStartMidY: (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0),
        movedDist: 10,
      };
      return;
    }

    if (ptrMap.size === 1) {
      if (boxDragRef.current && boxDragRef.current.slideKey === key) return;
      const cur = viewportZoomRef.current[key] ?? DEFAULT_VIEWPORT_ZOOM;
      if (cur.zoom > 1.02) {
        gestureSessionRef.current = {
          key,
          mode: 'pan',
          panStartX: e.clientX,
          panStartY: e.clientY,
          startPanX: cur.panX,
          startPanY: cur.panY,
          pinchStartDist: 0,
          pinchStartZoom: cur.zoom,
          pinchStartPanX: cur.panX,
          pinchStartPanY: cur.panY,
          pinchStartMidX: 0,
          pinchStartMidY: 0,
          movedDist: 0,
        };
      }
    }
  };

  const handleViewportPointerMove = (
    key: string,
    vpEl: HTMLElement | null,
    clientX: number,
    clientY: number,
    pointerId: number,
  ) => {
    const ptrMap = activePointersRef.current.get(key);
    if (!ptrMap || !ptrMap.has(pointerId)) return;
    ptrMap.set(pointerId, { x: clientX, y: clientY });

    if (
      boxDragRef.current &&
      boxDragRef.current.slideKey === key &&
      boxDragRef.current.pointerId === pointerId &&
      ptrMap.size < 2
    ) {
      return;
    }

    const session = gestureSessionRef.current;
    if (!session || session.key !== key) return;
    const rect = vpEl?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;

    if (session.mode === 'pinch' && ptrMap.size >= 2) {
      const pts = Array.from(ptrMap.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      const nextZoom = Math.max(
        1,
        Math.min(5, session.pinchStartZoom * (dist / Math.max(10, session.pinchStartDist))),
      );
      const lx = (session.pinchStartMidX - session.pinchStartPanX) / session.pinchStartZoom;
      const ly = (session.pinchStartMidY - session.pinchStartPanY) / session.pinchStartZoom;
      const nextPanX = midX - lx * nextZoom;
      const nextPanY = midY - ly * nextZoom;
      suppressNextClickUntilRef.current[key] = performance.now() + 500;
      setZoomStateForKey(key, clampZoomPan(nextZoom, nextPanX, nextPanY, rect.width, rect.height));
    } else if (session.mode === 'pan' && ptrMap.size === 1) {
      const dx = clientX - session.panStartX;
      const dy = clientY - session.panStartY;
      const dist = Math.hypot(dx, dy);
      session.movedDist = Math.max(session.movedDist, dist);
      if (dist > 4) {
        suppressNextClickUntilRef.current[key] = performance.now() + 450;
      }
      const cur = viewportZoomRef.current[key] ?? DEFAULT_VIEWPORT_ZOOM;
      setZoomStateForKey(
        key,
        clampZoomPan(cur.zoom, session.startPanX + dx, session.startPanY + dy, rect.width, rect.height),
      );
    }
  };

  const handleViewportPointerUp = (key: string, pointerId: number) => {
    const ptrMap = activePointersRef.current.get(key);
    if (!ptrMap || !ptrMap.has(pointerId)) return;
    ptrMap.delete(pointerId);

    if (ptrMap.size === 0) {
      activePointersRef.current.delete(key);
      if (gestureSessionRef.current?.key === key) {
        gestureSessionRef.current = null;
      }
      return;
    }

    if (
      ptrMap.size === 1 &&
      gestureSessionRef.current?.key === key &&
      gestureSessionRef.current.mode === 'pinch'
    ) {
      const [rem] = Array.from(ptrMap.values());
      const cur = viewportZoomRef.current[key] ?? DEFAULT_VIEWPORT_ZOOM;
      if (cur.zoom > 1.02) {
        gestureSessionRef.current = {
          ...gestureSessionRef.current,
          mode: 'pan',
          panStartX: rem.x,
          panStartY: rem.y,
          startPanX: cur.panX,
          startPanY: cur.panY,
          movedDist: 10,
        };
      } else {
        gestureSessionRef.current = null;
      }
    }
  };

  // Window pointer fallback + non-passive wheel/touchmove listeners for zoomable viewports
  useEffect(() => {
    if (!isOpen) return;

    const onWindowPointerMove = (e: PointerEvent) => {
      const session = gestureSessionRef.current;
      if (!session) return;
      const entry = zoomableViewportElsRef.current[session.key];
      const vpEl = entry?.el ?? null;
      if (vpEl && e.target instanceof Node && vpEl.contains(e.target)) return;
      handleViewportPointerMove(session.key, vpEl, e.clientX, e.clientY, e.pointerId);
    };

    const onWindowPointerUp = (e: PointerEvent) => {
      for (const [key, ptrMap] of activePointersRef.current.entries()) {
        if (!ptrMap.has(e.pointerId)) continue;
        const entry = zoomableViewportElsRef.current[key];
        const vpEl = entry?.el ?? null;
        if (vpEl && e.target instanceof Node && vpEl.contains(e.target)) continue;
        handleViewportPointerUp(key, e.pointerId);
      }
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);

    const cleanups: Array<() => void> = [];
    for (const [key, meta] of Object.entries(zoomableViewportElsRef.current)) {
      const el = meta?.el;
      if (!el) continue;

      const onWheel = (e: globalThis.WheelEvent) => {
        const cur = viewportZoomRef.current[key] ?? DEFAULT_VIEWPORT_ZOOM;
        const shouldZoom =
          e.ctrlKey ||
          meta.isEditing ||
          (meta.isFullFolio && (e.deltaY < 0 || cur.zoom > 1.02));
        if (!shouldZoom) return;
        e.preventDefault();
        e.stopPropagation();
        const factor = Math.exp(-e.deltaY * 0.006);
        const nextZoom = Math.max(1, Math.min(5, cur.zoom * factor));
        applyZoomAroundClientPoint(key, el, nextZoom, e.clientX, e.clientY);
      };

      const onTouchMove = (e: TouchEvent) => {
        const cur = viewportZoomRef.current[key] ?? DEFAULT_VIEWPORT_ZOOM;
        const ptrCount = activePointersRef.current.get(key)?.size ?? 0;
        if (e.touches.length >= 2 || ptrCount >= 2 || cur.zoom > 1.02 || meta.isEditing) {
          if (e.cancelable) e.preventDefault();
        }
      };

      el.addEventListener('wheel', onWheel, { passive: false });
      el.addEventListener('touchmove', onTouchMove, { passive: false });
      cleanups.push(() => {
        el.removeEventListener('wheel', onWheel);
        el.removeEventListener('touchmove', onTouchMove);
      });
    }

    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
      for (const fn of cleanups) fn();
    };
  });

  const renderZoomControls = (
    key: string,
    vpEl: HTMLElement | null,
    opts: { isActive: boolean; isFullFolio: boolean; isEditing: boolean; inLightbox?: boolean },
  ) => {
    const zState = viewportZoomMap[key] ?? DEFAULT_VIEWPORT_ZOOM;
    const isZoomed = zState.zoom > 1.02;
    if (!isZoomed && !opts.isEditing && !opts.isFullFolio) {
      return null;
    }
    const testId = opts.inLightbox
      ? 'rps-zoom-controls'
      : opts.isActive && !qumranLightbox
        ? 'rps-zoom-controls'
        : undefined;
    return (
      <div
        className={`rps-zoom-hud${opts.inLightbox ? ' is-lightbox' : ''}`}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="rps-zoom-controls"
          data-testid={testId}
          role="group"
          aria-label="Manuscript zoom controls"
        >
          <button
            type="button"
            className="rps-zoom-btn"
            aria-label="Zoom out"
            disabled={zState.zoom <= 1.02}
            onClick={(e) => {
              e.stopPropagation();
              void hapticSelection();
              const next = zState.zoom / 1.35;
              applyZoomAroundClientPoint(key, vpEl, next <= 1.08 ? 1 : next);
            }}
          >
            −
          </button>
          <button
            type="button"
            className={`rps-zoom-readout${isZoomed ? ' is-resettable' : ''}`}
            aria-label={
              isZoomed ? `Reset zoom from ${zState.zoom.toFixed(1)}×` : 'Zoom level 1.0×'
            }
            onClick={(e) => {
              e.stopPropagation();
              if (!isZoomed) return;
              void hapticSelection();
              resetZoomStateForKey(key);
            }}
          >
            <span>{zState.zoom.toFixed(1)}×</span>
            {isZoomed && <span className="rps-zoom-reset-label">Reset</span>}
          </button>
          <button
            type="button"
            className="rps-zoom-btn"
            aria-label="Zoom in"
            disabled={zState.zoom >= 4.98}
            onClick={(e) => {
              e.stopPropagation();
              void hapticSelection();
              applyZoomAroundClientPoint(key, vpEl, Math.max(1.5, zState.zoom * 1.35));
            }}
          >
            +
          </button>
        </div>
        <span className="rps-zoom-hint">Pinch to zoom · Drag to pan</span>
      </div>
    );
  };

  if (!isOpen) return null;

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

  const sheetTransformParts: string[] = [];
  if (dragY > 0) sheetTransformParts.push(`translateY(${dragY}px)`);
  if (pinchScale < 1) sheetTransformParts.push(`scale(${pinchScale.toFixed(4)})`);
  const sheetStyle: React.CSSProperties | undefined =
    sheetTransformParts.length > 0 || pinchOpacity < 1
      ? {
          ...(sheetTransformParts.length > 0 ? { transform: sheetTransformParts.join(' ') } : {}),
          ...(pinchOpacity < 1 ? { opacity: Number(pinchOpacity.toFixed(3)) } : {}),
        }
      : undefined;

  return createPortal(
    <div
      className="rps-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Verse Provenance for ${verseRef}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          void hapticLight();
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        className={`rps-sheet ${isDragging || isPinchingOut ? 'is-dragging' : 'is-settling'}${
          isPinchingOut ? ' is-pinching-out' : ''
        }${sheetEntered ? ' is-entered' : ''}`}
        data-testid="reverse-provenance-sheet"
        data-pinch-zooming={isPinchingOut ? 'true' : 'false'}
        style={sheetStyle}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && e.animationName === 'rpsSlideUp') {
            setSheetEntered(true);
          }
        }}
      >
        {/* Clean Drag Handle + Minimal Verse Header */}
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
              <h2 className="rps-verse-title" data-testid="rps-verse-title">{verseRef}</h2>
              <div className="rps-header-meta">
                <span>{book.testament}</span>
                <span className="rps-meta-dot">·</span>
                <span>{book.category}</span>
                <span className="rps-meta-dot">·</span>
                <span>{scriptLanguage}</span>
                <span className="rps-meta-dot">·</span>
                <span>{translationShortLabel}</span>
              </div>
            </div>

            <button
              type="button"
              className="rps-close-btn"
              onClick={() => {
                void hapticLight();
                onClose();
              }}
              aria-label="Close provenance view"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {/* Calm Linear Editorial Body */}
        <div className="rps-body no-scrollbar" ref={bodyRef}>
          <div className="rps-linear-flow">
            {/* ================================================================
                SECTION 1 (PRIMARY HERO): ENGLISH VERSE → SWIPEABLE WORD-PICTURE CAROUSEL → LEXICON
               ================================================================ */}
            <section
              className="rps-section rps-section--first"
              aria-label="Verse Word Study and Ancient Manuscripts"
              data-testid="rps-layer-2"
            >
              {/* 1A. Compact English Verse (100% of words tappable!) */}
              {loadingEnglish && !primaryEnglishDisplay ? (
                <p className="rps-muted-note">Loading {translationShortLabel} verse text…</p>
              ) : primaryEnglishDisplay ? (
                <div className="rps-verse-hero">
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
                          data-testid={`rps-eng-word-${tok.wordOrdinal ?? idx}`}
                          data-linked-word-idx={tok.linkedIndex ?? undefined}
                          className={`rps-verse-word ${isLinked ? 'is-linked' : ''} ${
                            isActive ? 'is-active' : ''
                          }`}
                          onClick={() => handleTapEnglishWord(tok, idx)}
                        >
                          {tok.text}
                        </button>
                      );
                    })}
                  </p>
                  <p className="rps-word-hint">
                    Tap any word to zoom right onto it in the ancient manuscripts below.
                  </p>
                  {(bookFallbackNotice || bookPartialNotice) && (
                    <p className="rps-muted-note" role="status" data-testid="rps-translation-notice">
                      {bookFallbackNotice || bookPartialNotice}
                    </p>
                  )}
                </div>
              ) : (
                <p className="rps-muted-note">
                  English verse text unavailable for {verseRef}.
                </p>
              )}

              {omittedInWitnesses.length > 0 && (
                <p className="rps-omitted-line" role="note">
                  <AlertTriangle size={13} className="rps-omitted-icon" aria-hidden="true" />
                  <span>
                    {omittedInWitnesses
                      .map((id) => manuscriptsById.get(id)?.name || id)
                      .join(', ')}{' '}
                    {omittedInWitnesses.length === 1 ? 'omits' : 'omit'} {verseRef} in the
                    original firsthand text.
                  </span>
                </p>
              )}

              {/* 1B. Swipeable Ancient Manuscript Photo Carousel (Primary Visual Hero) */}
              {loadingPixels && carouselSlides.length === 0 ? (
                <p className="rps-muted-note">Loading ancient manuscript photographs…</p>
              ) : carouselSlides.length > 0 ? (
                <div className="rps-carousel-wrap" data-testid="rps-pixel-inspector">
                  {carouselSlides.length > 1 && (
                    <div className="rps-carousel-bar">
                      <span className="rps-carousel-counter" data-testid="rps-carousel-counter">
                        <strong>
                          {safeActiveSlideIndex + 1} of {carouselSlides.length}
                        </strong>{' '}
                        ancient sources
                        <span className="rps-carousel-swipe-cue">
                          {safeActiveSlideIndex < carouselSlides.length - 1
                            ? ' · Swipe →'
                            : ' · ← Swipe'}
                        </span>
                      </span>

                      <div className="rps-carousel-arrows">
                        <button
                          type="button"
                          className="rps-carousel-arrow-btn"
                          disabled={safeActiveSlideIndex === 0}
                          onClick={() => {
                            void hapticSelection();
                            scrollToSlide(safeActiveSlideIndex - 1);
                          }}
                          aria-label="Previous ancient source"
                        >
                          <ChevronLeft size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="rps-carousel-arrow-btn"
                          disabled={safeActiveSlideIndex >= carouselSlides.length - 1}
                          onClick={() => {
                            void hapticSelection();
                            scrollToSlide(safeActiveSlideIndex + 1);
                          }}
                          aria-label="Next ancient source"
                        >
                          <ChevronRight size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div
                    ref={carouselRef}
                    className={`rps-carousel-track no-scrollbar ${
                      carouselSlides.length === 1 ? 'is-single' : ''
                    } ${
                      (activeSlide ? (viewportZoomMap[activeSlide.key]?.zoom ?? 1) > 1.02 : false) ||
                      Boolean(editingBoxState)
                        ? 'is-zoom-locked'
                        : ''
                    }`}
                    data-testid="rps-manuscript-carousel"
                    role="region"
                    aria-roledescription="carousel"
                    aria-label={`Ancient manuscript witnesses for ${verseRef}`}
                    onScroll={handleCarouselScroll}
                  >
                    {carouselSlides.map((slide, sIdx) => {
                      const isActiveSlide = sIdx === safeActiveSlideIndex;
                      const slideViewMode = slideViewModes[slide.key] ?? 'zoomed';
                      const toggleSlideViewMode = () => {
                        void hapticSelection();
                        resetZoomStateForKey(slide.key);
                        setSlideViewModes((prev) => ({
                          ...prev,
                          [slide.key]: (prev[slide.key] ?? 'zoomed') === 'zoomed' ? 'full' : 'zoomed',
                        }));
                      };

                      if (slide.kind === 'qumran-photo') {
                        return (
                          <article
                            key={slide.key}
                            data-slide-idx={sIdx}
                            data-manuscript-id={slide.manuscriptId}
                            className={`rps-carousel-slide ${isActiveSlide ? 'is-active' : ''}`}
                          >
                            <div className="rps-slide-head">
                              <div className="rps-slide-title-row">
                                <strong className="rps-slide-name">{slide.title}</strong>
                                {slide.dateDisplay && (
                                  <span className="rps-slide-date"> · {slide.dateDisplay}</span>
                                )}
                              </div>
                              {slide.folioLabel && (
                                <span className="rps-slide-folio">{slide.folioLabel}</span>
                              )}
                            </div>

                            <button
                              type="button"
                              className="rps-qumran-photo-btn"
                              data-testid="rps-qumran-photo-preview"
                              onClick={() => {
                                void hapticSelection();
                                resetZoomStateForKey('qumran-lightbox');
                                setQumranLightbox({
                                  manuscript: slide.manuscript,
                                  caveLabel: slide.caveLabel || 'Qumran · Judean Desert',
                                  coverageLabel: slide.coverageLabel,
                                  olderThanName: slide.olderThanName,
                                });
                              }}
                              aria-label={`Zoom photograph of ${slide.manuscript.name}`}
                            >
                              <img
                                src={resolveAssetUrl(slide.imagePath)}
                                alt={`${slide.title} — Dead Sea Scroll witness for ${verseRef}`}
                                className="rps-qumran-photo-img"
                                data-testid="rps-qumran-scroll-img"
                                loading="eager"
                                decoding="async"
                                onError={() =>
                                  setFailedQumranPhotos((prev) => ({
                                    ...prev,
                                    [slide.manuscript.id]: true,
                                  }))
                                }
                              />
                              <span className="rps-corner-toggle" aria-hidden="true">
                                <ZoomIn size={11} />
                                <span>Zoom</span>
                              </span>
                            </button>

                            <div className="rps-qumran-subline">
                              <span>
                                {slide.coverageLabel
                                  ? `Covers ${book.abbreviation} ${slide.coverageLabel}`
                                  : stripDatesFromText(slide.manuscript.name)}
                                {slide.imageCredit ? ` · ${slide.imageCredit}` : ''}
                              </span>
                              {onOpenIntermediarySource && (
                                <button
                                  type="button"
                                  className="rps-inline-link is-muted"
                                  data-testid="rps-earliest-attestation-btn"
                                  onClick={() => {
                                    void hapticSelection();
                                    onOpenIntermediarySource(slide.targetSourceId);
                                  }}
                                >
                                  <span>About this source</span>
                                  <ArrowRight size={11} aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      }

                      if (slide.kind === 'pixel') {
                        const w = slide.witness;
                        const slideMatchedIndices = getSlideMatchedWordIndices(
                          w,
                          activePixelQuery,
                          activeWordIndex,
                          useCuratedRegionsForKeyWords,
                          clickedCropWord,
                        );
                        // Use persisted/validated/proposed boxes (not in-flight drag box) so viewport stays steady while dragging
                        const voterUidForCrop = getScrollSeekVoterUid();
                        const cropWitness: PixelWitnessEntry = {
                          ...w,
                          words: w.words.map((wd) => {
                            const wKey = `${w.manuscriptId}:${book.id}:${chapter}:${verse}:${wd.idx}`;
                            const rec = validationByKey[wKey] ?? null;
                            const lv = localVotedByKey[wKey] ?? null;
                            const resState = resolveWordBoxVisualState(rec, lv, voterUidForCrop, {
                              status: wd.status,
                              alignerMethod: wd.alignerMethod,
                              precision: w.precision,
                            });
                            const userFixed =
                              resState.userVerdict === 'fix'
                                ? (lv?.proposedBoxPct ?? lv?.boxPct ?? rec?.userProposedBoxPct ?? null)
                                : null;
                            const proposalBox =
                              rec?.status === 'proposed' || rec?.displayState === 'proposed'
                                ? (rec.displayBoxPct ?? rec.latestProposalBoxPct ?? null)
                                : null;
                            const steadyPct =
                              (resState.isConfirmed
                                ? (rec?.validatedBoxPct ?? rec?.displayBoxPct ?? rec?.latestProposalBoxPct)
                                : null) ??
                              userFixed ??
                              proposalBox ??
                              rec?.displayBoxPct ??
                              wd.pct;
                            return steadyPct === wd.pct ? wd : { ...wd, pct: steadyPct };
                          }),
                        };
                        const slideCrop = computePixelCropViewport(
                          cropWitness,
                          slideMatchedIndices,
                          slideViewMode,
                          imgAspectMap[w.imagePath],
                        );
                        const slidePrimaryWord: PixelWordEntry | null =
                          slideMatchedIndices.length > 0
                            ? w.words[slideMatchedIndices[0]] ?? null
                            : null;
                        const cleanCredit = stripDatesFromText(w.imageCredit);

                        const verifyTarget = slidePrimaryWord
                          ? {
                              wordIdx: slidePrimaryWord.idx,
                              basePct: slidePrimaryWord.pct,
                              origWord: slidePrimaryWord.orig,
                              ancientWord:
                                slidePrimaryWord.fullAncient || slidePrimaryWord.ancient || '',
                              translit: slidePrimaryWord.translit || '',
                              gloss: slidePrimaryWord.gloss || '',
                              englishPhrase: slidePrimaryWord.englishPhraseMatch || '',
                            }
                          : w.words.length > 0
                            ? {
                                wordIdx: w.words[0].idx,
                                basePct: w.words[0].pct,
                                origWord: w.words[0].orig,
                                ancientWord: w.words[0].fullAncient || w.words[0].ancient || '',
                                translit: w.words[0].translit || '',
                                gloss: w.words[0].gloss || '',
                                englishPhrase: w.words[0].englishPhraseMatch || '',
                              }
                            : w.verseBoxPct
                              ? {
                                  wordIdx: 0,
                                  basePct: w.verseBoxPct,
                                  origWord: ancientScriptDisplay || verseRef,
                                  ancientWord: ancientScriptDisplay || '',
                                  translit: '',
                                  gloss: primaryEnglishDisplay || verseRef,
                                  englishPhrase: '',
                                }
                              : null;

                        const verifyWordKey = verifyTarget
                          ? `${w.manuscriptId}:${book.id}:${chapter}:${verse}:${verifyTarget.wordIdx}`
                          : null;
                        const verifyEffective =
                          verifyTarget && verifyWordKey
                            ? getEffectiveWordBox(
                                w.manuscriptId,
                                verifyTarget.wordIdx,
                                verifyTarget.basePct,
                                slide.key,
                              )
                            : null;
                        const isEditingThisSlide = Boolean(
                          editingBoxState &&
                            verifyWordKey &&
                            editingBoxState.slideKey === slide.key &&
                            editingBoxState.wordKey === verifyWordKey,
                        );
                        const isSubmittingVote = Boolean(
                          verifyWordKey && submittingVoteKey === verifyWordKey,
                        );

                        const slideZoomState = viewportZoomMap[slide.key] ?? DEFAULT_VIEWPORT_ZOOM;
                        const isSlideZoomed = slideZoomState.zoom > 1.02;

                        const startEditDrag = (
                          e: React.PointerEvent<HTMLElement>,
                          mode: 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w',
                        ) => {
                          if (!editingBoxState) return;
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          if (boxDragRef.current) return;
                          const slidePtrs = activePointersRef.current.get(slide.key);
                          if (slidePtrs && slidePtrs.size >= 2) {
                            // Two fingers are on the viewport -> let viewport handle pinch!
                            return;
                          }
                          e.stopPropagation();
                          e.preventDefault();
                          try {
                            e.currentTarget.setPointerCapture?.(e.pointerId);
                          } catch {
                            // Ignore synthetic pointer capture errors
                          }
                          const vpEl = pixelViewportRefs.current[slide.key];
                          const vpRect = vpEl?.getBoundingClientRect();
                          const stageRect = pixelStageRefs.current[slide.key]?.getBoundingClientRect();
                          if ((!stageRect || !stageRect.width) && (!vpRect || !vpRect.width)) return;
                          const stageW =
                            stageRect && stageRect.width > 0
                              ? stageRect.width
                              : ((vpRect?.width || 300) * 100 * slideZoomState.zoom) / slideCrop.cropW;
                          const stageH =
                            stageRect && stageRect.height > 0
                              ? stageRect.height
                              : ((vpRect?.height || 220) * 100 * slideZoomState.zoom) / slideCrop.cropH;
                          boxDragRef.current = {
                            pointerId: e.pointerId,
                            slideKey: slide.key,
                            mode,
                            startX: e.clientX,
                            startY: e.clientY,
                            startBox: { ...editingBoxState.boxPct },
                            preDragSnapshot: { ...editingBoxState.boxPct },
                            stageW,
                            stageH,
                            moved: false,
                          };
                        };

                        return (
                          <article
                            key={slide.key}
                            data-slide-idx={sIdx}
                            data-manuscript-id={slide.manuscriptId}
                            className={`rps-carousel-slide ${isActiveSlide ? 'is-active' : ''}`}
                          >
                            <div className="rps-slide-head">
                              <div className="rps-slide-title-row">
                                <strong className="rps-slide-name">{slide.title}</strong>
                                {slide.dateDisplay && (
                                  <span className="rps-slide-date"> · {slide.dateDisplay}</span>
                                )}
                              </div>
                              {slide.folioLabel && (
                                <span className="rps-slide-folio">{slide.folioLabel}</span>
                              )}
                            </div>

                            <div
                              ref={(el) => {
                                pixelViewportRefs.current[slide.key] = el;
                                zoomableViewportElsRef.current[slide.key] = {
                                  el,
                                  isFullFolio: slideViewMode === 'full',
                                  isEditing: isEditingThisSlide,
                                };
                              }}
                              className={`rps-pixel-viewport${isSlideZoomed ? ' is-zoomed' : ''}${
                                isEditingThisSlide ? ' is-editing-box' : ''
                              }`}
                              data-testid={
                                isActiveSlide ? 'rps-pixel-viewport' : `rps-pixel-viewport-${sIdx}`
                              }
                              data-view-mode={slideViewMode}
                              data-zoom-level={slideZoomState.zoom.toFixed(2)}
                              data-manuscript-id={w.manuscriptId}
                              style={{ aspectRatio: String(slideCrop.viewportAspect) }}
                              onPointerDown={(e) =>
                                handleViewportPointerDown(
                                  slide.key,
                                  pixelViewportRefs.current[slide.key],
                                  e,
                                )
                              }
                              onPointerMove={(e) =>
                                handleViewportPointerMove(
                                  slide.key,
                                  pixelViewportRefs.current[slide.key],
                                  e.clientX,
                                  e.clientY,
                                  e.pointerId,
                                )
                              }
                              onPointerUp={(e) => handleViewportPointerUp(slide.key, e.pointerId)}
                              onPointerCancel={(e) => handleViewportPointerUp(slide.key, e.pointerId)}
                              onClick={() => {
                                if (
                                  (suppressNextClickUntilRef.current[slide.key] ?? 0) >
                                  performance.now()
                                ) {
                                  return;
                                }
                                if (!isEditingThisSlide) toggleSlideViewMode();
                              }}
                            >
                              <div
                                className="rps-zoom-layer"
                                style={{
                                  transform: `translate3d(${slideZoomState.panX}px, ${slideZoomState.panY}px, 0) scale(${slideZoomState.zoom})`,
                                }}
                              >
                                <div
                                  ref={(el) => {
                                    pixelStageRefs.current[slide.key] = el;
                                  }}
                                  className="rps-pixel-stage"
                                  style={{
                                    width: `${(100 / slideCrop.cropW) * 100}%`,
                                    height: `${(100 / slideCrop.cropH) * 100}%`,
                                    left: `${(-slideCrop.cropX / slideCrop.cropW) * 100}%`,
                                    top: `${(-slideCrop.cropY / slideCrop.cropH) * 100}%`,
                                  }}
                                >
                                  <img
                                    src={resolveAssetUrl(w.imagePath)}
                                    alt={`${slide.title} (${verseRef})`}
                                    className="rps-pixel-img"
                                    draggable={false}
                                    onLoad={(e) => handleImageLoad(w.imagePath, e)}
                                  />

                                  {(slideViewMode === 'full' || slideMatchedIndices.length === 0) &&
                                    w.verseBoxPct &&
                                    w.words.length > 0 && (
                                      <div
                                        className="rps-pixel-verse-frame"
                                        style={{
                                          left: `${w.verseBoxPct.x}%`,
                                          top: `${w.verseBoxPct.y}%`,
                                          width: `${w.verseBoxPct.w}%`,
                                          height: `${w.verseBoxPct.h}%`,
                                        }}
                                        aria-hidden="true"
                                      />
                                    )}

                                  <div className="rps-pixel-overlay">
                                    {w.words.length === 0 && w.verseBoxPct && verifyEffective && (
                                      <div
                                        className={`rps-pixel-word-box is-matched ${verifyEffective.stateClass} ${
                                          verifyEffective.isHumanVerified ? 'is-human-verified' : ''
                                        } ${isEditingThisSlide ? 'is-editing-hidden' : ''}`}
                                        style={{
                                          left: `${verifyEffective.box.x}%`,
                                          top: `${verifyEffective.box.y}%`,
                                          width: `${verifyEffective.box.w}%`,
                                          height: `${verifyEffective.box.h}%`,
                                        }}
                                        data-matched="true"
                                        data-validation-state={verifyEffective.visualState}
                                        data-human-verified={verifyEffective.isHumanVerified ? 'true' : 'false'}
                                      />
                                    )}
                                    {w.words.map((wd, wIdx) => {
                                      const isMatched = slideMatchedIndices.includes(wIdx);
                                      const isPrimaryFallback =
                                        slideMatchedIndices.length === 0 && wIdx === 0;
                                      const isActiveWordBox = isMatched || isPrimaryFallback;
                                      const eff = getEffectiveWordBox(
                                        w.manuscriptId,
                                        wd.idx,
                                        wd.pct,
                                        slide.key,
                                      );
                                      const boxStyle: React.CSSProperties = {
                                        left: `${eff.box.x}%`,
                                        top: `${eff.box.y}%`,
                                        width: `${eff.box.w}%`,
                                        height: `${eff.box.h}%`,
                                      };
                                      const wordBoxScript = formatManuscriptWordScript(
                                        wd.ancient || wd.orig,
                                        w.manuscriptId,
                                        w.language,
                                      );
                                      const isBeingEditedWord =
                                        isEditingThisSlide &&
                                        verifyTarget &&
                                        wd.idx === verifyTarget.wordIdx;
                                      return (
                                        <button
                                          key={`${wd.idx}-${wIdx}-${wd.line ?? 0}`}
                                          type="button"
                                          className={`rps-pixel-word-box ${
                                            isActiveWordBox ? `is-matched ${eff.stateClass}` : ''
                                          } ${eff.isHumanVerified ? 'is-human-verified' : ''} ${
                                            isBeingEditedWord ? 'is-editing-hidden' : ''
                                          }`}
                                          style={boxStyle}
                                          data-word-idx={wIdx}
                                          data-canonical-word-idx={wd.idx}
                                          data-matched={isActiveWordBox ? 'true' : 'false'}
                                          data-validation-state={isActiveWordBox ? eff.visualState : undefined}
                                          data-ancient={formatManuscriptWordScript(
                                            wd.ancient,
                                            w.manuscriptId,
                                            w.language,
                                          )}
                                          data-human-verified={eff.isHumanVerified ? 'true' : 'false'}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (
                                              (suppressNextClickUntilRef.current[slide.key] ?? 0) >
                                              performance.now()
                                            ) {
                                              return;
                                            }
                                            if (isEditingThisSlide) return;
                                            if (!isActiveSlide) scrollToSlide(sIdx);
                                            handleSelectCropWord(w, wIdx);
                                          }}
                                          aria-label={`${wordBoxScript} — ${wd.gloss}${
                                            wd.strongs ? ` (${wd.strongs})` : ''
                                          }`}
                                          title={`${wordBoxScript} · "${wd.gloss}"`}
                                        />
                                      );
                                    })}
                                  </div>

                                  {isEditingThisSlide && editingBoxState && (
                                    <div
                                      className="rps-verify-edit-overlay"
                                      data-testid="rps-verify-edit-overlay"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (
                                          boxDragRef.current ||
                                          (suppressNextClickUntilRef.current[slide.key] ?? 0) >
                                            performance.now()
                                        ) {
                                          return;
                                        }
                                        const stageEl = pixelStageRefs.current[slide.key];
                                        const stageRect = stageEl?.getBoundingClientRect();
                                        if (!stageRect || !stageRect.width || !stageRect.height) return;
                                        const fullX =
                                          ((e.clientX - stageRect.left) / stageRect.width) * 100;
                                        const fullY =
                                          ((e.clientY - stageRect.top) / stageRect.height) * 100;
                                        setEditingBoxState((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                boxPct: clampViewerBoxPct({
                                                  x: fullX - prev.boxPct.w / 2,
                                                  y: fullY - prev.boxPct.h / 2,
                                                  w: prev.boxPct.w,
                                                  h: prev.boxPct.h,
                                                }),
                                              }
                                            : null,
                                        );
                                      }}
                                    >
                                      <div
                                        className="rps-verify-edit-box"
                                        data-testid="rps-verify-edit-box"
                                        style={{
                                          left: `${editingBoxState.boxPct.x}%`,
                                          top: `${editingBoxState.boxPct.y}%`,
                                          width: `${editingBoxState.boxPct.w}%`,
                                          height: `${editingBoxState.boxPct.h}%`,
                                        }}
                                        onClick={(e) => e.stopPropagation()}
                                        onPointerDown={(e) => {
                                          if (
                                            (e.target as HTMLElement | null)?.closest(
                                              '.rps-verify-corner, .rps-verify-edge',
                                            )
                                          ) {
                                            return;
                                          }
                                          startEditDrag(e, 'move');
                                        }}
                                      >
                                        <div
                                          className="rps-verify-edge is-n"
                                          data-testid="rps-verify-edge-n"
                                          onPointerDown={(e) => startEditDrag(e, 'n')}
                                        />
                                        <div
                                          className="rps-verify-edge is-s"
                                          data-testid="rps-verify-edge-s"
                                          onPointerDown={(e) => startEditDrag(e, 's')}
                                        />
                                        <div
                                          className="rps-verify-edge is-e"
                                          data-testid="rps-verify-edge-e"
                                          onPointerDown={(e) => startEditDrag(e, 'e')}
                                        />
                                        <div
                                          className="rps-verify-edge is-w"
                                          data-testid="rps-verify-edge-w"
                                          onPointerDown={(e) => startEditDrag(e, 'w')}
                                        />
                                        <div
                                          className="rps-verify-corner is-nw"
                                          data-testid="rps-verify-corner-nw"
                                          onPointerDown={(e) => startEditDrag(e, 'nw')}
                                        />
                                        <div
                                          className="rps-verify-corner is-ne"
                                          data-testid="rps-verify-corner-ne"
                                          onPointerDown={(e) => startEditDrag(e, 'ne')}
                                        />
                                        <div
                                          className="rps-verify-corner is-sw"
                                          data-testid="rps-verify-corner-sw"
                                          onPointerDown={(e) => startEditDrag(e, 'sw')}
                                        />
                                        <div
                                          className="rps-verify-corner is-se"
                                          data-testid="rps-verify-corner-se"
                                          onPointerDown={(e) => startEditDrag(e, 'se')}
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {renderZoomControls(slide.key, pixelViewportRefs.current[slide.key], {
                                isActive: isActiveSlide,
                                isFullFolio: slideViewMode === 'full',
                                isEditing: isEditingThisSlide,
                              })}

                              <button
                                type="button"
                                className="rps-corner-toggle"
                                data-testid={
                                  isActiveSlide
                                    ? slideViewMode === 'zoomed'
                                      ? 'toggle-full-folio'
                                      : 'toggle-zoomed-scroll'
                                    : undefined
                                }
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSlideViewMode();
                                }}
                              >
                                {slideViewMode === 'zoomed' ? (
                                  <>
                                    <Maximize2 size={11} aria-hidden="true" />
                                    <span>Full Folio</span>
                                  </>
                                ) : (
                                  <>
                                    <ZoomIn size={11} aria-hidden="true" />
                                    <span>Zoom</span>
                                  </>
                                )}
                              </button>
                            </div>

                            {verifyTarget && verifyWordKey && verifyEffective && (
                              <div
                                className={`rps-validation-wrap is-state-${verifyEffective.visualState}`}
                                data-testid={
                                  isActiveSlide ? 'rps-validation-bar' : `rps-validation-bar-${sIdx}`
                                }
                                data-validation-state={verifyEffective.visualState}
                                data-user-verdict={verifyEffective.userVerdict ?? 'none'}
                                data-manuscript-id={w.manuscriptId}
                                data-selected-word-idx={verifyTarget.wordIdx}
                              >
                                {isEditingThisSlide && editingBoxState ? (
                                  <div className="rps-validation-bar is-editing">
                                    <span className="rps-val-edit-hint">
                                      <span>✎ Drag box or corners</span>
                                    </span>
                                    <div className="rps-val-actions">
                                      <button
                                        type="button"
                                        className="rps-val-pill is-save"
                                        data-testid="rps-save-fix-btn"
                                        disabled={editingBoxState.saving}
                                        onClick={() => {
                                          void hapticSelection();
                                          void submitViewerValidationVote({
                                            witness: w,
                                            wordIdx: verifyTarget.wordIdx,
                                            origWord: verifyTarget.origWord,
                                            ancientWord: verifyTarget.ancientWord,
                                            translit: verifyTarget.translit,
                                            gloss: verifyTarget.gloss,
                                            englishPhrase: verifyTarget.englishPhrase,
                                            baseBoxPct: verifyTarget.basePct,
                                            verdict: 'fix',
                                            proposedBoxPct: editingBoxState.boxPct,
                                          });
                                        }}
                                      >
                                        {editingBoxState.saving ? 'Saving…' : 'Save Fix (+25 XP)'}
                                      </button>
                                      <button
                                        type="button"
                                        className="rps-val-pill is-cancel"
                                        data-testid="rps-cancel-fix-btn"
                                        disabled={editingBoxState.saving}
                                        onClick={() => {
                                          void hapticLight();
                                          setEditingBoxState(null);
                                        }}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <div className="rps-validation-bar">
                                      <span
                                        className={`rps-val-status-pill is-state-${verifyEffective.visualState}`}
                                        data-testid={
                                          isActiveSlide
                                            ? 'rps-validation-status-badge'
                                            : undefined
                                        }
                                      >
                                        <span
                                          className={`rps-val-dot is-${verifyEffective.visualState}`}
                                          aria-hidden="true"
                                        />
                                        <span>{verifyEffective.badgeLabel}</span>
                                      </span>

                                      <div className="rps-val-actions">
                                        {verifyEffective.visualState === 'proposed' ? (
                                          <>
                                            <button
                                              type="button"
                                              className="rps-val-pill is-confirm-witness"
                                              data-testid={
                                                isActiveSlide
                                                  ? 'rps-thumbs-up-btn'
                                                  : `rps-thumbs-up-btn-${sIdx}`
                                              }
                                              aria-label="Confirm proposal as 2nd witness"
                                              disabled={isSubmittingVote}
                                              onClick={() => {
                                                void hapticSelection();
                                                void submitViewerValidationVote({
                                                  witness: w,
                                                  wordIdx: verifyTarget.wordIdx,
                                                  origWord: verifyTarget.origWord,
                                                  ancientWord: verifyTarget.ancientWord,
                                                  translit: verifyTarget.translit,
                                                  gloss: verifyTarget.gloss,
                                                  englishPhrase: verifyTarget.englishPhrase,
                                                  baseBoxPct: verifyTarget.basePct,
                                                  verdict: 'yes',
                                                });
                                              }}
                                            >
                                              <span>✓ Confirm</span>
                                            </button>

                                            <button
                                              type="button"
                                              className="rps-val-pill is-suggest-fix"
                                              data-testid={
                                                isActiveSlide
                                                  ? 'rps-suggest-fix-btn'
                                                  : `rps-suggest-fix-btn-${sIdx}`
                                              }
                                              disabled={isSubmittingVote}
                                              onClick={() => {
                                                void hapticSelection();
                                                const openFixEditor = () => {
                                                  setEditingBoxState({
                                                    slideKey: slide.key,
                                                    wordKey: verifyWordKey,
                                                    boxPct: clampViewerBoxPct(verifyEffective.box),
                                                    saving: false,
                                                  });
                                                };
                                                if (onBeforeFirstFix) {
                                                  onBeforeFirstFix(openFixEditor);
                                                } else {
                                                  openFixEditor();
                                                }
                                              }}
                                            >
                                              <span>✎ Adjust</span>
                                            </button>
                                          </>
                                        ) : (
                                          <>
                                            <button
                                              type="button"
                                              className={`rps-val-thumb is-up ${
                                                verifyEffective.userVerdict === 'yes' ? 'is-active' : ''
                                              }`}
                                              data-testid={
                                                isActiveSlide
                                                  ? 'rps-thumbs-up-btn'
                                                  : `rps-thumbs-up-btn-${sIdx}`
                                              }
                                              aria-label="Confirm box is accurate (+15 XP)"
                                              aria-pressed={verifyEffective.userVerdict === 'yes'}
                                              disabled={isSubmittingVote}
                                              onClick={() => {
                                                void hapticSelection();
                                                void submitViewerValidationVote({
                                                  witness: w,
                                                  wordIdx: verifyTarget.wordIdx,
                                                  origWord: verifyTarget.origWord,
                                                  ancientWord: verifyTarget.ancientWord,
                                                  translit: verifyTarget.translit,
                                                  gloss: verifyTarget.gloss,
                                                  englishPhrase: verifyTarget.englishPhrase,
                                                  baseBoxPct: verifyTarget.basePct,
                                                  verdict: 'yes',
                                                });
                                              }}
                                            >
                                              <span aria-hidden="true">👍</span>
                                            </button>

                                            <button
                                              type="button"
                                              className={`rps-val-thumb is-down ${
                                                verifyEffective.userVerdict === 'down'
                                                  ? 'is-active'
                                                  : ''
                                              }`}
                                              data-testid={
                                                isActiveSlide
                                                  ? 'rps-thumbs-down-btn'
                                                  : `rps-thumbs-down-btn-${sIdx}`
                                              }
                                              aria-label="Flag box as inaccurate"
                                              aria-pressed={verifyEffective.userVerdict === 'down'}
                                              disabled={isSubmittingVote}
                                              onClick={() => {
                                                void hapticSelection();
                                                void submitViewerValidationVote({
                                                  witness: w,
                                                  wordIdx: verifyTarget.wordIdx,
                                                  origWord: verifyTarget.origWord,
                                                  ancientWord: verifyTarget.ancientWord,
                                                  translit: verifyTarget.translit,
                                                  gloss: verifyTarget.gloss,
                                                  englishPhrase: verifyTarget.englishPhrase,
                                                  baseBoxPct: verifyTarget.basePct,
                                                  verdict: 'down',
                                                });
                                              }}
                                            >
                                              <span aria-hidden="true">👎</span>
                                            </button>

                                            <button
                                              type="button"
                                              className={`rps-val-pill is-suggest-fix ${
                                                verifyEffective.userVerdict === 'fix' ? 'is-active' : ''
                                              } ${
                                                verifyEffective.userVerdict === 'down' ||
                                                verifyEffective.visualState === 'flagged'
                                                  ? 'is-highlighted'
                                                  : ''
                                              }`}
                                              data-testid={
                                                isActiveSlide
                                                  ? 'rps-suggest-fix-btn'
                                                  : `rps-suggest-fix-btn-${sIdx}`
                                              }
                                              disabled={isSubmittingVote}
                                              onClick={() => {
                                                void hapticSelection();
                                                const openFixEditor = () => {
                                                  setEditingBoxState({
                                                    slideKey: slide.key,
                                                    wordKey: verifyWordKey,
                                                    boxPct: clampViewerBoxPct(verifyEffective.box),
                                                    saving: false,
                                                  });
                                                };
                                                if (onBeforeFirstFix) {
                                                  onBeforeFirstFix(openFixEditor);
                                                } else {
                                                  openFixEditor();
                                                }
                                              }}
                                            >
                                              <span>✎ Suggest Fix</span>
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>

                                    {(verifyEffective.userVerdict === 'down' ||
                                      verifyEffective.visualState === 'flagged') && (
                                      <button
                                        type="button"
                                        className="rps-val-flag-prompt"
                                        data-testid={
                                          isActiveSlide ? 'rps-flag-prompt' : undefined
                                        }
                                        onClick={() => {
                                          void hapticSelection();
                                          const openFixEditor = () => {
                                            setEditingBoxState({
                                              slideKey: slide.key,
                                              wordKey: verifyWordKey,
                                              boxPct: clampViewerBoxPct(verifyEffective.box),
                                              saving: false,
                                            });
                                          };
                                          if (onBeforeFirstFix) {
                                            onBeforeFirstFix(openFixEditor);
                                          } else {
                                            openFixEditor();
                                          }
                                        }}
                                      >
                                        <span>
                                          Box flagged — drag to suggest the right spot?
                                        </span>
                                      </button>
                                    )}

                                    <div
                                      className="rps-val-legend"
                                      data-testid={
                                        isActiveSlide ? 'rps-validation-legend' : undefined
                                      }
                                      aria-label="Box color key: Green Confirmed, Purple Yours, Cyan-Gold Proposed, Yellow AI, Dotted Flagged"
                                    >
                                      <span className="rps-val-legend-item">
                                        <span
                                          className="rps-val-dot is-confirmed"
                                          aria-hidden="true"
                                        />
                                        <span>Confirmed</span>
                                      </span>
                                      <span className="rps-val-legend-sep" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="rps-val-legend-item">
                                        <span
                                          className="rps-val-dot is-user-validated"
                                          aria-hidden="true"
                                        />
                                        <span>Yours</span>
                                      </span>
                                      <span className="rps-val-legend-sep" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="rps-val-legend-item">
                                        <span
                                          className="rps-val-dot is-proposed"
                                          aria-hidden="true"
                                        />
                                        <span>Proposed</span>
                                      </span>
                                      <span className="rps-val-legend-sep" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="rps-val-legend-item">
                                        <span className="rps-val-dot is-ai" aria-hidden="true" />
                                        <span>AI</span>
                                      </span>
                                      <span className="rps-val-legend-sep" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="rps-val-legend-item">
                                        <span
                                          className="rps-val-dot is-flagged"
                                          aria-hidden="true"
                                        />
                                        <span>Flagged</span>
                                      </span>
                                    </div>
                                  </>
                                )}
                              </div>
                            )}

                            {slidePrimaryWord ? (() => {
                              const pixelAncientScript = formatManuscriptWordScript(
                                slidePrimaryWord.fullAncient || slidePrimaryWord.ancient,
                                w.manuscriptId,
                                w.language,
                              );
                              const pixelOrigScript = formatManuscriptWordScript(
                                slidePrimaryWord.orig,
                                w.manuscriptId,
                                w.language,
                              );
                              const pixelPrimaryScript = pixelAncientScript || pixelOrigScript;
                              const pixelSecondaryOrig =
                                pixelAncientScript &&
                                pixelOrigScript &&
                                pixelOrigScript !== pixelAncientScript
                                  ? pixelOrigScript
                                  : null;
                              const scriptClass =
                                isHebrewOrAramaic && !isGreekWitnessLanguage(w)
                                  ? 'is-hebrew'
                                  : 'is-greek';
                              return (
                                <div
                                  className="rps-pixel-readout"
                                  data-testid={isActiveSlide ? 'rps-pixel-word-card' : undefined}
                                >
                                  <div className="rps-readout-line">
                                    <span className={`rps-readout-ancient ${scriptClass}`}>
                                      {pixelPrimaryScript}
                                    </span>
                                    {pixelSecondaryOrig && (
                                      <>
                                        <span className="rps-meta-dot">·</span>
                                        <span className={`rps-readout-orig ${scriptClass}`}>
                                          {pixelSecondaryOrig}
                                        </span>
                                      </>
                                    )}
                                    <span className="rps-meta-dot">·</span>
                                    <span>&ldquo;{slidePrimaryWord.gloss}&rdquo;</span>
                                    {slidePrimaryWord.strongs && (
                                      <span className="rps-readout-meta">
                                        · {slidePrimaryWord.strongs}
                                      </span>
                                    )}
                                    {slidePrimaryWord.line !== undefined && (
                                      <span className="rps-readout-meta">
                                        · Line {slidePrimaryWord.line}
                                      </span>
                                    )}
                                  </div>
                                  {slidePrimaryWord.letterGuide && (
                                    <p className="rps-readout-guide">{slidePrimaryWord.letterGuide}</p>
                                  )}
                                </div>
                              );
                            })() : (
                              <p className="rps-muted-note">
                                {w.words.length > 0
                                  ? 'Tap a highlighted word on this folio or swipe to compare sources.'
                                  : 'Ancient manuscript witness for this passage.'}
                              </p>
                            )}

                            {cleanCredit && <div className="rps-credit-line">{cleanCredit}</div>}
                          </article>
                        );
                      }

                      if (slide.kind === 'curated-folio') {
                        const h = slide.highlight;
                        const hImgUrl = resolveAssetUrl(h.imagePath);
                        const curatedMsLanguage =
                          manuscriptsById.get(h.manuscriptId)?.language ??
                          (isHebrewOrAramaic ? 'Hebrew' : 'Greek');
                        const isCuratedHebrew =
                          isHebrewOrAramaic && !/greek/i.test(curatedMsLanguage);
                        const region =
                          h.regions.find((r) => r.id === selectedRegionId) ?? h.regions[0] ?? null;
                        const loupe = region
                          ? computeLoupeGeometry(
                              region.box,
                              imgAspectMap[h.imagePath] ?? 1.35,
                              16 / 9,
                            )
                          : null;
                        const isFull = slideViewMode === 'full' || !loupe || !region;
                        const slideZoomState = viewportZoomMap[slide.key] ?? DEFAULT_VIEWPORT_ZOOM;
                        const isSlideZoomed = slideZoomState.zoom > 1.02;
                        const cleanCredit = stripDatesFromText(h.imageCredit);
                        const curatedAncientScript = region
                          ? formatManuscriptWordScript(
                              region.ancientLetters,
                              h.manuscriptId,
                              curatedMsLanguage,
                            )
                          : '';
                        const curatedOrigScript = region
                          ? formatManuscriptWordScript(
                              region.originalWord,
                              h.manuscriptId,
                              curatedMsLanguage,
                            )
                          : '';
                        const curatedPrimaryScript = curatedAncientScript || curatedOrigScript;
                        const curatedSecondaryOrig =
                          curatedAncientScript &&
                          curatedOrigScript &&
                          curatedOrigScript !== curatedAncientScript
                            ? curatedOrigScript
                            : null;

                        return (
                          <article
                            key={slide.key}
                            data-slide-idx={sIdx}
                            data-manuscript-id={slide.manuscriptId}
                            className={`rps-carousel-slide ${isActiveSlide ? 'is-active' : ''}`}
                          >
                            <div className="rps-slide-head">
                              <div className="rps-slide-title-row">
                                <strong className="rps-slide-name">{slide.title}</strong>
                                {slide.dateDisplay && (
                                  <span className="rps-slide-date"> · {slide.dateDisplay}</span>
                                )}
                              </div>
                              {slide.folioLabel && (
                                <span className="rps-slide-folio">{slide.folioLabel}</span>
                              )}
                            </div>

                            {isFull ? (
                              <div
                                ref={(el) => {
                                  pixelViewportRefs.current[slide.key] = el;
                                  zoomableViewportElsRef.current[slide.key] = {
                                    el,
                                    isFullFolio: true,
                                    isEditing: false,
                                  };
                                }}
                                className={`rps-folio-canvas${isSlideZoomed ? ' is-zoomed' : ''}`}
                                data-zoom-level={slideZoomState.zoom.toFixed(2)}
                                onPointerDown={(e) =>
                                  handleViewportPointerDown(
                                    slide.key,
                                    pixelViewportRefs.current[slide.key],
                                    e,
                                  )
                                }
                                onPointerMove={(e) =>
                                  handleViewportPointerMove(
                                    slide.key,
                                    pixelViewportRefs.current[slide.key],
                                    e.clientX,
                                    e.clientY,
                                    e.pointerId,
                                  )
                                }
                                onPointerUp={(e) => handleViewportPointerUp(slide.key, e.pointerId)}
                                onPointerCancel={(e) =>
                                  handleViewportPointerUp(slide.key, e.pointerId)
                                }
                                onClick={() => {
                                  if (
                                    (suppressNextClickUntilRef.current[slide.key] ?? 0) >
                                    performance.now()
                                  ) {
                                    return;
                                  }
                                  toggleSlideViewMode();
                                }}
                              >
                                <div
                                  className="rps-zoom-layer rps-zoom-layer--flow"
                                  style={{
                                    transform: `translate3d(${slideZoomState.panX}px, ${slideZoomState.panY}px, 0) scale(${slideZoomState.zoom})`,
                                  }}
                                >
                                  <img
                                    src={hImgUrl}
                                    alt={h.folioLabel}
                                    className="rps-folio-canvas-img"
                                    draggable={false}
                                    onLoad={(e) => handleImageLoad(h.imagePath, e)}
                                  />
                                  <div className="rps-folio-overlay">
                                    {h.regions.map((reg, rIdx) => {
                                      const isRegActive = region ? reg.id === region.id : false;
                                      const regLabelScript = formatManuscriptWordScript(
                                        reg.ancientLetters,
                                        h.manuscriptId,
                                        curatedMsLanguage,
                                      );
                                      return (
                                        <button
                                          key={reg.id}
                                          type="button"
                                          className={`rps-region-box ${isRegActive ? 'is-active' : ''}`}
                                          style={{
                                            left: `${reg.box.x}%`,
                                            top: `${reg.box.y}%`,
                                            width: `${reg.box.width}%`,
                                            height: `${reg.box.height}%`,
                                          }}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (
                                              (suppressNextClickUntilRef.current[slide.key] ?? 0) >
                                              performance.now()
                                            ) {
                                              return;
                                            }
                                            void hapticSelection();
                                            setSelectedRegionId(reg.id);
                                            setSelectedWordIdx(rIdx);
                                            setSelectedEnglishWord(null);
                                            setSelectedTokenIndex(null);
                                          }}
                                          aria-label={`${reg.label}: ${regLabelScript}`}
                                        >
                                          <span className="rps-region-tag">{rIdx + 1}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                                {renderZoomControls(slide.key, pixelViewportRefs.current[slide.key], {
                                  isActive: isActiveSlide,
                                  isFullFolio: true,
                                  isEditing: false,
                                })}
                                <button
                                  type="button"
                                  className="rps-corner-toggle"
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleSlideViewMode();
                                  }}
                                >
                                  <ZoomIn size={11} aria-hidden="true" />
                                  <span>Zoom</span>
                                </button>
                              </div>
                            ) : (
                              <div
                                ref={(el) => {
                                  pixelViewportRefs.current[slide.key] = el;
                                  zoomableViewportElsRef.current[slide.key] = {
                                    el,
                                    isFullFolio: false,
                                    isEditing: false,
                                  };
                                }}
                                className={`rps-loupe-viewport${isSlideZoomed ? ' is-zoomed' : ''}`}
                                data-zoom-level={slideZoomState.zoom.toFixed(2)}
                                onPointerDown={(e) =>
                                  handleViewportPointerDown(
                                    slide.key,
                                    pixelViewportRefs.current[slide.key],
                                    e,
                                  )
                                }
                                onPointerMove={(e) =>
                                  handleViewportPointerMove(
                                    slide.key,
                                    pixelViewportRefs.current[slide.key],
                                    e.clientX,
                                    e.clientY,
                                    e.pointerId,
                                  )
                                }
                                onPointerUp={(e) => handleViewportPointerUp(slide.key, e.pointerId)}
                                onPointerCancel={(e) =>
                                  handleViewportPointerUp(slide.key, e.pointerId)
                                }
                                onClick={() => {
                                  if (
                                    (suppressNextClickUntilRef.current[slide.key] ?? 0) >
                                    performance.now()
                                  ) {
                                    return;
                                  }
                                  toggleSlideViewMode();
                                }}
                              >
                                <div
                                  className="rps-zoom-layer"
                                  style={{
                                    transform: `translate3d(${slideZoomState.panX}px, ${slideZoomState.panY}px, 0) scale(${slideZoomState.zoom})`,
                                  }}
                                >
                                  <img
                                    src={hImgUrl}
                                    alt={`Magnified detail: ${region.label}`}
                                    className="rps-loupe-zoom-img"
                                    draggable={false}
                                    style={{
                                      width: `${loupe.scale * 100}%`,
                                      transform: `translate(-${loupe.cx}%, -${loupe.cy}%)`,
                                    }}
                                  />
                                  <div
                                    className="rps-loupe-reticle"
                                    style={{
                                      width: `${loupe.reticleWidthPct}%`,
                                      height: `${loupe.reticleHeightPct}%`,
                                    }}
                                  />
                                </div>
                                {renderZoomControls(slide.key, pixelViewportRefs.current[slide.key], {
                                  isActive: isActiveSlide,
                                  isFullFolio: false,
                                  isEditing: false,
                                })}
                                <button
                                  type="button"
                                  className="rps-corner-toggle"
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleSlideViewMode();
                                  }}
                                >
                                  <Maximize2 size={11} aria-hidden="true" />
                                  <span>Full Folio</span>
                                </button>
                              </div>
                            )}

                            {region && (
                              <div className="rps-pixel-readout">
                                <div className="rps-readout-line">
                                  <span
                                    className={`rps-readout-ancient ${
                                      isCuratedHebrew ? 'is-hebrew' : 'is-greek'
                                    }`}
                                  >
                                    {curatedPrimaryScript}
                                  </span>
                                  {curatedSecondaryOrig && (
                                    <>
                                      <span className="rps-meta-dot">·</span>
                                      <span
                                        className={`rps-readout-orig ${
                                          isCuratedHebrew ? 'is-hebrew' : 'is-greek'
                                        }`}
                                      >
                                        {curatedSecondaryOrig}
                                      </span>
                                    </>
                                  )}
                                  <span className="rps-meta-dot">·</span>
                                  <span>&ldquo;{region.englishGloss}&rdquo;</span>
                                  {h.regions.length > 1 && (
                                    <span className="rps-loupe-nav" style={{ marginLeft: 'auto' }}>
                                      <button
                                        type="button"
                                        className="rps-loupe-nav-btn"
                                        onClick={() => handleStepRegion(-1)}
                                        aria-label="Previous highlighted region"
                                      >
                                        <ChevronLeft size={13} />
                                      </button>
                                      <button
                                        type="button"
                                        className="rps-loupe-nav-btn"
                                        onClick={() => handleStepRegion(1)}
                                        aria-label="Next highlighted region"
                                      >
                                        <ChevronRight size={13} />
                                      </button>
                                    </span>
                                  )}
                                </div>
                                {region.letterGuide && (
                                  <p className="rps-readout-guide">{region.letterGuide}</p>
                                )}
                              </div>
                            )}
                            {cleanCredit && <div className="rps-credit-line">{cleanCredit}</div>}
                          </article>
                        );
                      }

                      // estimated-folio slide
                      const estImgUrl = resolveAssetUrl(slide.imagePath);
                      const estLoupe = computeLoupeGeometry(
                        slide.estimatedBox,
                        imgAspectMap[slide.imagePath] ?? 0.78,
                        16 / 9,
                      );
                      const isFull = slideViewMode === 'full';
                      const estZoomState = viewportZoomMap[slide.key] ?? DEFAULT_VIEWPORT_ZOOM;
                      const isEstZoomed = estZoomState.zoom > 1.02;

                      return (
                        <article
                          key={slide.key}
                          data-slide-idx={sIdx}
                          data-manuscript-id={slide.manuscriptId}
                          className={`rps-carousel-slide ${isActiveSlide ? 'is-active' : ''}`}
                        >
                          <div className="rps-slide-head">
                            <div className="rps-slide-title-row">
                              <strong className="rps-slide-name">{slide.title}</strong>
                              {slide.dateDisplay && (
                                <span className="rps-slide-date"> · {slide.dateDisplay}</span>
                              )}
                            </div>
                            {slide.folioLabel && (
                              <span className="rps-slide-folio">{slide.folioLabel}</span>
                            )}
                          </div>

                          {isFull ? (
                            <div
                              ref={(el) => {
                                pixelViewportRefs.current[slide.key] = el;
                                zoomableViewportElsRef.current[slide.key] = {
                                  el,
                                  isFullFolio: true,
                                  isEditing: false,
                                };
                              }}
                              className={`rps-folio-canvas${isEstZoomed ? ' is-zoomed' : ''}`}
                              data-zoom-level={estZoomState.zoom.toFixed(2)}
                              onPointerDown={(e) =>
                                handleViewportPointerDown(
                                  slide.key,
                                  pixelViewportRefs.current[slide.key],
                                  e,
                                )
                              }
                              onPointerMove={(e) =>
                                handleViewportPointerMove(
                                  slide.key,
                                  pixelViewportRefs.current[slide.key],
                                  e.clientX,
                                  e.clientY,
                                  e.pointerId,
                                )
                              }
                              onPointerUp={(e) => handleViewportPointerUp(slide.key, e.pointerId)}
                              onPointerCancel={(e) =>
                                handleViewportPointerUp(slide.key, e.pointerId)
                              }
                              onClick={() => {
                                if (
                                  (suppressNextClickUntilRef.current[slide.key] ?? 0) >
                                  performance.now()
                                ) {
                                  return;
                                }
                                toggleSlideViewMode();
                              }}
                            >
                              <div
                                className="rps-zoom-layer rps-zoom-layer--flow"
                                style={{
                                  transform: `translate3d(${estZoomState.panX}px, ${estZoomState.panY}px, 0) scale(${estZoomState.zoom})`,
                                }}
                              >
                                <img
                                  src={estImgUrl}
                                  alt={slide.altText}
                                  className="rps-folio-canvas-img"
                                  draggable={false}
                                  onLoad={(e) => handleImageLoad(slide.imagePath, e)}
                                />
                                <div className="rps-folio-overlay">
                                  <div
                                    className="rps-region-box is-active"
                                    style={{
                                      left: `${slide.estimatedBox.x}%`,
                                      top: `${slide.estimatedBox.y}%`,
                                      width: `${slide.estimatedBox.width}%`,
                                      height: `${slide.estimatedBox.height}%`,
                                    }}
                                  />
                                </div>
                              </div>
                              {renderZoomControls(slide.key, pixelViewportRefs.current[slide.key], {
                                isActive: isActiveSlide,
                                isFullFolio: true,
                                isEditing: false,
                              })}
                              <button
                                type="button"
                                className="rps-corner-toggle"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSlideViewMode();
                                }}
                              >
                                <ZoomIn size={11} aria-hidden="true" />
                                <span>Zoom</span>
                              </button>
                            </div>
                          ) : (
                            <div
                              ref={(el) => {
                                pixelViewportRefs.current[slide.key] = el;
                                zoomableViewportElsRef.current[slide.key] = {
                                  el,
                                  isFullFolio: false,
                                  isEditing: false,
                                };
                              }}
                              className={`rps-loupe-viewport${isEstZoomed ? ' is-zoomed' : ''}`}
                              data-zoom-level={estZoomState.zoom.toFixed(2)}
                              onPointerDown={(e) =>
                                handleViewportPointerDown(
                                  slide.key,
                                  pixelViewportRefs.current[slide.key],
                                  e,
                                )
                              }
                              onPointerMove={(e) =>
                                handleViewportPointerMove(
                                  slide.key,
                                  pixelViewportRefs.current[slide.key],
                                  e.clientX,
                                  e.clientY,
                                  e.pointerId,
                                )
                              }
                              onPointerUp={(e) => handleViewportPointerUp(slide.key, e.pointerId)}
                              onPointerCancel={(e) =>
                                handleViewportPointerUp(slide.key, e.pointerId)
                              }
                              onClick={() => {
                                if (
                                  (suppressNextClickUntilRef.current[slide.key] ?? 0) >
                                  performance.now()
                                ) {
                                  return;
                                }
                                toggleSlideViewMode();
                              }}
                            >
                              <div
                                className="rps-zoom-layer"
                                style={{
                                  transform: `translate3d(${estZoomState.panX}px, ${estZoomState.panY}px, 0) scale(${estZoomState.zoom})`,
                                }}
                              >
                                <img
                                  src={estImgUrl}
                                  alt={slide.zoomAltText}
                                  className="rps-loupe-zoom-img"
                                  draggable={false}
                                  onLoad={(e) => handleImageLoad(slide.imagePath, e)}
                                  style={{
                                    width: `${estLoupe.scale * 100}%`,
                                    transform: `translate(-${estLoupe.cx}%, -${estLoupe.cy}%)`,
                                  }}
                                />
                                <div
                                  className="rps-loupe-reticle"
                                  style={{
                                    width: `${estLoupe.reticleWidthPct}%`,
                                    height: `${estLoupe.reticleHeightPct}%`,
                                  }}
                                />
                              </div>
                              {renderZoomControls(slide.key, pixelViewportRefs.current[slide.key], {
                                isActive: isActiveSlide,
                                isFullFolio: false,
                                isEditing: false,
                              })}
                              <button
                                type="button"
                                className="rps-corner-toggle"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSlideViewMode();
                                }}
                              >
                                <Maximize2 size={11} aria-hidden="true" />
                                <span>Full Folio</span>
                              </button>
                            </div>
                          )}

                          <p className="rps-readout-guide">{slide.guideText}</p>
                          {slide.imageCredit && (
                            <div className="rps-credit-line">{slide.imageCredit}</div>
                          )}
                        </article>
                      );
                    })}
                  </div>

                  {onOpenCodexFolio &&
                    (() => {
                      const codexTarget = extractCodexFolioFromSlide(activeSlide);
                      if (!codexTarget) return null;
                      return (
                        <div className="rps-codex-pivot-row">
                          <button
                            type="button"
                            className="rps-codex-pivot-btn"
                            data-testid="rps-open-codex-folio-btn"
                            onClick={() => {
                              void hapticLight();
                              onOpenCodexFolio({
                                codexId: codexTarget.codexId,
                                folio: codexTarget.folio,
                                verseRef,
                                wordIndex: activeWordIndex,
                              });
                            }}
                          >
                            <BookOpen size={13} aria-hidden="true" />
                            <span>Read Full Folio ({codexTarget.folio})</span>
                            <ArrowRight size={13} aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })()}

                  {carouselSlides.length > 1 && (
                    <div
                      className="rps-carousel-dots"
                      role="tablist"
                      aria-label="Ancient manuscript slides"
                    >
                      {carouselSlides.map((slide, sIdx) => {
                        const isSelected = sIdx === safeActiveSlideIndex;
                        return (
                          <button
                            key={slide.key}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            aria-label={`Source ${sIdx + 1} of ${carouselSlides.length}: ${slide.title}`}
                            data-testid={`rps-carousel-dot-${sIdx}`}
                            className={`rps-carousel-dot ${isSelected ? 'is-active' : ''}`}
                            onClick={() => {
                              void hapticSelection();
                              scrollToSlide(sIdx);
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : isOT && loadingFolioIndex ? (
                <p className="rps-muted-note">Loading Leningrad Codex Hebrew folio…</p>
              ) : (
                <p className="rps-muted-note" data-testid="rps-no-exact-photo-note">
                  {omittedInWitnesses.length > 0
                    ? `No 4th-century folio photograph exists for ${verseRef} because the earliest codices omit this passage in the firsthand text.`
                    : `No exact-page folio photograph is cataloged for ${verseRef}—tap any contributing source below to read its history.`}
                </p>
              )}

              {/* 1C. Calm 1-Line Unphotographed Qumran / Early Witness Note (tucked neatly below carousel!) */}
              {earliestSurvivingBanner && !earliestSurvivingBanner.qumranPhotoPath && (
                <div
                  className="rps-earliest-callout rps-earliest-callout--below"
                  data-testid="rps-earliest-attestation-banner"
                  data-manuscript-id={earliestSurvivingBanner.manuscript.id}
                  data-has-qumran-photo="false"
                >
                  <p className="rps-earliest-callout-line">
                    Earliest known:{' '}
                    <strong>
                      {earliestSurvivingBanner.categoryLabel} ·{' '}
                      {stripDatesFromText(
                        earliestSurvivingBanner.manuscript.siglum ||
                          earliestSurvivingBanner.manuscript.name,
                      )}
                    </strong>{' '}
                    · {earliestSurvivingBanner.manuscript.dateDisplay}
                  </p>
                  {(isQumranManuscript(earliestSurvivingBanner.manuscript) ||
                    isDeadSeaScrollSource(
                      earliestSurvivingBanner.manuscript.id,
                      earliestSurvivingBanner.manuscript.tradition,
                    )) &&
                  earliestSurvivingBanner.manuscript.sourceUrl ? (
                    <a
                      href={earliestSurvivingBanner.manuscript.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rps-inline-link"
                      data-testid="rps-qumran-iaa-link"
                      onClick={() => void hapticSelection()}
                    >
                      <span>View Official IAA Photo</span>
                      <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  ) : onOpenIntermediarySource ? (
                    <button
                      type="button"
                      className="rps-inline-link"
                      data-testid="rps-earliest-attestation-btn"
                      onClick={() => {
                        void hapticSelection();
                        onOpenIntermediarySource(earliestSurvivingBanner.targetSourceId);
                      }}
                    >
                      <span>{earliestSurvivingBanner.buttonLabel}</span>
                      <ArrowRight size={11} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              )}

              {/* 1D. Clean Inline Hebrew / Greek Lexicon Definition */}
              {(lexiconEntry ||
                (loadingLexicon && canonicalActiveStrongs) ||
                activePixelPrimaryWord ||
                activeWord) && (
                <div className="rps-lexicon-inline" data-testid="rps-lexicon-card">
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
                        <span className="rps-lexicon-meta-inline">
                          {canonicalActiveStrongs}
                          {lexiconEntry.partOfSpeech ? ` · ${lexiconEntry.partOfSpeech}` : ''}
                        </span>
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
                              {expandedLexiconDef ? 'Show less' : 'Read full definition'}
                            </button>
                          )}
                        </>
                      )}

                      {lexiconEntry.derivation && (
                        <p className="rps-lexicon-root">
                          <span>Root:</span> {lexiconEntry.derivation}
                        </p>
                      )}
                    </>
                  ) : loadingLexicon ? (
                    <p className="rps-muted-note">
                      Loading lexical definition for {canonicalActiveStrongs}…
                    </p>
                  ) : activePixelPrimaryWord || activeWord ? (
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
                        {canonicalActiveStrongs && (
                          <span className="rps-lexicon-meta-inline">{canonicalActiveStrongs}</span>
                        )}
                      </div>
                      <p className="rps-lexicon-short">
                        &ldquo;{activePixelPrimaryWord?.gloss || activeWord?.gloss}&rdquo;
                      </p>
                    </>
                  ) : null}

                  <div className="rps-lexicon-actions">
                    {(selectedEnglishWord || searchDisplayWord) && (
                      <button
                        type="button"
                        className="rps-inline-link"
                        data-testid="rps-lexicon-search-link"
                        onClick={() => {
                          if (selectedEnglishWord) {
                            handleEnglishSearchAction();
                          } else if (searchDisplayWord) {
                            void hapticLight();
                            if (activeWord) {
                              triggerWordSearchFromItem(activeWord, searchDisplayWord);
                            } else {
                              onClickWord({
                                englishWord: searchDisplayWord,
                                sourceVerseRef: verseRef,
                              });
                            }
                          }
                        }}
                      >
                        <Search size={12} aria-hidden="true" />
                        <span>
                          Search &ldquo;{selectedEnglishWord || searchDisplayWord}&rdquo; across all
                          66 books
                        </span>
                      </button>
                    )}

                    {onOpenIntermediarySource && (
                      <button
                        type="button"
                        className="rps-inline-link is-muted"
                        data-testid="rps-shortcut-lexicon"
                        onClick={() => {
                          void hapticSelection();
                          onOpenIntermediarySource(
                            lexiconIsHebrew ? 'hebrew-lexicon' : 'greek-lexicon',
                          );
                        }}
                      >
                        <span>About this lexicon</span>
                        <ArrowRight size={11} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 1E. Warm Archival Word & Scribal Insights + Related-Word Concordance Chips */}
              {wordInsights && (
                <div
                  className="rps-insights-card"
                  data-testid="rps-word-insights"
                  aria-label="Word and Scribal Insights"
                >
                  {wordInsights.scribalNotes.map((note) => (
                    <div key={note.id} className="rps-insight-note">
                      <div className="rps-insight-badge">{note.badge}</div>
                      <h4 className="rps-insight-title">{note.title}</h4>
                      <p className="rps-insight-body">{note.body}</p>
                      {note.highlightForms && note.highlightForms.length > 0 && (
                        <div className="rps-insight-forms" aria-label="Manuscript forms">
                          {note.highlightForms.map((form) => (
                            <span key={form} className="rps-insight-form-pill">
                              {form}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  {wordInsights.wordFamily && (() => {
                    const family = wordInsights.wordFamily;
                    const siblings = family.relatedWords.filter(
                      (rw) => rw.strongs !== wordInsights.matchedStrongs,
                    );
                    const chips = siblings.length > 0 ? siblings : family.relatedWords;
                    return (
                      <div className="rps-insight-family">
                        <div className="rps-insight-badge">{family.badge}</div>
                        <h4 className="rps-insight-title">{family.title}</h4>
                        <p className="rps-insight-body">{family.summary}</p>
                        <div
                          className="rps-related-chips"
                          role="group"
                          aria-label={`Related words in ${family.title}`}
                        >
                          {chips.map((rw) => {
                            const engFallback =
                              rw.englishLabel
                                .replace(/\s*\([^)]*\)\s*/g, '')
                                .split(/\s*\/\s*/)[0]
                                .trim()
                                .toLowerCase() || undefined;
                            return (
                              <button
                                key={rw.strongs}
                                type="button"
                                className="rps-related-chip"
                                data-testid="rps-related-word-chip"
                                data-strongs={rw.strongs}
                                title={rw.nuance}
                                onClick={() => {
                                  void hapticLight();
                                  onClickWord({
                                    strongs: rw.strongs,
                                    originalWord: rw.lemma,
                                    transliteration: rw.translit,
                                    gloss: rw.englishLabel,
                                    englishWord: engFallback,
                                    sourceVerseRef: verseRef,
                                  });
                                }}
                              >
                                <span
                                  className={`rps-related-chip-lemma ${
                                    rw.language === 'Hebrew' ? 'is-hebrew' : 'is-greek'
                                  }`}
                                >
                                  {rw.lemma}
                                </span>
                                <span className="rps-related-chip-text">
                                  · {rw.translit} ({rw.englishLabel})
                                </span>
                                <span className="rps-related-chip-search" aria-hidden="true">
                                  ⌕
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </section>

            {/* ================================================================
                SECTION 2: TEXTUAL CRITICISM & WHAT IT MEANS
               ================================================================ */}
            {textualCriticismInsight && (
              <section
                className={`rps-section rps-tc-section${
                  textualCriticismInsight.variantType === 'notable-variant'
                    ? ' is-notable-variant'
                    : ''
                }`}
                aria-label="Textual Criticism and What It Means"
                data-testid="rps-textual-criticism"
              >
                <h3
                  className={`rps-tc-kicker${
                    textualCriticismInsight.variantType === 'notable-variant'
                      ? ' is-notable-variant'
                      : ''
                  }`}
                >
                  Textual Criticism
                </h3>

                <h4 className="rps-tc-headline">{textualCriticismInsight.headline}</h4>

                {textualCriticismInsight.whatToObserveInImages && (
                  <p className="rps-tc-observe" data-testid="rps-tc-observe">
                    <Eye size={14} className="rps-tc-observe-icon" aria-hidden="true" />
                    <span>
                      <strong>Look in the manuscripts above:</strong>{' '}
                      {textualCriticismInsight.whatToObserveInImages}
                    </span>
                  </p>
                )}

                <p className="rps-tc-prose">{textualCriticismInsight.textualInsight}</p>

                <p className="rps-tc-meaning">
                  <strong>What it means:</strong> {textualCriticismInsight.whatItMeans}
                </p>
              </section>
            )}

            {/* ================================================================
                SECTION 3: ORIGINAL SCRIPT & CONTRIBUTING SOURCES
               ================================================================ */}
            <section
              className="rps-section"
              aria-label="Original Script and Contributing Sources"
            >
              <h3 className="rps-section-heading">Original Script &amp; Contributing Sources</h3>

              {loadingOriginal && !ancientScriptDisplay ? (
                <p className="rps-muted-note">Loading ancient script…</p>
              ) : ancientScriptDisplay ? (
                <p
                  className={`rps-ancient-script-line ${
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
                </p>
              ) : null}

              {/* Minimal Tappable Original Word Chips */}
              {keyWordItems.length > 0 && (
                <div className="rps-keyword-section">
                  <div className="rps-keyword-chips" role="group" aria-label="Original key words">
                    {keyWordItems.map((item, idx) => {
                      const isActive = activeWord?.id === item.id;
                      const activeSlideLanguage =
                        activeSlide?.kind === 'pixel'
                          ? activeSlide.witness.language
                          : activeSlide
                            ? manuscriptsById.get(activeSlide.manuscriptId)?.language ?? scriptLanguage
                            : scriptLanguage;
                      const chipWordDisplay = formatManuscriptWordScript(
                        item.orig,
                        activeSlide?.manuscriptId,
                        activeSlideLanguage,
                      );
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`rps-word-chip ${isActive ? 'is-active' : ''}`}
                          onClick={() => handleSelectWordChip(item, idx)}
                          aria-pressed={isActive}
                        >
                          <span
                            className={`rps-chip-orig ${
                              isHebrewOrAramaic ? 'is-hebrew' : 'is-greek'
                            }`}
                          >
                            {chipWordDisplay}
                          </span>
                          <span className="rps-chip-gloss-inline">&ldquo;{item.gloss}&rdquo;</span>
                        </button>
                      );
                    })}
                  </div>
                  {!activeHighlight && (originalVerse?.words.length ?? 0) > 12 && (
                    <button
                      type="button"
                      className="rps-inline-link is-muted"
                      style={{ marginTop: 6 }}
                      onClick={() => setShowAllWords((prev) => !prev)}
                    >
                      {showAllWords
                        ? 'Show fewer words'
                        : `Show all ${originalVerse?.words.length} words`}
                    </button>
                  )}
                </div>
              )}

              {/* Compact Contributing Sources Bookshelf */}
              <div
                className="rps-bookshelf-clean"
                data-testid="rps-sources-bookshelf"
                aria-label="Contributing Sources Bookshelf"
              >
                <div className="rps-bookshelf-header">
                  <span className="rps-bookshelf-label">Contributing Sources</span>
                  <span className="rps-bookshelf-hint">Tap a source to read its history</span>
                </div>

                <div className="rps-bookshelf-stage">
                  <div
                    className="rps-bookshelf-spines no-scrollbar"
                    role="list"
                    aria-label="Source books contributing to this verse"
                  >
                    {contributingBookshelf.map((src) => {
                      const isExactWitness = exactIntermediaryIdSet.has(src.id);
                      return (
                        <button
                          key={src.id}
                          type="button"
                          role="listitem"
                          className={`rps-book-spine${isExactWitness ? ' is-exact-witness' : ''}`}
                          data-testid={`rps-bookshelf-spine-${src.id}`}
                          data-source-id={src.id}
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
                          aria-label={`Read about ${src.title} (${src.dateDisplay})`}
                          title={`${src.title} · ${src.dateDisplay}`}
                        >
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

              {/* ONE Collapsed-by-Default Disclosure Row for Critical Text & Assumptions */}
              <div className="rps-notes-disclosure">
                <button
                  type="button"
                  className="rps-disclosure-btn"
                  data-testid="rps-notes-toggle"
                  aria-expanded={notesExpanded}
                  onClick={() => {
                    void hapticSelection();
                    setNotesExpanded((prev) => !prev);
                  }}
                >
                  <span>
                    {notesExpanded ? '▾' : '▸'} Textual &amp; Translation Notes
                  </span>
                  <span className="rps-disclosure-meta">
                    {isOT ? `BHS (${scriptLanguage})` : 'NA28 / UBS5'}
                  </span>
                </button>

                {notesExpanded && (
                  <div className="rps-notes-body">
                    {loadingOriginal && !criticalTextDisplay ? (
                      <p className="rps-muted-note">Loading critical {scriptLanguage} text…</p>
                    ) : criticalTextDisplay ? (
                      <p
                        className={`rps-critical-line ${
                          isHebrewOrAramaic ? 'is-hebrew' : 'is-greek'
                        }`}
                      >
                        {renderHighlightedScript(
                          criticalTextDisplay,
                          activeWord?.orig,
                          isHebrewOrAramaic ? 'hebrew-pointed' : 'greek-accented',
                          activeCriticalRange,
                          [activeWord?.ancient],
                        )}
                      </p>
                    ) : null}

                    {hasAssumption && assumptionSummary && (
                      <p className="rps-omitted-line" role="note">
                        <AlertTriangle size={13} className="rps-omitted-icon" aria-hidden="true" />
                        <span>
                          <strong>Textual Choice:</strong> {assumptionSummary}
                        </span>
                      </p>
                    )}

                    {!hasAssumption && chapterMeta?.hasTextualVariantNote && chapterMeta.note && (
                      <p className="rps-muted-note">{chapterMeta.note}</p>
                    )}

                    {onOpenIntermediarySource && (
                      <button
                        type="button"
                        className="rps-inline-link is-muted"
                        data-testid="rps-shortcut-critical-edition"
                        onClick={() => {
                          void hapticSelection();
                          onOpenIntermediarySource(isOT ? 'bhs' : 'na28');
                        }}
                      >
                        <span>
                          About {isOT ? 'BHS Critical Text' : 'NA28 Critical Text'}
                        </span>
                        <ArrowRight size={11} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* ================================================================
                SECTION 4: ENGLISH TRANSLATION HISTORY
               ================================================================ */}
            <section
              className="rps-section"
              aria-label="English Translation History"
              data-testid="rps-layer-5"
            >
              <h3 className="rps-section-heading">English Translation History</h3>

              {loadingHistorical && historicalExamples.length === 0 ? (
                <p className="rps-muted-note">
                  Loading earlier English translations for {verseRef}…
                </p>
              ) : (
                <div className="rps-hist-list" data-testid="rps-historical-propagation">
                  {historicalExamples.map((ex) => {
                    const curatedMatch = curatedEffortsChronological.find(
                      (eff) =>
                        eff.year === ex.year ||
                        eff.version.toLowerCase().includes(ex.id.toLowerCase()),
                    );
                    return (
                      <article
                        key={ex.id}
                        className="rps-hist-row"
                        data-testid={`rps-hist-card-${ex.id}`}
                      >
                        <div className="rps-hist-row-head">
                          <span className="rps-hist-year">{ex.year}</span>
                          <span className="rps-hist-name">{ex.name}</span>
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

                  {curatedProvenance?.esvText && normalizedTranslationId !== 'esv' && (
                    <article className="rps-hist-row" data-testid="rps-hist-card-esv">
                      <div className="rps-hist-row-head">
                        <span className="rps-hist-year">2001</span>
                        <span className="rps-hist-name">English Standard Version (ESV)</span>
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
                    <article className="rps-hist-row is-modern" data-testid="rps-hist-card-modern">
                      <div className="rps-hist-row-head">
                        <span className="rps-hist-year">
                          {translationMeta?.year ??
                            (normalizedTranslationId === 'esv'
                              ? '2016'
                              : normalizedTranslationId === 'web'
                                ? '2000'
                                : '2023')}
                        </span>
                        <span className="rps-hist-name">
                          {translationMeta?.name || translationShortLabel} (Active)
                        </span>
                      </div>
                      <p className="rps-hist-quote">
                        &ldquo;
                        {renderHighlightedHistoricalVerse(
                          primaryEnglishDisplay,
                          historicalHighlightTerms,
                        )}
                        &rdquo;
                      </p>
                      {normalizedTranslationId === 'esv' && bookCopyright && (
                        <p className="rps-hist-era" data-testid="rps-esv-copyright">
                          {bookCopyright}
                        </p>
                      )}
                    </article>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Tap-to-Zoom Fullscreen Qumran Scroll Photograph Lightbox */}
      {qumranLightbox && qumranLightbox.manuscript.imagePath && (() => {
        const lbKey = 'qumran-lightbox';
        const lbZoom = viewportZoomMap[lbKey] ?? DEFAULT_VIEWPORT_ZOOM;
        const isLbZoomed = lbZoom.zoom > 1.02;
        return (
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
                resetZoomStateForKey(lbKey);
              }
            }}
          >
            <div className="rps-qumran-lightbox-panel">
              <div className="rps-qumran-lightbox-head">
                <div className="rps-qumran-lightbox-titles">
                  <span className="rps-earliest-kicker">
                    <Sparkles size={11} />
                    <span>
                      Qumran · {qumranLightbox.caveLabel} · {qumranLightbox.manuscript.dateDisplay}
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
                    className={`rps-qumran-lb-zoom-btn ${isLbZoomed ? 'is-active' : ''}`}
                    data-testid="rps-qumran-lightbox-zoom-toggle"
                    onClick={() => {
                      void hapticSelection();
                      if (isLbZoomed) {
                        resetZoomStateForKey(lbKey);
                      } else {
                        applyZoomAroundClientPoint(lbKey, qumranStageRef.current, 2.2);
                      }
                    }}
                  >
                    <ZoomIn size={13} />
                    <span>{isLbZoomed ? 'Fit' : '2× Zoom'}</span>
                  </button>
                  <button
                    type="button"
                    className="rps-close-btn"
                    data-testid="rps-qumran-lightbox-close"
                    onClick={() => {
                      void hapticLight();
                      setQumranLightbox(null);
                      resetZoomStateForKey(lbKey);
                    }}
                    aria-label="Close Qumran photograph viewer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div
                ref={(el) => {
                  qumranStageRef.current = el;
                  zoomableViewportElsRef.current[lbKey] = {
                    el,
                    isFullFolio: true,
                    isEditing: false,
                  };
                }}
                className={`rps-qumran-lightbox-stage ${isLbZoomed ? 'is-zoomed' : ''}`}
                data-zoom-level={lbZoom.zoom.toFixed(2)}
                onPointerDown={(e) => handleViewportPointerDown(lbKey, qumranStageRef.current, e)}
                onPointerMove={(e) =>
                  handleViewportPointerMove(
                    lbKey,
                    qumranStageRef.current,
                    e.clientX,
                    e.clientY,
                    e.pointerId,
                  )
                }
                onPointerUp={(e) => handleViewportPointerUp(lbKey, e.pointerId)}
                onPointerCancel={(e) => handleViewportPointerUp(lbKey, e.pointerId)}
                onClick={() => {
                  if ((suppressNextClickUntilRef.current[lbKey] ?? 0) > performance.now()) {
                    return;
                  }
                  void hapticSelection();
                  if (isLbZoomed) {
                    resetZoomStateForKey(lbKey);
                  } else {
                    applyZoomAroundClientPoint(lbKey, qumranStageRef.current, 2.2);
                  }
                }}
              >
                <div
                  className="rps-qumran-lightbox-zoom-layer"
                  style={{
                    transform: `translate3d(${lbZoom.panX}px, ${lbZoom.panY}px, 0) scale(${lbZoom.zoom})`,
                  }}
                >
                  <img
                    src={resolveAssetUrl(qumranLightbox.manuscript.imagePath)}
                    alt={`${qumranLightbox.manuscript.name} (${qumranLightbox.manuscript.siglum}) full photograph`}
                    className="rps-qumran-lightbox-img"
                    draggable={false}
                  />
                </div>
                {renderZoomControls(lbKey, qumranStageRef.current, {
                  isActive: true,
                  isFullFolio: true,
                  isEditing: false,
                  inLightbox: true,
                })}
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
        );
      })()}
    </div>,
    getModalPortalRoot(),
  );
};

export default ReverseProvenanceSheet;
