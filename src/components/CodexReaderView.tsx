import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Info,
  Layers,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getLastReadCodexFolio,
  saveLastReadCodexFolio,
  useCodexFolioData,
  useCodexManifest,
  type CodexFolioEntry,
  type CodexFolioVerse,
  type CodexFolioWord,
  type SupportedCodexId,
} from '../hooks/useCodexFolioData';
import { useLexiconEntry } from '../hooks/useLexicon';
import { INTERMEDIARY_SOURCES_BY_ID } from '../data/intermediarySources';
import { getWordInsights } from '../data/wordInsights';
import { formatManuscriptWordScript } from './ReverseProvenanceSheet';
import { assetUrl } from '../utils/assetUrl';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { getModalPortalRoot } from '../utils/portalRoot';
import '../styles/codexReader.css';

export interface CodexJumpOrigin {
  codexId: SupportedCodexId;
  folio?: string | null;
  wordIndex?: number;
}

export interface CodexReaderViewProps {
  isOpen: boolean;
  codexId: SupportedCodexId; // 'codex-vaticanus' | 'leningrad-codex' | 'codex-sinaiticus'
  initialFolio?: string | null; // e.g. 'p.1349' or '312v'
  initialVerse?: { bookId: string; chapter: number; verse: number; wordIndex?: number } | null;
  originLabel?: string; // e.g. "John 1:14" (Journey A) or "Vaticanus" (Journey B)
  onClose: () => void;
  onJumpToEnglishVerse?: (
    bookId: string,
    chapter: number,
    verse: number,
    origin?: CodexJumpOrigin,
  ) => void;
  onCompareVerseSources?: (
    bookId: string,
    chapter: number,
    verse: number,
    focusWord?: { strongs?: string; originalWord?: string; englishWord?: string },
    origin?: CodexJumpOrigin,
  ) => void;
  onSwitchCodex?: (
    codexId: SupportedCodexId,
    initialVerse?: { bookId: string; chapter: number; verse: number },
  ) => void;
  onOpenCampaign?: (manuscriptId: string) => void;
  onOpenWordSearch?: (query: { query: string; strongs?: string }) => void;
}

type TrayDetent = 'whisper' | 'split' | 'expanded';
type TrayMode = 'paired' | 'source' | 'esv';
type PageTurnAnim = 'ltr-next' | 'ltr-prev' | 'rtl-next' | 'rtl-prev' | null;

interface CameraState {
  zoom: number;
  panX: number;
  panY: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function formatVerseRangeShort(folio: CodexFolioEntry | null): string {
  if (!folio) return '';
  if (folio.summaryRef) return folio.summaryRef;
  const first = folio.spans[0];
  if (!first) return folio.label || folio.folio;
  return `${first.bookName} ${first.chapter}:${first.startVerse}`;
}

function distToRectPx(
  px: number,
  py: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): number {
  const dx = px < left ? left - px : px > right ? px - right : 0;
  const dy = py < top ? top - py : py > bottom ? py - bottom : 0;
  return Math.hypot(dx, dy);
}

const ENGLISH_STOP_WORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'from', 'with',
  'into', 'onto', 'upon', 'as', 'is', 'was', 'were', 'be', 'been', 'are', 'am',
  'he', 'she', 'it', 'they', 'we', 'you', 'i', 'him', 'her', 'them', 'us', 'me',
  'his', 'their', 'our', 'my', 'your', 'its', 'that', 'this', 'these', 'those',
  'who', 'whom', 'which', 'and', 'but', 'or', 'nor', 'so', 'not', 'no', 'if',
  'then', 'than', 'when', 'where', 'while', 'have', 'has', 'had', 'do', 'does',
  'did', 'will', 'shall', 'would', 'should', 'may', 'might', 'can', 'could',
  'there', 'here', 'also', 'even', 'very', 'out', 'up', 'down', 'off', 'over',
]);

const GLOSS_SYNONYMS: Record<string, string[]> = {
  begot: ['father', 'fathered', 'begat', 'begot'],
  begat: ['father', 'fathered', 'begat', 'begot'],
  fathered: ['father', 'fathered', 'begot'],
  deportation: ['deportation', 'exile', 'carrying away'],
  exile: ['deportation', 'exile', 'captivity'],
  yhwh: ['lord', 'yahweh'],
  yahweh: ['lord', 'yahweh'],
  jehovah: ['lord'],
  christ: ['christ', 'messiah', 'anointed'],
  messiah: ['christ', 'messiah', 'anointed'],
  behold: ['behold', 'look', 'see'],
  unto: ['to', 'unto'],
  dwelt: ['dwelt', 'lived', 'tabernacled'],
  spake: ['spoke', 'said', 'speaking'],
  saith: ['says', 'said'],
  thou: ['you'],
  thee: ['you'],
  thy: ['your'],
  ye: ['you'],
  hath: ['has'],
  doth: ['does'],
  brethren: ['brothers', 'brethren'],
  brothers: ['brothers', 'brethren'],
  scriptures: ['scriptures', 'scripture', 'writings'],
  scripture: ['scripture', 'scriptures', 'writing'],
  generations: ['generations', 'genealogy', 'generation'],
  genealogy: ['genealogy', 'generations', 'book'],
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeGlossTokens(rawGloss: string): string[] {
  const stripped = rawGloss
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\(([^)]*)\)/g, ' $1 ')
    .replace(/["""'`.,;:!?—–/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped) return [];
  return stripped.split(' ').filter(Boolean);
}

function normalizeEnglishStem(tok: string): string {
  const lower = tok.toLowerCase().replace(/['’]s$/i, '').replace(/['’]/g, '');
  if (lower.length <= 4) return lower;
  return lower.replace(/(?:ing|eth|est|ed|es|s)$/i, '');
}

function findMatchingWordForEnglishToken(
  wordText: string,
  tokenIndex: number,
  totalWordTokens: number,
  verseWords: CodexFolioWord[],
): CodexFolioWord | null {
  if (verseWords.length === 0) return null;
  if (verseWords.length === 1) return verseWords[0];

  const cleanTok = wordText.toLowerCase().replace(/['’]s$/i, '').replace(/['’]/g, '');
  const tokStem = normalizeEnglishStem(cleanTok);
  const tokSyns = new Set((GLOSS_SYNONYMS[cleanTok] ?? []).map((s) => s.toLowerCase()));
  const enRatio = totalWordTokens > 1 ? tokenIndex / (totalWordTokens - 1) : 0.5;
  const isStop = ENGLISH_STOP_WORDS.has(cleanTok) || cleanTok.length < 3;

  let bestWord: CodexFolioWord = verseWords[0];
  let bestScore = -Infinity;

  for (let wi = 0; wi < verseWords.length; wi += 1) {
    const wd = verseWords[wi];
    const wdRatio = verseWords.length > 1 ? wi / (verseWords.length - 1) : 0.5;
    const posDist = Math.abs(enRatio - wdRatio);
    const glossTokens = normalizeGlossTokens(wd.gloss || '');

    let lexicalScore = 0;
    for (const rawGt of glossTokens) {
      const gt = rawGt.toLowerCase().replace(/['’]s$/i, '').replace(/['’]/g, '');
      if (!gt) continue;
      const gtStem = normalizeEnglishStem(gt);
      const gtSyns = GLOSS_SYNONYMS[gt] ?? [];

      if (gt === cleanTok) {
        lexicalScore = Math.max(lexicalScore, isStop ? 50 : 100);
      } else if (
        tokSyns.has(gt) ||
        gtSyns.some((syn) => syn.toLowerCase() === cleanTok)
      ) {
        lexicalScore = Math.max(lexicalScore, 85);
      } else if (
        !isStop &&
        cleanTok.length >= 4 &&
        gt.length >= 4 &&
        (gtStem === tokStem || gt.startsWith(tokStem) || cleanTok.startsWith(gtStem))
      ) {
        lexicalScore = Math.max(lexicalScore, 72);
      } else if (
        !isStop &&
        cleanTok.length >= 4 &&
        gt.length >= 4 &&
        (gt.includes(cleanTok) || cleanTok.includes(gt))
      ) {
        lexicalScore = Math.max(lexicalScore, 35);
      }
    }

    const totalScore = lexicalScore > 0 ? lexicalScore - posDist * 20 : -posDist;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestWord = wd;
    }
  }

  return bestWord;
}

function findBestEnglishHighlightRange(
  text: string,
  activeWord: CodexFolioWord | null,
  verseWords: CodexFolioWord[],
): { start: number; end: number } | null {
  if (!text || !activeWord) return null;
  const rawGloss = (activeWord.gloss || '').trim();
  if (!rawGloss) return null;

  const tokens = normalizeGlossTokens(rawGloss);
  if (tokens.length === 0) return null;
  const stripped = tokens.join(' ');
  const contentTokens = tokens.filter(
    (t) => t.length >= 3 && !ENGLISH_STOP_WORDS.has(t.toLowerCase()),
  );

  const candidates: string[] = [];
  const pushUnique = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    if (!candidates.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      candidates.push(clean);
    }
  };

  if (tokens.length > 1) {
    let startIdx = 0;
    while (startIdx < tokens.length - 1 && ENGLISH_STOP_WORDS.has(tokens[startIdx].toLowerCase())) {
      startIdx += 1;
    }
    if (startIdx < tokens.length) {
      pushUnique(tokens.slice(startIdx).join(' '));
    }
    pushUnique(stripped);
  }

  const sortedContent = [...contentTokens].sort((a, b) => b.length - a.length);
  for (const tok of sortedContent) {
    pushUnique(tok);
    const syns = GLOSS_SYNONYMS[tok.toLowerCase()];
    if (syns) {
      for (const syn of syns) pushUnique(syn);
    }
  }

  if (candidates.length === 0) {
    for (const tok of tokens) {
      pushUnique(tok);
    }
  }

  const wordPosInVerse = Math.max(
    0,
    verseWords.findIndex((w) => w.id === activeWord.id),
  );
  const targetRatio =
    verseWords.length > 1 ? wordPosInVerse / (verseWords.length - 1) : 0.5;

  for (const cand of candidates) {
    const isSingleWord = !cand.includes(' ');
    const pattern =
      isSingleWord && cand.length >= 4
        ? `\\b${escapeRegExp(cand)}(?:s|es|ed|ing)?\\b`
        : `\\b${escapeRegExp(cand)}\\b`;
    let re: RegExp;
    try {
      re = new RegExp(pattern, 'gi');
    } catch {
      continue;
    }
    const matches: Array<{ start: number; end: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      matches.push({ start: m.index, end: m.index + m[0].length });
      if (m.index === re.lastIndex) re.lastIndex += 1;
    }
    if (matches.length > 0) {
      return matches.reduce((best, cur) => {
        const bestRatio = (best.start + best.end) / 2 / Math.max(1, text.length);
        const curRatio = (cur.start + cur.end) / 2 / Math.max(1, text.length);
        return Math.abs(curRatio - targetRatio) < Math.abs(bestRatio - targetRatio) ? cur : best;
      });
    }
  }

  return null;
}

type EnglishTextPart =
  | { type: 'word'; text: string; start: number; end: number; wordIdx: number }
  | { type: 'sep'; text: string; start: number; end: number };

function renderInteractiveEnglish(
  text: string,
  activeWord: CodexFolioWord | null,
  verseWords: CodexFolioWord[],
  onSelectWord: (word: CodexFolioWord) => void,
): React.ReactNode {
  if (!text) return text;

  const bestMatch = findBestEnglishHighlightRange(text, activeWord, verseWords);
  const tokenRe = /([A-Za-z\u00C0-\u024F0-9]+(?:['’][A-Za-z\u00C0-\u024F0-9]+)*)/g;
  const parts: EnglishTextPart[] = [];
  let lastIndex = 0;
  let wordIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({
        type: 'sep',
        text: text.slice(lastIndex, match.index),
        start: lastIndex,
        end: match.index,
      });
    }
    const start = match.index;
    const end = start + match[0].length;
    parts.push({
      type: 'word',
      text: match[0],
      start,
      end,
      wordIdx,
    });
    wordIdx += 1;
    lastIndex = end;
  }

  if (lastIndex < text.length) {
    parts.push({
      type: 'sep',
      text: text.slice(lastIndex),
      start: lastIndex,
      end: text.length,
    });
  }

  const totalWordTokens = wordIdx;
  let assignedTestId = false;

  return parts.map((part, idx) => {
    if (part.type === 'sep') {
      return <React.Fragment key={`sep-${idx}`}>{part.text}</React.Fragment>;
    }

    const isHighlighted = Boolean(
      bestMatch && part.end > bestMatch.start && part.start < bestMatch.end,
    );

    const handleWordClick = (e: React.MouseEvent<HTMLElement>) => {
      const selection = window.getSelection?.()?.toString()?.trim();
      if (selection) return;
      e.stopPropagation();
      if (verseWords.length === 0) return;
      const matched = findMatchingWordForEnglishToken(
        part.text,
        part.wordIdx,
        totalWordTokens,
        verseWords,
      );
      if (matched) {
        onSelectWord(matched);
      }
    };

    if (isHighlighted) {
      const testId = !assignedTestId ? 'codex-en-highlight' : undefined;
      assignedTestId = true;
      return (
        <mark
          key={`w-${part.wordIdx}`}
          className="codex-en-highlight codex-en-word"
          data-testid={testId}
          onClick={handleWordClick}
        >
          {part.text}
        </mark>
      );
    }

    return (
      <span
        key={`w-${part.wordIdx}`}
        className="codex-en-word"
        onClick={handleWordClick}
      >
        {part.text}
      </span>
    );
  });
}

export const CodexReaderView: React.FC<CodexReaderViewProps> = ({
  isOpen,
  codexId,
  initialFolio,
  initialVerse,
  originLabel,
  onClose,
  onJumpToEnglishVerse,
  onCompareVerseSources,
  onSwitchCodex,
  onOpenCampaign,
  onOpenWordSearch,
}) => {
  const { manifest, loading: manifestLoading, findFolioForVerse } = useCodexManifest(
    isOpen ? codexId : null,
  );

  const isRtl = codexId === 'leningrad-codex' || manifest?.direction === 'rtl';
  const languageLabel = isRtl ? 'Hebrew' : 'Greek';
  const sourceInfo = INTERMEDIARY_SOURCES_BY_ID[codexId];

  const [activeFolioIndex, setActiveFolioIndex] = useState<number>(0);
  const [hasResolvedInitialFolio, setHasResolvedInitialFolio] = useState(false);
  const [isLacunaEndplate, setIsLacunaEndplate] = useState(false);
  const [pageTurnAnim, setPageTurnAnim] = useState<PageTurnAnim>(null);

  const [trayDetent, setTrayDetent] = useState<TrayDetent>('split');
  const [trayMode, setTrayMode] = useState<TrayMode>('paired');
  const [showWordBoxes, setShowWordBoxes] = useState<boolean>(false);
  const [isJumpOpen, setIsJumpOpen] = useState<boolean>(false);
  const [isInfoOpen, setIsInfoOpen] = useState<boolean>(false);
  const [scrubIndex, setScrubIndex] = useState<number>(0);

  const [activeColumn, setActiveColumn] = useState<number>(1);
  const [activeVerseKey, setActiveVerseKey] = useState<string | null>(null);
  const [activeWordId, setActiveWordId] = useState<string | null>(null);
  const [originHaloKey, setOriginHaloKey] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 360, h: 360 });
  const [camera, setCamera] = useState<CameraState>({ zoom: 1, panX: 0, panY: 0 });
  const [cameraAnimated, setCameraAnimated] = useState<boolean>(false);

  // Gesture & tracking refs
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    mode: 'idle' | 'pan-or-swipe' | 'pinch';
    startX: number;
    startY: number;
    startLocalX: number;
    movedDist: number;
    startPanX: number;
    startPanY: number;
    startZoom: number;
    pinchStartDist: number;
    pinchStartCenterX: number;
    pinchStartCenterY: number;
    pinchStartZoom: number;
    pinchStartPanX: number;
    pinchStartPanY: number;
  }>({
    mode: 'idle',
    startX: 0,
    startY: 0,
    startLocalX: 0,
    movedDist: 0,
    startPanX: 0,
    startPanY: 0,
    startZoom: 1,
    pinchStartDist: 1,
    pinchStartCenterX: 0,
    pinchStartCenterY: 0,
    pinchStartZoom: 1,
    pinchStartPanX: 0,
    pinchStartPanY: 0,
  });
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });

  const lockedWordRef = useRef<{ wordId: string; verseKey: string; verseBoxPct: { x: number; y: number; w: number; h: number } } | null>(null);
  const reticleSyncRef = useRef<{ timer: number | null; lastPanX: number; lastPanY: number }>({
    timer: null,
    lastPanX: 0,
    lastPanY: 0,
  });
  const appliedInitialFocusRef = useRef<string | null>(null);
  const preloadCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const trayDragRef = useRef<{ startY: number; active: boolean }>({ startY: 0, active: false });
  const passageBodyRef = useRef<HTMLDivElement | null>(null);
  const passageWordRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const passageVerseRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Reset UI state whenever closed or codex switches
  useEffect(() => {
    if (!isOpen) {
      setHasResolvedInitialFolio(false);
      setIsLacunaEndplate(false);
      setIsJumpOpen(false);
      setIsInfoOpen(false);
      setTrayDetent('split');
      setOriginHaloKey(null);
      appliedInitialFocusRef.current = null;
      lockedWordRef.current = null;
      return;
    }
    setHasResolvedInitialFolio(false);
    setIsLacunaEndplate(false);
    setIsJumpOpen(false);
    setIsInfoOpen(false);
    setTrayDetent('split');
    setTrayMode('paired');
    setShowWordBoxes(false);
    setOriginHaloKey(null);
    appliedInitialFocusRef.current = null;
    lockedWordRef.current = null;
  }, [isOpen, codexId, initialFolio, initialVerse?.bookId, initialVerse?.chapter, initialVerse?.verse]);

  // Resolve initial folio index once manifest is loaded
  useEffect(() => {
    if (!isOpen || !manifest || hasResolvedInitialFolio) return;
    const folios = manifest.folios;
    if (!folios || folios.length === 0) return;

    let idx = -1;
    if (initialFolio) {
      const target = initialFolio.trim().toLowerCase();
      idx = folios.findIndex(
        (f) =>
          f.folio.toLowerCase() === target ||
          f.label.toLowerCase() === target ||
          f.folio.toLowerCase() === `p.${target}`,
      );
    }
    if (idx < 0 && initialVerse) {
      const matched = findFolioForVerse(
        initialVerse.bookId,
        initialVerse.chapter,
        initialVerse.verse,
      );
      if (matched) {
        idx = folios.findIndex((f) => f.folio === matched.folio);
      }
    }
    if (idx < 0) {
      const saved = getLastReadCodexFolio(codexId);
      if (saved) {
        idx = folios.findIndex((f) => f.folio === saved);
      }
    }
    if (idx < 0) idx = 0;

    setActiveFolioIndex(idx);
    setScrubIndex(idx);
    setHasResolvedInitialFolio(true);
  }, [isOpen, manifest, hasResolvedInitialFolio, initialFolio, initialVerse, findFolioForVerse, codexId]);

  const folios = manifest?.folios ?? [];
  const activeFolioEntry: CodexFolioEntry | null =
    hasResolvedInitialFolio && folios[activeFolioIndex] ? folios[activeFolioIndex] : null;
  const prevFolioEntry: CodexFolioEntry | null =
    hasResolvedInitialFolio && activeFolioIndex > 0 ? folios[activeFolioIndex - 1] : null;
  const nextFolioEntry: CodexFolioEntry | null =
    hasResolvedInitialFolio && activeFolioIndex < folios.length - 1
      ? folios[activeFolioIndex + 1]
      : null;

  // Save last-read folio bookmark
  useEffect(() => {
    if (!isOpen || !activeFolioEntry || isLacunaEndplate) return;
    saveLastReadCodexFolio(codexId, activeFolioEntry.folio);
  }, [isOpen, codexId, activeFolioEntry, isLacunaEndplate]);

  // Load verse/word data for active folio
  const { verses, words, loading: folioDataLoading } = useCodexFolioData(
    codexId,
    isOpen ? activeFolioEntry : null,
    nextFolioEntry,
    prevFolioEntry,
  );

  // Measure canvas viewport
  useEffect(() => {
    if (!isOpen) return;
    const el = canvasRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setCanvasSize({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isOpen, trayDetent]);

  // Base image dimensions at 1.0x fit inside canvas
  const baseGeom = useMemo(() => {
    const imgW = activeFolioEntry?.imageWidth || 1000;
    const imgH = activeFolioEntry?.imageHeight || 1090;
    const pad = 10;
    const availW = Math.max(120, canvasSize.w - pad);
    const availH = Math.max(120, canvasSize.h - pad);
    const fitScale = Math.min(availW / imgW, availH / imgH);
    return {
      baseW: imgW * fitScale,
      baseH: imgH * fitScale,
    };
  }, [activeFolioEntry?.imageWidth, activeFolioEntry?.imageHeight, canvasSize.w, canvasSize.h]);

  const clampPan = useCallback(
    (rawPanX: number, rawPanY: number, zoom: number): { panX: number; panY: number } => {
      const scaledW = baseGeom.baseW * zoom;
      const scaledH = baseGeom.baseH * zoom;
      const marginX = zoom > 1.05 ? 18 : 0;
      const marginY = zoom > 1.05 ? 24 : 0;

      const panX =
        scaledW <= canvasSize.w
          ? (canvasSize.w - scaledW) / 2
          : clamp(rawPanX, canvasSize.w - scaledW - marginX, marginX);

      const panY =
        scaledH <= canvasSize.h
          ? (canvasSize.h - scaledH) / 2
          : clamp(rawPanY, canvasSize.h - scaledH - marginY, marginY);

      return { panX, panY };
    },
    [baseGeom.baseW, baseGeom.baseH, canvasSize.w, canvasSize.h],
  );

  const getFullFitCamera = useCallback((): CameraState => {
    const { panX, panY } = clampPan(
      (canvasSize.w - baseGeom.baseW) / 2,
      (canvasSize.h - baseGeom.baseH) / 2,
      1,
    );
    return { zoom: 1, panX, panY };
  }, [baseGeom.baseW, baseGeom.baseH, canvasSize.w, canvasSize.h, clampPan]);

  const getColFitCamera = useCallback(
    (colNum: number, targetYFrac?: number): CameraState => {
      const colBounds = activeFolioEntry?.colBoundsPct ?? [];
      const colBound =
        colBounds.find((c) => c.col === colNum) ??
        colBounds[0] ?? { col: 1, xMin: 8, xMax: 36 };
      const colWFrac = Math.max(0.16, (colBound.xMax - colBound.xMin) / 100);
      const colFitZoom = clamp((canvasSize.w * 0.86) / (colWFrac * baseGeom.baseW), 2.2, 4.0);

      const colCenterBx = ((colBound.xMin + colBound.xMax) / 200) * baseGeom.baseW;
      const rawPanX = canvasSize.w / 2 - colCenterBx * colFitZoom;

      const yFrac = targetYFrac ?? 0.14;
      const anchorScreenY = targetYFrac != null ? canvasSize.h * 0.38 : canvasSize.h * 0.22;
      const rawPanY = anchorScreenY - yFrac * baseGeom.baseH * colFitZoom;

      const clamped = clampPan(rawPanX, rawPanY, colFitZoom);
      return { zoom: colFitZoom, ...clamped };
    },
    [activeFolioEntry?.colBoundsPct, baseGeom.baseW, baseGeom.baseH, canvasSize.w, canvasSize.h, clampPan],
  );

  const animateCameraTo = useCallback((next: CameraState, animated = true) => {
    setCameraAnimated(animated);
    setCamera(next);
  }, []);

  // Preload [folio - 1, folio + 1] off-main-thread, capped at <= 3 decoded images in RAM
  useEffect(() => {
    if (!isOpen || !activeFolioEntry) return;
    const urlsToKeep = new Set<string>();
    const currentUrl = assetUrl(activeFolioEntry.imagePath);
    const prevUrl = prevFolioEntry ? assetUrl(prevFolioEntry.imagePath) : null;
    const nextUrl = nextFolioEntry ? assetUrl(nextFolioEntry.imagePath) : null;

    urlsToKeep.add(currentUrl);
    if (prevUrl) urlsToKeep.add(prevUrl);
    if (nextUrl) urlsToKeep.add(nextUrl);

    const cache = preloadCacheRef.current;
    for (const [key] of cache) {
      if (!urlsToKeep.has(key)) {
        cache.delete(key);
      }
    }

    const timer = window.setTimeout(() => {
      [nextUrl, prevUrl].forEach((u) => {
        if (!u || cache.has(u)) return;
        const img = new Image();
        img.decoding = 'async';
        img.src = u;
        if (typeof img.decode === 'function') {
          img.decode().catch(() => {});
        }
        cache.set(u, img);
      });
    }, 90);

    return () => window.clearTimeout(timer);
  }, [isOpen, activeFolioEntry, prevFolioEntry, nextFolioEntry]);

  // Initial framing on folio entry (Column 1 top immediately; refined to initialVerse once data arrives)
  useEffect(() => {
    if (!isOpen || !activeFolioEntry || isLacunaEndplate) return;
    setActiveColumn(1);
    lockedWordRef.current = null;
    const initCam = getColFitCamera(1);
    animateCameraTo(initCam, false);
    reticleSyncRef.current.lastPanX = initCam.panX;
    reticleSyncRef.current.lastPanY = initCam.panY;
  }, [isOpen, activeFolioEntry?.folio, isLacunaEndplate]);

  // Once verses load for the folio, focus initialVerse (if Journey A) or first verse
  useEffect(() => {
    if (!isOpen || !activeFolioEntry || verses.length === 0 || isLacunaEndplate) return;

    const focusToken = `${codexId}:${activeFolioEntry.folio}:${initialVerse?.bookId ?? ''}:${initialVerse?.chapter ?? ''}:${initialVerse?.verse ?? ''}`;
    const shouldFocusInitialVerse =
      Boolean(initialVerse) && appliedInitialFocusRef.current !== focusToken;

    if (shouldFocusInitialVerse && initialVerse) {
      const targetVerse =
        verses.find(
          (v) =>
            v.bookId === initialVerse.bookId &&
            v.chapter === initialVerse.chapter &&
            v.verse === initialVerse.verse,
        ) ?? null;

      if (targetVerse) {
        appliedInitialFocusRef.current = focusToken;
        const targetWord =
          (initialVerse.wordIndex != null
            ? targetVerse.words.find((w) => w.wordIndex === initialVerse.wordIndex)
            : null) ?? targetVerse.words[0] ?? null;

        setActiveColumn(targetVerse.column);
        setActiveVerseKey(targetVerse.key);
        setActiveWordId(targetWord?.id ?? null);
        if (targetWord) {
          lockedWordRef.current = {
            wordId: targetWord.id,
            verseKey: targetVerse.key,
            verseBoxPct: targetVerse.verseBoxPct,
          };
        }

        const focusYFrac =
          (targetVerse.verseBoxPct.y + targetVerse.verseBoxPct.h * 0.5) / 100;
        const cam = getColFitCamera(targetVerse.column, focusYFrac);
        animateCameraTo(cam, true);
        reticleSyncRef.current.lastPanX = cam.panX;
        reticleSyncRef.current.lastPanY = cam.panY;

        setOriginHaloKey(targetVerse.key);
        const haloTimer = window.setTimeout(() => setOriginHaloKey(null), 1250);
        return () => window.clearTimeout(haloTimer);
      }
    }

    // Fresh folio default: select first verse/word in Column 1 if none active on this folio
    const stillOnFolio = activeVerseKey && verses.some((v) => v.key === activeVerseKey);
    if (!stillOnFolio) {
      const firstVerse = verses.find((v) => v.column === 1) ?? verses[0];
      setActiveColumn(firstVerse.column);
      setActiveVerseKey(firstVerse.key);
      setActiveWordId(firstVerse.words[0]?.id ?? null);
    }
  }, [isOpen, codexId, activeFolioEntry?.folio, verses, initialVerse, isLacunaEndplate]);

  // Active verse & word lookup
  const activeVerse: CodexFolioVerse | null = useMemo(() => {
    if (verses.length === 0) return null;
    if (activeVerseKey) {
      const found = verses.find((v) => v.key === activeVerseKey);
      if (found) return found;
    }
    return verses[0];
  }, [verses, activeVerseKey]);

  const activeWord: CodexFolioWord | null = useMemo(() => {
    if (!activeVerse) return null;
    if (activeWordId) {
      const found =
        activeVerse.words.find((w) => w.id === activeWordId) ??
        words.find((w) => w.id === activeWordId);
      if (found) return found;
    }
    return activeVerse.words[0] ?? null;
  }, [activeVerse, activeWordId, words]);

  // Lexicon & Scribal Insights for active word
  const { entry: lexiconEntry, loading: lexiconLoading } = useLexiconEntry(activeWord?.strongs);
  const wordInsights = useMemo(() => {
    if (!activeWord) return null;
    return getWordInsights({
      strongs: activeWord.strongs,
      originalWord: activeWord.orig,
      ancientWord: activeWord.ancient,
      gloss: activeWord.gloss,
      manuscriptId: codexId,
      language: languageLabel,
    });
  }, [activeWord, codexId, languageLabel]);

  // Reticle viewport-sync logic ((50%, 38%), 150ms / 16px hysteresis)
  const syncReticleToCamera = useCallback(
    (cam: CameraState) => {
      if (!activeFolioEntry || verses.length === 0 || baseGeom.baseW <= 0 || baseGeom.baseH <= 0) {
        return;
      }

      const rx = canvasSize.w * 0.5;
      const ry = canvasSize.h * 0.38;
      const fx = ((rx - cam.panX) / (cam.zoom * baseGeom.baseW)) * 100;
      const fy = ((ry - cam.panY) / (cam.zoom * baseGeom.baseH)) * 100;

      // Determine column from fx
      const cols = activeFolioEntry.colBoundsPct ?? [];
      let matchedCol = activeColumn;
      if (cols.length > 0) {
        const directCol = cols.find((c) => fx >= c.xMin - 2 && fx <= c.xMax + 2);
        if (directCol) {
          matchedCol = directCol.col;
        } else {
          let bestCol = cols[0];
          let bestDist = Infinity;
          for (const c of cols) {
            const cx = (c.xMin + c.xMax) / 2;
            const d = Math.abs(fx - cx);
            if (d < bestDist) {
              bestDist = d;
              bestCol = c;
            }
          }
          matchedCol = bestCol.col;
        }
        if (matchedCol !== activeColumn) {
          setActiveColumn(matchedCol);
        }
      }

      // Check explicit word tap lock (unlock only once user pans > 45px outside its verse box)
      if (lockedWordRef.current) {
        const vb = lockedWordRef.current.verseBoxPct;
        const left = cam.panX + (vb.x / 100) * baseGeom.baseW * cam.zoom;
        const top = cam.panY + (vb.y / 100) * baseGeom.baseH * cam.zoom;
        const right = left + (vb.w / 100) * baseGeom.baseW * cam.zoom;
        const bottom = top + (vb.h / 100) * baseGeom.baseH * cam.zoom;
        const dist = distToRectPx(rx, ry, left, top, right, bottom);
        if (dist <= 45) {
          return;
        }
        lockedWordRef.current = null;
      }

      // Pick verse at (matchedCol, fy)
      const colVerses = verses.filter((v) => v.column === matchedCol);
      const candidates = colVerses.length > 0 ? colVerses : verses;

      let chosenVerse =
        candidates.find(
          (v) =>
            v.verseBoxPct.w > 0 &&
            v.verseBoxPct.h > 0 &&
            fy >= v.verseBoxPct.y - 1.2 &&
            fy <= v.verseBoxPct.y + v.verseBoxPct.h + 1.2,
        ) ?? null;

      if (!chosenVerse) {
        let bestDist = Infinity;
        for (const v of candidates) {
          const cy = v.verseBoxPct.y + v.verseBoxPct.h / 2;
          const d = Math.abs(fy - cy);
          if (d < bestDist) {
            bestDist = d;
            chosenVerse = v;
          }
        }
      }

      if (!chosenVerse) return;

      // Find nearest word inside chosenVerse constrained to column x-bounds
      let bestWord: CodexFolioWord | null = chosenVerse.words[0] ?? null;
      let bestWordDist = Infinity;
      for (const wd of chosenVerse.words) {
        const cx = wd.pct.x + wd.pct.w / 2;
        const cy = wd.pct.y + wd.pct.h / 2;
        const d = Math.hypot(fx - cx, fy - cy);
        if (d < bestWordDist) {
          bestWordDist = d;
          bestWord = wd;
        }
      }

      setActiveVerseKey(chosenVerse.key);
      if (bestWord) {
        setActiveWordId(bestWord.id);
      }
    },
    [activeFolioEntry, verses, baseGeom.baseW, baseGeom.baseH, canvasSize.w, canvasSize.h, activeColumn],
  );

  const scheduleReticleSync = useCallback(
    (nextCam: CameraState) => {
      const distMoved = Math.hypot(
        nextCam.panX - reticleSyncRef.current.lastPanX,
        nextCam.panY - reticleSyncRef.current.lastPanY,
      );
      if (distMoved < 16) return;

      if (reticleSyncRef.current.timer !== null) {
        window.clearTimeout(reticleSyncRef.current.timer);
      }
      reticleSyncRef.current.timer = window.setTimeout(() => {
        reticleSyncRef.current.timer = null;
        reticleSyncRef.current.lastPanX = nextCam.panX;
        reticleSyncRef.current.lastPanY = nextCam.panY;
        syncReticleToCamera(nextCam);
      }, 150);
    },
    [syncReticleToCamera],
  );

  useEffect(() => {
    return () => {
      if (reticleSyncRef.current.timer !== null) {
        window.clearTimeout(reticleSyncRef.current.timer);
      }
    };
  }, []);

  // Page turn helpers
  const triggerFolioChange = useCallback(
    (nextIdx: number, anim: PageTurnAnim) => {
      if (nextIdx < 0 || nextIdx >= folios.length) return;
      hapticLight();
      setIsLacunaEndplate(false);
      setPageTurnAnim(anim);
      setActiveFolioIndex(nextIdx);
      setScrubIndex(nextIdx);
      setActiveVerseKey(null);
      setActiveWordId(null);
      lockedWordRef.current = null;
      window.setTimeout(() => setPageTurnAnim(null), 290);
    },
    [folios.length],
  );

  const goNextFolio = useCallback(() => {
    if (activeFolioIndex < folios.length - 1) {
      triggerFolioChange(activeFolioIndex + 1, isRtl ? 'rtl-next' : 'ltr-next');
    } else if (codexId === 'codex-vaticanus' && manifest?.endLacuna && !isLacunaEndplate) {
      hapticLight();
      setIsLacunaEndplate(true);
    }
  }, [activeFolioIndex, folios.length, triggerFolioChange, isRtl, codexId, manifest?.endLacuna, isLacunaEndplate]);

  const goPrevFolio = useCallback(() => {
    if (isLacunaEndplate) {
      hapticLight();
      setIsLacunaEndplate(false);
      return;
    }
    if (activeFolioIndex > 0) {
      triggerFolioChange(activeFolioIndex - 1, isRtl ? 'rtl-prev' : 'ltr-prev');
    }
  }, [isLacunaEndplate, activeFolioIndex, triggerFolioChange, isRtl]);

  // Column Hop / Next Page
  const handleNextColOrPage = useCallback(() => {
    if (!activeFolioEntry) return;
    if (activeColumn < activeFolioEntry.columns) {
      const nextCol = activeColumn + 1;
      hapticSelection();
      lockedWordRef.current = null;
      setActiveColumn(nextCol);
      const cam = getColFitCamera(nextCol, 0.14);
      animateCameraTo(cam, true);
      const firstInCol = verses.find((v) => v.column === nextCol);
      if (firstInCol) {
        setActiveVerseKey(firstInCol.key);
        setActiveWordId(firstInCol.words[0]?.id ?? null);
      }
    } else {
      goNextFolio();
    }
  }, [activeFolioEntry, activeColumn, getColFitCamera, animateCameraTo, verses, goNextFolio]);

  // Select a word (from folio tap OR companion tray click)
  const selectWord = useCallback(
    (word: CodexFolioWord, verse: CodexFolioVerse, panToWord: boolean) => {
      hapticSelection();
      setActiveColumn(word.column);
      setActiveVerseKey(verse.key);
      setActiveWordId(word.id);
      lockedWordRef.current = {
        wordId: word.id,
        verseKey: verse.key,
        verseBoxPct: verse.verseBoxPct,
      };

      if (panToWord) {
        const targetZoom = camera.zoom > 1.05 ? camera.zoom : getColFitCamera(word.column).zoom;
        const wx = ((word.pct.x + word.pct.w / 2) / 100) * baseGeom.baseW;
        const wy = ((word.pct.y + word.pct.h / 2) / 100) * baseGeom.baseH;
        const rawPanX = canvasSize.w * 0.5 - wx * targetZoom;
        const rawPanY = canvasSize.h * 0.42 - wy * targetZoom;
        const clamped = clampPan(rawPanX, rawPanY, targetZoom);
        animateCameraTo({ zoom: targetZoom, ...clamped }, true);
      }
    },
    [camera.zoom, getColFitCamera, baseGeom.baseW, baseGeom.baseH, canvasSize.w, canvasSize.h, clampPan, animateCameraTo],
  );

  // Scroll active verse & word directly into view inside Companion Tray across Paired, Source, and ESV modes
  useEffect(() => {
    if (trayDetent === 'whisper') return;
    const rafId = window.requestAnimationFrame(() => {
      const container = passageBodyRef.current;
      if (!container) return;

      const verseKey = activeVerse?.key ?? activeVerseKey;
      const wordId = activeWord?.id ?? activeWordId;

      let targetEl: HTMLElement | null = null;
      if (trayMode === 'esv') {
        targetEl = verseKey ? passageVerseRefs.current[verseKey] ?? null : null;
      } else if (trayMode === 'source') {
        targetEl =
          (wordId ? passageWordRefs.current[wordId] ?? null : null) ??
          (verseKey ? passageVerseRefs.current[verseKey] ?? null : null);
      } else {
        targetEl = wordId ? passageWordRefs.current[wordId] ?? null : null;
      }

      if (!targetEl) {
        if (trayMode === 'paired') {
          container.scrollTo({ top: 0, behavior: 'auto' });
        }
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const relativeTop = targetRect.top - containerRect.top + container.scrollTop;

      if (trayMode === 'esv') {
        // Place the active verse cleanly at the top of the ESV drawer
        container.scrollTo({ top: Math.max(0, relativeTop - 6), behavior: 'smooth' });
      } else if (trayMode === 'source') {
        // Keep the active word + its verse number clearly visible near the upper third
        const desiredTop = Math.max(0, relativeTop - Math.min(28, containerRect.height * 0.22));
        container.scrollTo({ top: desiredTop, behavior: 'smooth' });
      } else {
        // Paired mode: keep the active digital word visible (and show English translation below)
        const desiredTop = Math.max(0, relativeTop - 8);
        container.scrollTo({ top: desiredTop, behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeWord?.id, activeWordId, activeVerse?.key, activeVerseKey, trayMode, trayDetent, verses.length]);

  // Tap hit-testing on canvas (14px nearest-box radius constrained inside column x-bounds)
  const handleCanvasTap = useCallback(
    (localX: number, localY: number) => {
      if (!activeFolioEntry || baseGeom.baseW <= 0 || baseGeom.baseH <= 0) return;

      const now = performance.now();
      const prevTap = lastTapRef.current;
      const isDoubleTap =
        now - prevTap.time <= 300 && Math.hypot(localX - prevTap.x, localY - prevTap.y) <= 24;

      if (isDoubleTap) {
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        if (camera.zoom > 1.05) {
          animateCameraTo(getFullFitCamera(), true);
        } else {
          const fx = ((localX - camera.panX) / (camera.zoom * baseGeom.baseW)) * 100;
          const fy = ((localY - camera.panY) / (camera.zoom * baseGeom.baseH)) * 100;
          const cols = activeFolioEntry.colBoundsPct ?? [];
          let targetCol = cols[0]?.col ?? 1;
          let bestDist = Infinity;
          for (const c of cols) {
            const d = Math.abs(fx - (c.xMin + c.xMax) / 2);
            if (d < bestDist) {
              bestDist = d;
              targetCol = c.col;
            }
          }
          animateCameraTo(getColFitCamera(targetCol, clamp(fy / 100, 0.05, 0.95)), true);
        }
        return;
      }

      lastTapRef.current = { time: now, x: localX, y: localY };

      if (words.length === 0) return;

      const fx = ((localX - camera.panX) / (camera.zoom * baseGeom.baseW)) * 100;
      const fy = ((localY - camera.panY) / (camera.zoom * baseGeom.baseH)) * 100;

      // Constrain hit-testing inside column x-bounds so Masorah marginalia / distigmai never hijack taps
      const cols = activeFolioEntry.colBoundsPct ?? [];
      const colMatch =
        cols.length > 0 ? cols.find((c) => fx >= c.xMin - 2.5 && fx <= c.xMax + 2.5) : { col: 1 };
      if (!colMatch) return;

      let bestWord: CodexFolioWord | null = null;
      let bestDistPx = 14.001;

      for (const wd of words) {
        if (cols.length > 0 && wd.column !== colMatch.col) continue;
        const segments = wd.allSegmentsPct && wd.allSegmentsPct.length > 0 ? wd.allSegmentsPct : [wd.pct];
        for (const seg of segments) {
          const left = camera.panX + (seg.x / 100) * baseGeom.baseW * camera.zoom;
          const top = camera.panY + (seg.y / 100) * baseGeom.baseH * camera.zoom;
          const right = left + (seg.w / 100) * baseGeom.baseW * camera.zoom;
          const bottom = top + (seg.h / 100) * baseGeom.baseH * camera.zoom;
          const d = distToRectPx(localX, localY, left, top, right, bottom);
          if (d < bestDistPx) {
            bestDistPx = d;
            bestWord = wd;
          }
        }
      }

      if (bestWord) {
        const parentVerse =
          verses.find(
            (v) =>
              v.bookId === bestWord!.bookId &&
              v.chapter === bestWord!.chapter &&
              v.verse === bestWord!.verse,
          ) ?? null;
        if (parentVerse) {
          selectWord(bestWord, parentVerse, false);
        }
      }
      void fy;
    },
    [
      activeFolioEntry,
      baseGeom.baseW,
      baseGeom.baseH,
      camera,
      words,
      verses,
      animateCameraTo,
      getFullFitCamera,
      getColFitCamera,
      selectWord,
    ],
  );

  // Canvas Pointer Event Handlers (Zero-Collision Gesture State Machine)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isLacunaEndplate) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer errors
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    setCameraAnimated(false);

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const p0 = pts[0];
      const p1 = pts[1];
      const dist = Math.max(12, Math.hypot(p1.x - p0.x, p1.y - p0.y));
      const cx = (p0.x + p1.x) / 2 - rect.left;
      const cy = (p0.y + p1.y) / 2 - rect.top;
      gestureRef.current = {
        ...gestureRef.current,
        mode: 'pinch',
        pinchStartDist: dist,
        pinchStartCenterX: cx,
        pinchStartCenterY: cy,
        pinchStartZoom: camera.zoom,
        pinchStartPanX: camera.panX,
        pinchStartPanY: camera.panY,
      };
    } else if (activePointersRef.current.size === 1) {
      gestureRef.current = {
        ...gestureRef.current,
        mode: 'pan-or-swipe',
        startX: e.clientX,
        startY: e.clientY,
        startLocalX: localX,
        movedDist: 0,
        startPanX: camera.panX,
        startPanY: camera.panY,
        startZoom: camera.zoom,
      };
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const g = gestureRef.current;
    const rect = e.currentTarget.getBoundingClientRect();

    if (g.mode === 'pinch' && activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const p0 = pts[0];
      const p1 = pts[1];
      const dist = Math.max(12, Math.hypot(p1.x - p0.x, p1.y - p0.y));
      const cx = (p0.x + p1.x) / 2 - rect.left;
      const cy = (p0.y + p1.y) / 2 - rect.top;

      const nextZoom = clamp(g.pinchStartZoom * (dist / g.pinchStartDist), 1.0, 5.0);
      const bx = (g.pinchStartCenterX - g.pinchStartPanX) / g.pinchStartZoom;
      const by = (g.pinchStartCenterY - g.pinchStartPanY) / g.pinchStartZoom;
      const clamped = clampPan(cx - bx * nextZoom, cy - by * nextZoom, nextZoom);
      const nextCam = { zoom: nextZoom, ...clamped };
      setCamera(nextCam);
      scheduleReticleSync(nextCam);
      return;
    }

    if (g.mode === 'pan-or-swipe') {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      g.movedDist = Math.max(g.movedDist, Math.hypot(dx, dy));

      if (camera.zoom > 1.05) {
        const clamped = clampPan(g.startPanX + dx, g.startPanY + dy, camera.zoom);
        const nextCam = { zoom: camera.zoom, ...clamped };
        setCamera(nextCam);
        scheduleReticleSync(nextCam);
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const g = gestureRef.current;
    activePointersRef.current.delete(e.pointerId);

    if (g.mode === 'pinch') {
      if (activePointersRef.current.size < 2) {
        g.mode = 'idle';
      }
      return;
    }

    if (g.mode === 'pan-or-swipe') {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;

      if (g.movedDist <= 6) {
        handleCanvasTap(e.clientX - rect.left, e.clientY - rect.top);
      } else if (camera.zoom <= 1.05) {
        const fromSafeInterior =
          g.startLocalX > 24 && g.startLocalX < Math.max(25, rect.width - 24);
        if (
          fromSafeInterior &&
          Math.abs(dx) > 48 &&
          Math.abs(dx) > 1.6 * Math.abs(dy)
        ) {
          if (isRtl) {
            if (dx > 0) goNextFolio();
            else goPrevFolio();
          } else {
            if (dx < 0) goNextFolio();
            else goPrevFolio();
          }
        }
      } else {
        // Final reticle settle after pan release
        syncReticleToCamera(camera);
      }
      g.mode = 'idle';
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isLacunaEndplate) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = clamp(camera.zoom * factor, 1.0, 5.0);
    const bx = (cx - camera.panX) / camera.zoom;
    const by = (cy - camera.panY) / camera.zoom;
    const clamped = clampPan(cx - bx * nextZoom, cy - by * nextZoom, nextZoom);
    const nextCam = { zoom: nextZoom, ...clamped };
    setCameraAnimated(false);
    setCamera(nextCam);
    scheduleReticleSync(nextCam);
  };

  // Layered Escape Dismissal (P9): Info -> Jump -> Expanded Tray -> Lacuna Endplate -> Close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (isInfoOpen) {
        setIsInfoOpen(false);
      } else if (isJumpOpen) {
        setIsJumpOpen(false);
      } else if (trayDetent === 'expanded') {
        setTrayDetent('split');
      } else if (isLacunaEndplate) {
        setIsLacunaEndplate(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, isInfoOpen, isJumpOpen, trayDetent, isLacunaEndplate, onClose]);

  // Companion tray drag gesture between whisper / split / expanded
  const handleTrayDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    trayDragRef.current = { startY: e.clientY, active: true };
  };
  const handleTrayDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!trayDragRef.current.active) return;
    trayDragRef.current.active = false;
    const dy = e.clientY - trayDragRef.current.startY;
    if (dy < -28) {
      setTrayDetent((prev) => (prev === 'whisper' ? 'split' : 'expanded'));
    } else if (dy > 28) {
      setTrayDetent((prev) => (prev === 'expanded' ? 'split' : 'whisper'));
    }
  };

  const handleTrayToggleClick = () => {
    hapticLight();
    setTrayDetent((prev) => {
      if (prev === 'whisper') return 'split';
      if (prev === 'split') return 'whisper';
      return 'split';
    });
  };

  if (!isOpen) return null;

  const isZoomedCol = camera.zoom > 1.05;
  const activeBookId = activeVerse?.bookId ?? activeFolioEntry?.spans[0]?.bookId ?? '';
  const defaultCodexTitle =
    sourceInfo?.shortTitle ??
    (isRtl ? 'Leningrad' : codexId === 'codex-sinaiticus' ? 'Codex Sinaiticus' : 'Vaticanus');
  const activeRefLabel =
    activeVerse?.ref ?? formatVerseRangeShort(activeFolioEntry) ?? defaultCodexTitle;
  const jumpButtonLabel = activeFolioEntry
    ? `${activeFolioEntry.folio} · ${activeRefLabel}`
    : manifestLoading
      ? 'Loading codex…'
      : sourceInfo?.shortTitle ?? 'Codex';

  const activeWordScript = activeWord
    ? formatManuscriptWordScript(
        isRtl ? activeWord.orig : activeWord.ancient || activeWord.orig,
        codexId,
        languageLabel,
      )
    : '';

  const activeVerseIdx = activeVerse ? verses.findIndex((v) => v.key === activeVerse.key) : -1;
  const prevVerseInFolio = activeVerseIdx > 0 ? verses[activeVerseIdx - 1] : null;
  const nextVerseInFolio =
    activeVerseIdx >= 0 && activeVerseIdx < verses.length - 1 ? verses[activeVerseIdx + 1] : null;

  const scrubPreviewFolio = folios[scrubIndex] ?? activeFolioEntry;

  const pageTurnClass =
    pageTurnAnim === 'ltr-next'
      ? 'is-turning-ltr-next'
      : pageTurnAnim === 'ltr-prev'
        ? 'is-turning-ltr-prev'
        : pageTurnAnim === 'rtl-next'
          ? 'is-turning-rtl-next'
          : pageTurnAnim === 'rtl-prev'
            ? 'is-turning-rtl-prev'
            : '';

  const renderFlipDock = () => {
    const counterLabel = activeFolioEntry
      ? `${activeFolioEntry.folio} · ${activeFolioIndex + 1}/${folios.length}`
      : `— / ${folios.length || '—'}`;

    if (isRtl) {
      // Leningrad Codex (RTL): Next on LEFT, Prev on RIGHT
      const nextDisabled = activeFolioIndex >= folios.length - 1;
      const prevDisabled = activeFolioIndex <= 0;
      return (
        <footer className="codex-flip-dock" data-testid="codex-flip-dock">
          <button
            type="button"
            className="codex-flip-btn codex-flip-btn--left"
            data-testid="codex-next-btn"
            disabled={nextDisabled}
            onClick={goNextFolio}
            aria-label={nextFolioEntry ? `Next folio ${nextFolioEntry.folio}` : 'Next folio'}
          >
            <ChevronLeft size={14} />
            <span>{nextFolioEntry ? `Next ${nextFolioEntry.folio}` : 'End'}</span>
          </button>

          <button
            type="button"
            className="codex-folio-counter"
            data-testid="codex-folio-counter"
            onClick={() => {
              setScrubIndex(activeFolioIndex);
              setIsJumpOpen(true);
            }}
            aria-label="Open book and folio jump sheet"
          >
            {counterLabel}
          </button>

          <button
            type="button"
            className="codex-flip-btn codex-flip-btn--right"
            data-testid="codex-prev-btn"
            disabled={prevDisabled}
            onClick={goPrevFolio}
            aria-label={prevFolioEntry ? `Previous folio ${prevFolioEntry.folio}` : 'Previous folio'}
          >
            <span>{prevFolioEntry ? `${prevFolioEntry.folio} Prev` : 'Start'}</span>
            <ChevronRight size={14} />
          </button>
        </footer>
      );
    }

    // Codex Vaticanus (LTR): Prev on LEFT, Next on RIGHT
    const prevDisabled = activeFolioIndex <= 0 && !isLacunaEndplate;
    const nextIsLacunaTrigger =
      activeFolioIndex >= folios.length - 1 &&
      codexId === 'codex-vaticanus' &&
      Boolean(manifest?.endLacuna) &&
      !isLacunaEndplate;
    const nextDisabled =
      activeFolioIndex >= folios.length - 1 && !nextIsLacunaTrigger;

    return (
      <footer className="codex-flip-dock" data-testid="codex-flip-dock">
        <button
          type="button"
          className="codex-flip-btn codex-flip-btn--left"
          data-testid="codex-prev-btn"
          disabled={prevDisabled}
          onClick={goPrevFolio}
          aria-label={
            isLacunaEndplate
              ? 'Return to p.1518'
              : prevFolioEntry
                ? `Previous page ${prevFolioEntry.folio}`
                : 'Previous page'
          }
        >
          <ChevronLeft size={14} />
          <span>
            {isLacunaEndplate
              ? activeFolioEntry?.folio ?? 'p.1518'
              : prevFolioEntry
                ? prevFolioEntry.folio
                : 'Start'}
          </span>
        </button>

        <button
          type="button"
          className="codex-folio-counter"
          data-testid="codex-folio-counter"
          onClick={() => {
            setScrubIndex(activeFolioIndex);
            setIsJumpOpen(true);
          }}
          aria-label="Open book and folio jump sheet"
        >
          {counterLabel}
        </button>

        <button
          type="button"
          className="codex-flip-btn codex-flip-btn--right"
          data-testid="codex-next-btn"
          disabled={nextDisabled}
          onClick={goNextFolio}
          aria-label={
            nextIsLacunaTrigger
              ? 'View Hebrews 9:14 lacuna notice'
              : nextFolioEntry
                ? `Next page ${nextFolioEntry.folio}`
                : 'Next page'
          }
        >
          <span>
            {nextIsLacunaTrigger
              ? 'Lacuna'
              : nextFolioEntry
                ? nextFolioEntry.folio
                : 'End'}
          </span>
          <ChevronRight size={14} />
        </button>
      </footer>
    );
  };

  const getJumpTarget = (
    verseObj?: CodexFolioVerse | null,
  ): { bookId: string; chapter: number; verse: number; ref: string; verseObj: CodexFolioVerse | null } | null => {
    if (verseObj) {
      return {
        bookId: verseObj.bookId,
        chapter: verseObj.chapter,
        verse: verseObj.verse,
        ref: verseObj.ref,
        verseObj,
      };
    }
    const span = activeFolioEntry?.spans[0];
    if (span) {
      return {
        bookId: span.bookId,
        chapter: span.chapter,
        verse: span.startVerse,
        ref: `${span.bookName} ${span.chapter}:${span.startVerse}`,
        verseObj: null,
      };
    }
    return null;
  };

  const buildJumpOrigin = (
    target: { bookId: string; chapter: number; verse: number },
    wordObj?: CodexFolioWord | null,
  ): CodexJumpOrigin => ({
    codexId,
    folio: activeFolioEntry?.folio ?? null,
    wordIndex:
      wordObj &&
      wordObj.bookId === target.bookId &&
      wordObj.chapter === target.chapter &&
      wordObj.verse === target.verse
        ? wordObj.wordIndex
        : undefined,
  });

  const handleFlipToBible = (verseObj?: CodexFolioVerse | null) => {
    if (!onJumpToEnglishVerse) return;
    const target = getJumpTarget(verseObj ?? activeVerse);
    if (!target) return;
    hapticSelection();
    onJumpToEnglishVerse(
      target.bookId,
      target.chapter,
      target.verse,
      buildJumpOrigin(target, activeWord),
    );
  };

  const handleFlipToOtherSources = (verseObj?: CodexFolioVerse | null) => {
    if (!onCompareVerseSources) return;
    const target = getJumpTarget(verseObj ?? activeVerse);
    if (!target) return;
    hapticSelection();
    const matchedWord =
      activeWord &&
      activeWord.bookId === target.bookId &&
      activeWord.chapter === target.chapter &&
      activeWord.verse === target.verse
        ? activeWord
        : target.verseObj?.words[0] ?? null;
    onCompareVerseSources(
      target.bookId,
      target.chapter,
      target.verse,
      matchedWord
        ? {
            strongs: matchedWord.strongs || undefined,
            originalWord: matchedWord.orig || undefined,
            englishWord: matchedWord.gloss || undefined,
          }
        : undefined,
      buildJumpOrigin(target, matchedWord),
    );
  };

  const renderCompanionTray = () => {
    const activeJumpTarget = getJumpTarget(activeVerse);

    if (trayDetent === 'whisper') {
      return (
        <section
          className="codex-tray codex-tray--whisper"
          data-testid="codex-tray"
          data-detent="whisper"
        >
          <div
            className="codex-whisper-bar"
            onPointerDown={handleTrayDragStart}
            onPointerUp={handleTrayDragEnd}
          >
            <div className="codex-drag-handle-bar" />
            <div className="codex-whisper-row">
              <div className="codex-whisper-summary">
                {activeWord ? (
                  <>
                    <span className="codex-whisper-script" dir={isRtl ? 'rtl' : 'ltr'}>
                      {activeWordScript}
                    </span>
                    <span className="codex-whisper-meta">
                      · /{activeWord.pronunciation}/ · &ldquo;{activeWord.gloss}&rdquo;
                    </span>
                  </>
                ) : (
                  <span className="codex-whisper-meta">{activeRefLabel}</span>
                )}
              </div>
              <div className="codex-whisper-actions">
                {activeJumpTarget && onJumpToEnglishVerse && (
                  <button
                    type="button"
                    className="codex-whisper-jump-btn"
                    data-testid="codex-whisper-bible-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleFlipToBible(activeVerse);
                    }}
                    title={`Flip to ${activeJumpTarget.ref} in the Bible`}
                    aria-label={`Open ${activeJumpTarget.ref} in the Bible`}
                  >
                    <BookOpen size={11} />
                    <span>Bible</span>
                  </button>
                )}
                {activeJumpTarget && onCompareVerseSources && (
                  <button
                    type="button"
                    className="codex-tray-toggle-btn codex-whisper-sources-btn"
                    data-testid="codex-whisper-sources-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleFlipToOtherSources(activeVerse);
                    }}
                    title={`Compare ${activeJumpTarget.ref} in other sources`}
                    aria-label={`Compare ${activeJumpTarget.ref} in other sources`}
                  >
                    <Layers size={12} />
                  </button>
                )}
                <button
                  type="button"
                  className="codex-tray-toggle-btn"
                  data-testid="codex-tray-toggle"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={handleTrayToggleClick}
                  aria-label="Expand companion tray"
                >
                  <ChevronUp size={14} />
                </button>
              </div>
            </div>
          </div>
        </section>
      );
    }

    const isExpanded = trayDetent === 'expanded';

    return (
      <section
        className={`codex-tray ${isExpanded ? 'codex-tray--expanded' : 'codex-tray--split'}`}
        data-testid="codex-tray"
        data-detent={trayDetent}
      >
        {/* Top bar (30px) */}
        <div
          className="codex-tray-topbar"
          onPointerDown={handleTrayDragStart}
          onPointerUp={handleTrayDragEnd}
        >
          <div className="codex-tray-topbar-left">
            <button
              type="button"
              className="codex-tray-toggle-btn"
              data-testid="codex-tray-toggle"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handleTrayToggleClick}
              aria-label={isExpanded ? 'Collapse to split view' : 'Collapse to whisper pill'}
            >
              <ChevronDown size={14} />
            </button>
            {!isExpanded && (
              <button
                type="button"
                className="codex-tray-toggle-btn"
                data-testid="codex-tray-expand-btn"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  hapticLight();
                  setTrayDetent('expanded');
                }}
                aria-label="Expand interlinear and lexicon sheet"
                title="Expand interlinear & lexicon"
              >
                <ChevronUp size={14} />
              </button>
            )}
            {activeJumpTarget && onJumpToEnglishVerse ? (
              <button
                type="button"
                className="codex-tray-ref-btn"
                data-testid="codex-flip-bible-btn"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleFlipToBible(activeVerse);
                }}
                title={`Flip to ${activeJumpTarget.ref} in the Bible`}
                aria-label={`Flip to ${activeJumpTarget.ref} in the Bible`}
              >
                <BookOpen size={11} className="codex-tray-ref-icon" aria-hidden="true" />
                <span className="codex-tray-ref">
                  {activeRefLabel} · Col {activeColumn}
                </span>
              </button>
            ) : (
              <span className="codex-tray-ref">
                {activeRefLabel} · Col {activeColumn}
              </span>
            )}
          </div>

          <div className="codex-tray-mode-group" data-testid="codex-tray-mode-toggle">
            {(['paired', 'source', 'esv'] as TrayMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`codex-tray-mode-btn ${trayMode === mode ? 'is-active' : ''}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  setTrayMode(mode);
                  if (trayDetent === 'expanded') setTrayDetent('split');
                }}
              >
                {mode === 'paired' ? 'Paired' : mode === 'source' ? 'Source' : 'ESV'}
              </button>
            ))}
          </div>
        </div>

        {/* Word Spotlight (38px) */}
        <div
          className="codex-word-spotlight"
          data-testid="codex-word-spotlight"
        >
          {activeWord ? (
            <>
              <div className="codex-spotlight-scroll no-scrollbar">
                <span className="codex-spotlight-script" dir={isRtl ? 'rtl' : 'ltr'}>
                  {activeWordScript}
                </span>
                {activeWord.translit && (
                  <span className="codex-spotlight-translit">{activeWord.translit}</span>
                )}
                {activeWord.pronunciation && (
                  <span className="codex-spotlight-phonetic">/{activeWord.pronunciation}/</span>
                )}
                <span className="codex-spotlight-gloss">&ldquo;{activeWord.gloss}&rdquo;</span>
                {activeWord.isNomenSacrum && (
                  <span
                    className="codex-nomina-badge"
                    title={activeWord.nomenSacrumNote || 'Contracted sacred name (Nomen Sacrum)'}
                  >
                    Nomen Sacrum
                  </span>
                )}
              </div>
              {activeWord.strongs && (
                <button
                  type="button"
                  className="codex-strongs-chip"
                  data-testid="codex-strongs-chip"
                  onClick={() => {
                    hapticSelection();
                    setTrayDetent((d) => (d === 'expanded' ? 'split' : 'expanded'));
                  }}
                >
                  {activeWord.strongs}
                  <ChevronRight size={11} />
                </button>
              )}
            </>
          ) : (
            <span className="codex-spotlight-empty">
              Tap any word on the folio to inspect script, pronunciation &amp; meaning
            </span>
          )}
        </div>

        {/* Body: Expanded Interlinear OR Paired/Source/ESV Passage Stream */}
        {isExpanded ? (
          <div className="codex-expanded-body" data-testid="codex-passage-body">
            {activeVerse && (
              <div>
                <h4 className="codex-section-label">
                  Word-by-Word Interlinear · {activeVerse.ref}
                </h4>
                <div
                  className="codex-interlinear-grid"
                  dir={isRtl ? 'rtl' : 'ltr'}
                >
                  {activeVerse.words.map((wd) => {
                    const wdScript = formatManuscriptWordScript(
                      isRtl ? wd.orig : wd.ancient || wd.orig,
                      codexId,
                      languageLabel,
                    );
                    const isActive = wd.id === activeWord?.id;
                    return (
                      <button
                        key={wd.id}
                        type="button"
                        dir={isRtl ? 'rtl' : 'ltr'}
                        className={`codex-interlinear-chip ${isActive ? 'is-active' : ''}`}
                        onClick={() => selectWord(wd, activeVerse, true)}
                      >
                        <span className="codex-chip-script">{wdScript}</span>
                        <span className="codex-chip-translit">
                          {wd.translit} · /{wd.pronunciation}/
                        </span>
                        <span className="codex-chip-gloss">&ldquo;{wd.gloss}&rdquo;</span>
                      </button>
                    );
                  })}
                </div>
                {activeVerse.englishText && (
                  <p className="codex-passage-english-line" style={{ marginTop: 8 }}>
                    {renderInteractiveEnglish(
                      activeVerse.englishText,
                      activeWord,
                      activeVerse.words,
                      (wd) => selectWord(wd, activeVerse, true),
                    )}
                    {activeVerse.englishSource === 'BSB' && (
                      <span className="codex-bsb-pill">BSB</span>
                    )}
                  </p>
                )}
              </div>
            )}

            {activeWord && (
              <div className="codex-lexicon-box">
                <h4 className="codex-section-label">
                  Strong&apos;s Lexicon · {activeWord.strongs || 'Word Detail'}
                </h4>
                {lexiconLoading ? (
                  <p className="codex-lexicon-def">Loading lexicon definition…</p>
                ) : lexiconEntry ? (
                  <>
                    <div className="codex-lexicon-head">
                      <span className="codex-lexicon-lemma" dir={isRtl ? 'rtl' : 'ltr'}>
                        {lexiconEntry.lemma}
                      </span>
                      <span className="codex-lexicon-pos">
                        {lexiconEntry.translit}
                        {lexiconEntry.partOfSpeech ? ` · ${lexiconEntry.partOfSpeech}` : ''}
                      </span>
                    </div>
                    <p className="codex-lexicon-def">
                      {lexiconEntry.fullDef || lexiconEntry.shortDef}
                    </p>
                    {lexiconEntry.derivation && (
                      <p className="codex-lexicon-def" style={{ marginTop: 6, opacity: 0.72 }}>
                        Root: {lexiconEntry.derivation}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="codex-lexicon-def">
                    {activeWord.orig} ({activeWord.translit}) — &ldquo;{activeWord.gloss}&rdquo;
                  </p>
                )}
              </div>
            )}

            {(activeWord?.isNomenSacrum || (wordInsights && wordInsights.scribalNotes.length > 0)) && (
              <div>
                <h4 className="codex-section-label">Word &amp; Scribal Insights</h4>
                {activeWord?.isNomenSacrum && activeWord.nomenSacrumNote && (
                  <div className="codex-insight-card">
                    <div className="codex-insight-badge">NOMEN SACRUM</div>
                    <h5 className="codex-insight-title">Contracted Sacred Name on Vellum</h5>
                    <p className="codex-insight-body">{activeWord.nomenSacrumNote}</p>
                  </div>
                )}
                {wordInsights?.scribalNotes.map((note) => (
                  <div key={note.id} className="codex-insight-card">
                    <div className="codex-insight-badge">{note.badge}</div>
                    <h5 className="codex-insight-title">{note.title}</h5>
                    <p className="codex-insight-body">{note.body}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="codex-expanded-actions">
              {activeVerse && onJumpToEnglishVerse && (
                <button
                  type="button"
                  className="codex-action-btn"
                  data-testid="codex-expanded-bible-btn"
                  onClick={() => handleFlipToBible(activeVerse)}
                >
                  <BookOpen size={13} />
                  <span>Read {activeVerse.ref} in English Bible →</span>
                </button>
              )}
              {activeVerse && onCompareVerseSources && (
                <button
                  type="button"
                  className="codex-action-btn codex-action-btn--sources"
                  data-testid="codex-expanded-sources-btn"
                  onClick={() => handleFlipToOtherSources(activeVerse)}
                >
                  <Layers size={13} />
                  <span>Compare {activeVerse.ref} in Other Sources →</span>
                </button>
              )}
              {activeVerse &&
                onSwitchCodex &&
                (codexId === 'codex-vaticanus' ||
                  (codexId === 'codex-sinaiticus' &&
                    !['1-timothy', '2-timothy', 'titus', 'philemon', 'revelation'].includes(
                      activeVerse.bookId,
                    ))) && (
                  <button
                    type="button"
                    className="codex-action-btn codex-action-btn--quiet"
                    data-testid="codex-expanded-sibling-btn"
                    onClick={() => {
                      hapticSelection();
                      onSwitchCodex(
                        codexId === 'codex-vaticanus' ? 'codex-sinaiticus' : 'codex-vaticanus',
                        {
                          bookId: activeVerse.bookId,
                          chapter: activeVerse.chapter,
                          verse: activeVerse.verse,
                        },
                      );
                    }}
                  >
                    <BookOpen size={13} />
                    <span>
                      Open in {codexId === 'codex-vaticanus' ? 'Codex Sinaiticus' : 'Codex Vaticanus'} →
                    </span>
                  </button>
                )}
              {activeWord && onOpenWordSearch && (
                <button
                  type="button"
                  className="codex-action-btn codex-action-btn--quiet"
                  onClick={() =>
                    onOpenWordSearch({
                      query: activeWord.orig || activeWord.gloss,
                      strongs: activeWord.strongs || undefined,
                    })
                  }
                >
                  <Search size={13} />
                  <span>Search occurrences</span>
                </button>
              )}
              {onOpenCampaign && (
                <button
                  type="button"
                  className="codex-action-btn codex-action-btn--quiet"
                  onClick={() => onOpenCampaign(codexId)}
                >
                  <Sparkles size={13} />
                  <span>Help verify words in this codex →</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            ref={passageBodyRef}
            className="codex-passage-body"
            data-testid="codex-passage-body"
          >
            {folioDataLoading && verses.length === 0 ? (
              <p className="codex-spotlight-empty">Loading manuscript transcription…</p>
            ) : !activeVerse ? (
              <p className="codex-spotlight-empty">
                {activeFolioEntry
                  ? `${activeFolioEntry.label} · ${formatVerseRangeShort(activeFolioEntry)}`
                  : 'Select a folio to begin reading.'}
              </p>
            ) : trayMode === 'paired' ? (
              <>
                <div
                  className="codex-passage-source-line"
                  dir={isRtl ? 'rtl' : 'ltr'}
                >
                  {activeVerse.words.map((wd) => {
                    const wdScript = formatManuscriptWordScript(
                      isRtl ? wd.orig : wd.ancient || wd.orig,
                      codexId,
                      languageLabel,
                    );
                    const isActive = wd.id === activeWord?.id;
                    return (
                      <button
                        key={wd.id}
                        ref={(el) => {
                          passageWordRefs.current[wd.id] = el;
                        }}
                        type="button"
                        className={`codex-passage-word-btn ${isActive ? 'is-active' : ''}`}
                        onClick={() => selectWord(wd, activeVerse, true)}
                      >
                        {wdScript}
                      </button>
                    );
                  })}
                </div>
                <p className="codex-passage-english-line">
                  {renderInteractiveEnglish(
                    activeVerse.englishText,
                    activeWord,
                    activeVerse.words,
                    (wd) => selectWord(wd, activeVerse, true),
                  )}
                  {activeVerse.englishSource === 'BSB' && (
                    <span className="codex-bsb-pill">BSB</span>
                  )}
                </p>
                <div className="codex-verse-nav-row">
                  {activeVerse.continuedFromPrevFolio && prevFolioEntry && (
                    <button
                      type="button"
                      className="codex-mini-link-btn codex-mini-link-btn--gold"
                      onClick={goPrevFolio}
                    >
                      ‹ Cont. from {activeVerse.continuedFromPrevFolio}
                    </button>
                  )}
                  {prevVerseInFolio && (
                    <button
                      type="button"
                      className="codex-mini-link-btn"
                      onClick={() => {
                        const wd = prevVerseInFolio.words[0];
                        if (wd) selectWord(wd, prevVerseInFolio, true);
                      }}
                    >
                      ‹ {prevVerseInFolio.chapter}:{prevVerseInFolio.verse}
                    </button>
                  )}
                  {nextVerseInFolio && (
                    <button
                      type="button"
                      className="codex-mini-link-btn"
                      onClick={() => {
                        const wd = nextVerseInFolio.words[0];
                        if (wd) selectWord(wd, nextVerseInFolio, true);
                      }}
                    >
                      {nextVerseInFolio.chapter}:{nextVerseInFolio.verse} ›
                    </button>
                  )}
                  {activeVerse.continuesOnNextFolio && nextFolioEntry && (
                    <button
                      type="button"
                      className="codex-mini-link-btn codex-mini-link-btn--gold"
                      onClick={goNextFolio}
                    >
                      Continues on {activeVerse.continuesOnNextFolio} ›
                    </button>
                  )}
                  {(onJumpToEnglishVerse || onCompareVerseSources) && (
                    <div className="codex-verse-flip-group" dir="ltr">
                      {onJumpToEnglishVerse && (
                        <button
                          type="button"
                          className="codex-verse-jump-btn codex-verse-jump-btn--bible"
                          data-testid="codex-paired-bible-btn"
                          onClick={() => handleFlipToBible(activeVerse)}
                          title={`Flip to ${activeVerse.ref} in the Bible`}
                        >
                          <BookOpen size={11} />
                          <span>In Bible</span>
                        </button>
                      )}
                      {onCompareVerseSources && (
                        <button
                          type="button"
                          className="codex-verse-jump-btn codex-verse-jump-btn--sources"
                          data-testid="codex-paired-sources-btn"
                          onClick={() => handleFlipToOtherSources(activeVerse)}
                          title={`Compare ${activeVerse.ref} in other manuscripts & sources`}
                        >
                          <Layers size={11} />
                          <span>Other Sources</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : trayMode === 'source' ? (
              <div dir={isRtl ? 'rtl' : 'ltr'}>
                {verses.map((v) => {
                  const isActiveVerse = v.key === activeVerse.key;
                  return (
                    <div
                      key={v.key}
                      ref={(el) => {
                        passageVerseRefs.current[v.key] = el;
                      }}
                      data-verse-key={v.key}
                      className={`codex-continuous-verse ${isActiveVerse ? 'is-active' : ''}`}
                      onClick={() => {
                        if (window.getSelection?.()?.toString()?.trim()) return;
                        const wd = v.words[0];
                        if (wd) selectWord(wd, v, true);
                      }}
                    >
                      {onJumpToEnglishVerse ? (
                        <button
                          type="button"
                          className="codex-continuous-vnum codex-continuous-vnum-btn"
                          dir="ltr"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFlipToBible(v);
                          }}
                          title={`Flip to ${v.ref} in the Bible`}
                          aria-label={`Open ${v.ref} in the Bible`}
                        >
                          {v.chapter}:{v.verse}
                        </button>
                      ) : (
                        <span className="codex-continuous-vnum" dir="ltr">
                          {v.chapter}:{v.verse}
                        </span>
                      )}
                      {v.words.map((wd) => {
                        const wdScript = formatManuscriptWordScript(
                          isRtl ? wd.orig : wd.ancient || wd.orig,
                          codexId,
                          languageLabel,
                        );
                        return (
                          <button
                            key={wd.id}
                            ref={(el) => {
                              passageWordRefs.current[wd.id] = el;
                            }}
                            type="button"
                            className={`codex-passage-word-btn ${wd.id === activeWord?.id ? 'is-active' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              selectWord(wd, v, true);
                            }}
                          >
                            {wdScript}
                          </button>
                        );
                      })}
                      {isActiveVerse && (onJumpToEnglishVerse || onCompareVerseSources) && (
                        <div
                          className="codex-continuous-verse-actions"
                          dir="ltr"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {onJumpToEnglishVerse && (
                            <button
                              type="button"
                              className="codex-verse-jump-btn codex-verse-jump-btn--bible"
                              data-testid="codex-continuous-bible-btn"
                              onClick={() => handleFlipToBible(v)}
                              title={`Flip to ${v.ref} in the Bible`}
                            >
                              <BookOpen size={11} />
                              <span>In Bible</span>
                            </button>
                          )}
                          {onCompareVerseSources && (
                            <button
                              type="button"
                              className="codex-verse-jump-btn codex-verse-jump-btn--sources"
                              data-testid="codex-continuous-sources-btn"
                              onClick={() => handleFlipToOtherSources(v)}
                              title={`Compare ${v.ref} in other manuscripts & sources`}
                            >
                              <Layers size={11} />
                              <span>Other Sources</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div>
                {verses.map((v) => {
                  const isActiveVerse = v.key === activeVerse.key;
                  return (
                    <div
                      key={v.key}
                      ref={(el) => {
                        passageVerseRefs.current[v.key] = el;
                      }}
                      data-verse-key={v.key}
                      className={`codex-continuous-verse ${isActiveVerse ? 'is-active' : ''}`}
                      onClick={() => {
                        if (window.getSelection?.()?.toString()?.trim()) return;
                        const wd = v.words[0];
                        if (wd) selectWord(wd, v, true);
                      }}
                    >
                      <p className="codex-passage-english-line">
                        {onJumpToEnglishVerse ? (
                          <button
                            type="button"
                            className="codex-continuous-vnum codex-continuous-vnum-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleFlipToBible(v);
                            }}
                            title={`Flip to ${v.ref} in the Bible`}
                            aria-label={`Open ${v.ref} in the Bible`}
                          >
                            {v.chapter}:{v.verse}
                          </button>
                        ) : (
                          <span className="codex-continuous-vnum">
                            {v.chapter}:{v.verse}
                          </span>
                        )}
                        {renderInteractiveEnglish(
                          v.englishText,
                          isActiveVerse ? activeWord : null,
                          v.words,
                          (wd) => selectWord(wd, v, true),
                        )}
                        {v.englishSource === 'BSB' && (
                          <span className="codex-bsb-pill">BSB</span>
                        )}
                      </p>
                      {isActiveVerse && (onJumpToEnglishVerse || onCompareVerseSources) && (
                        <div
                          className="codex-continuous-verse-actions"
                          dir="ltr"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {onJumpToEnglishVerse && (
                            <button
                              type="button"
                              className="codex-verse-jump-btn codex-verse-jump-btn--bible"
                              data-testid="codex-continuous-bible-btn"
                              onClick={() => handleFlipToBible(v)}
                              title={`Flip to ${v.ref} in the Bible`}
                            >
                              <BookOpen size={11} />
                              <span>In Bible</span>
                            </button>
                          )}
                          {onCompareVerseSources && (
                            <button
                              type="button"
                              className="codex-verse-jump-btn codex-verse-jump-btn--sources"
                              data-testid="codex-continuous-sources-btn"
                              onClick={() => handleFlipToOtherSources(v)}
                              title={`Compare ${v.ref} in other manuscripts & sources`}
                            >
                              <Layers size={11} />
                              <span>Other Sources</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    );
  };

  const renderJumpSheet = () => {
    if (!isJumpOpen || !manifest) return null;
    const sheet = (
      <div
        className="codex-sheet-backdrop"
        data-testid="codex-jump-sheet"
        onClick={(e) => {
          if (e.target === e.currentTarget) setIsJumpOpen(false);
        }}
      >
        <div className="codex-modal-sheet" role="dialog" aria-label="Jump to book or folio">
          <div className="codex-sheet-header">
            <div>
              <h3 className="codex-sheet-title">{manifest.title}</h3>
              <p className="codex-sheet-subtitle">
                Physical codex order · {manifest.totalFolios} folios ({isRtl ? 'RTL' : 'LTR'})
              </p>
            </div>
            <button
              type="button"
              className="codex-sheet-close"
              onClick={() => setIsJumpOpen(false)}
              aria-label="Close jump sheet"
            >
              <X size={16} />
            </button>
          </div>

          <div className="codex-sheet-body">
            {/* Folio Scrubber Slider */}
            <div className="codex-scrubber-card">
              <div className="codex-scrubber-preview">
                <span className="codex-scrubber-folio">
                  {scrubPreviewFolio?.folio ?? ''} ({scrubIndex + 1}/{folios.length})
                </span>
                <span className="codex-scrubber-ref">
                  {formatVerseRangeShort(scrubPreviewFolio)}
                </span>
              </div>
              <input
                type="range"
                className="codex-scrubber-range"
                min={0}
                max={Math.max(0, folios.length - 1)}
                value={scrubIndex}
                aria-label="Folio scrubber"
                onChange={(e) => setScrubIndex(Number(e.target.value))}
                onPointerUp={() => {
                  if (scrubIndex !== activeFolioIndex) {
                    triggerFolioChange(scrubIndex, null);
                  }
                }}
                onKeyUp={() => {
                  if (scrubIndex !== activeFolioIndex) {
                    triggerFolioChange(scrubIndex, null);
                  }
                }}
              />
            </div>

            {/* Physical-Order Sections */}
            {manifest.sections.map((section) => (
              <div key={section.id}>
                <h4 className="codex-jump-section-title">{section.label}</h4>
                <div className="codex-jump-books-grid">
                  {section.books.map((bk) => {
                    const isCurrentBook = bk.bookId === activeBookId;
                    if (bk.isLacuna) {
                      return (
                        <div
                          key={bk.bookId}
                          className="codex-jump-book-btn is-lacuna"
                          title={bk.lacunaNote || 'Lost in antiquity'}
                        >
                          <span className="codex-jump-book-name">{bk.bookName}</span>
                          <span className="codex-jump-lacuna-badge">
                            Lacuna (lost in antiquity)
                          </span>
                        </div>
                      );
                    }
                    return (
                      <button
                        key={bk.bookId}
                        type="button"
                        className={`codex-jump-book-btn ${isCurrentBook ? 'is-active' : ''}`}
                        onClick={() => {
                          const targetIdx = folios.findIndex((f) => f.folio === bk.firstFolio);
                          if (targetIdx >= 0) {
                            triggerFolioChange(targetIdx, null);
                          }
                          setIsJumpOpen(false);
                        }}
                      >
                        <span className="codex-jump-book-name">{bk.bookName}</span>
                        <span className="codex-jump-book-range">
                          {bk.firstFolio}
                          {bk.lastFolio && bk.lastFolio !== bk.firstFolio
                            ? `–${bk.lastFolio}`
                            : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
    return createPortal(sheet, getModalPortalRoot());
  };

  const renderInfoSheet = () => {
    if (!isInfoOpen) return null;
    const sheet = (
      <div
        className="codex-sheet-backdrop"
        data-testid="codex-info-sheet"
        onClick={(e) => {
          if (e.target === e.currentTarget) setIsInfoOpen(false);
        }}
      >
        <div className="codex-modal-sheet" role="dialog" aria-label="Codex guide and info">
          <div className="codex-sheet-header">
            <div>
              <h3 className="codex-sheet-title">
                {sourceInfo?.title ?? manifest?.title ?? 'Ancient Codex'}
              </h3>
              <p className="codex-sheet-subtitle">
                {sourceInfo?.dateDisplay} · {sourceInfo?.location}
              </p>
            </div>
            <button
              type="button"
              className="codex-sheet-close"
              onClick={() => setIsInfoOpen(false)}
              aria-label="Close codex info"
            >
              <X size={16} />
            </button>
          </div>

          <div className="codex-sheet-body">
            {sourceInfo?.summary && (
              <p className="codex-lexicon-def">{sourceInfo.summary}</p>
            )}

            <div>
              <h4 className="codex-section-label">How to Read This Folio</h4>
              <ul className="codex-info-guide-list">
                <li>
                  <strong>Pan &amp; Zoom:</strong> Drag with 1 finger to read down a column. Pinch
                  with 2 fingers to zoom (1×–5×) or double-tap to switch between Full Folio and
                  Column-Fit.
                </li>
                <li>
                  <strong>Tap Any Word:</strong> Tap any word box on the parchment to view its
                  script, pronunciation, gloss, and Strong&apos;s definition.
                </li>
                <li>
                  <strong>Flip Pages ({isRtl ? 'Right-to-Left' : 'Left-to-Right'}):</strong> Zoom out
                  to 1× and swipe {isRtl ? 'right' : 'left'}, or use the bottom flip dock anytime.
                </li>
              </ul>
            </div>

            {sourceInfo?.uniqueInsights && sourceInfo.uniqueInsights.length > 0 && (
              <div>
                <h4 className="codex-section-label">Manuscript Highlights</h4>
                <ul className="codex-info-guide-list">
                  {sourceInfo.uniqueInsights.slice(0, 3).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    );
    return createPortal(sheet, getModalPortalRoot());
  };

  const readerNode = (
    <div
      className="codex-reader-overlay"
      data-testid="codex-reader-view"
      data-codex-id={codexId}
    >
      {/* 1. Pinned Slim Header (48px) */}
      <header className="codex-header" data-testid="codex-header">
        <button
          type="button"
          className="codex-back-btn"
          data-testid="codex-back-btn"
          onClick={onClose}
          aria-label={`Return to ${originLabel || 'previous view'}`}
        >
          <ArrowLeft size={14} style={{ flexShrink: 0 }} />
          <span>
            {originLabel ||
              (isRtl ? 'Leningrad' : codexId === 'codex-sinaiticus' ? 'Sinaiticus' : 'Vaticanus')}
          </span>
        </button>

        <button
          type="button"
          className="codex-jump-btn"
          data-testid="codex-jump-btn"
          onClick={() => {
            setScrubIndex(activeFolioIndex);
            setIsJumpOpen(true);
          }}
        >
          <span className="codex-jump-btn-label">{jumpButtonLabel}</span>
          <ChevronDown size={13} style={{ flexShrink: 0 }} />
        </button>

        <button
          type="button"
          className="codex-info-btn"
          data-testid="codex-info-btn"
          onClick={() => setIsInfoOpen(true)}
          aria-label="Codex guide and history"
        >
          <Info size={15} />
        </button>
      </header>

      {/* 2. Interactive Manuscript Folio Canvas */}
      <main
        ref={canvasRef}
        className="codex-canvas"
        data-testid="codex-canvas"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onWheel={handleCanvasWheel}
      >
        {/* Quiet Floating Corner HUD */}
        {activeFolioEntry && !isLacunaEndplate && (
          <>
            <div className="codex-hud-top-left" data-testid="codex-col-indicator">
              Col {activeColumn} / {activeFolioEntry.columns}
            </div>

            <div className="codex-hud-top-right">
              <div className="codex-hud-segmented" data-testid="codex-zoom-toggle">
                <button
                  type="button"
                  className={`codex-hud-seg-opt ${!isZoomedCol ? 'is-active' : ''}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => animateCameraTo(getFullFitCamera(), true)}
                >
                  1×
                </button>
                <button
                  type="button"
                  className={`codex-hud-seg-opt ${isZoomedCol ? 'is-active' : ''}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => animateCameraTo(getColFitCamera(activeColumn), true)}
                >
                  Col
                </button>
              </div>

              <button
                type="button"
                className={`codex-hud-pill-btn ${showWordBoxes ? 'is-active' : ''}`}
                data-testid="codex-words-toggle"
                aria-pressed={showWordBoxes}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setShowWordBoxes((v) => !v)}
              >
                Boxes
              </button>
            </div>

            <button
              type="button"
              className={`codex-next-col-btn ${isRtl ? 'is-rtl' : 'is-ltr'}`}
              data-testid="codex-next-col-btn"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handleNextColOrPage}
            >
              {activeColumn < activeFolioEntry.columns
                ? isRtl
                  ? '‹ Next Col'
                  : 'Next Col ›'
                : isRtl
                  ? '‹ Next Page'
                  : 'Next Page ›'}
            </button>
          </>
        )}

        {/* Folio Image + Selected-Word / Optional All-Verse Interactive Word Boxes */}
        {activeFolioEntry && !isLacunaEndplate && (
          <div className={`codex-page-turn-stage ${pageTurnClass}`}>
            <div
              className={`codex-folio-layer ${cameraAnimated ? 'is-animated' : ''}`}
              style={{
                width: `${baseGeom.baseW}px`,
                height: `${baseGeom.baseH}px`,
                transform: `translate3d(${camera.panX}px, ${camera.panY}px, 0) scale(${camera.zoom})`,
              }}
            >
              <img
                src={assetUrl(activeFolioEntry.imagePath)}
                alt={`${manifest?.title ?? 'Codex'} ${activeFolioEntry.label}`}
                className="codex-folio-img"
                draggable={false}
              />

              <div className="codex-folio-overlay">
                {/* Active verse subtle warm tint (only when Boxes toggle is ON) */}
                {showWordBoxes && activeVerse && (
                  <div
                    className="codex-verse-tint"
                    style={{
                      left: `${activeVerse.verseBoxPct.x}%`,
                      top: `${activeVerse.verseBoxPct.y}%`,
                      width: `${activeVerse.verseBoxPct.w}%`,
                      height: `${activeVerse.verseBoxPct.h}%`,
                    }}
                  />
                )}

                {/* 1.2s Origin verse halo on entry */}
                {originHaloKey &&
                  verses
                    .filter((v) => v.key === originHaloKey)
                    .map((v) => (
                      <div
                        key={`halo-${v.key}`}
                        className="codex-origin-halo"
                        style={{
                          left: `${v.verseBoxPct.x}%`,
                          top: `${v.verseBoxPct.y}%`,
                          width: `${v.verseBoxPct.w}%`,
                          height: `${v.verseBoxPct.h}%`,
                        }}
                      />
                    ))}

                {/* Selected word gold halo box (always visible) + all-verse boxes (only when Boxes toggle is ON) */}
                {(showWordBoxes ? words : activeWord ? [activeWord] : []).map((wd) => {
                  const isActiveWord = wd.id === activeWord?.id;
                  const isInActiveVerse =
                    showWordBoxes &&
                    Boolean(activeVerse) &&
                    wd.bookId === activeVerse!.bookId &&
                    wd.chapter === activeVerse!.chapter &&
                    wd.verse === activeVerse!.verse;
                  const segments =
                    wd.allSegmentsPct && wd.allSegmentsPct.length > 0
                      ? wd.allSegmentsPct
                      : [wd.pct];

                  return segments.map((seg, sIdx) => (
                    <div
                      key={`${wd.id}-seg-${sIdx}`}
                      className={`codex-word-box ${isInActiveVerse ? 'is-in-verse' : ''} ${
                        isActiveWord ? 'is-active is-selected' : ''
                      }`}
                      style={{
                        left: `${seg.x}%`,
                        top: `${seg.y}%`,
                        width: `${seg.w}%`,
                        height: `${seg.h}%`,
                      }}
                    />
                  ));
                })}
              </div>
            </div>
          </div>
        )}

        {folioDataLoading && !isLacunaEndplate && (
          <div className="codex-canvas-loading">Syncing folio transcription…</div>
        )}

        {/* Dignified Lacuna Endplate (Vaticanus past p.1518 Heb 9:14) */}
        {isLacunaEndplate && (
          <div className="codex-lacuna-endplate" data-testid="codex-lacuna-endplate">
            <div className="codex-lacuna-card">
              <div className="codex-lacuna-eyebrow">ANCIENT LACUNA · HEBREWS 9:14</div>
              <h3 className="codex-lacuna-title">End of Surviving Codex Vaticanus</h3>
              <p className="codex-lacuna-note">
                {manifest?.endLacuna?.note ||
                  'Codex Vaticanus breaks off mid-sentence at Hebrews 9:14 — lost in antiquity.'}
              </p>
              <div className="codex-lacuna-actions">
                {onSwitchCodex && (
                  <button
                    type="button"
                    className="codex-lacuna-primary-btn"
                    data-testid="codex-lacuna-sinaiticus-btn"
                    onClick={() => {
                      hapticSelection();
                      onSwitchCodex('codex-sinaiticus', {
                        bookId: 'hebrews',
                        chapter: 9,
                        verse: 15,
                      });
                    }}
                  >
                    Continue Heb 9:15 in Codex Sinaiticus →
                  </button>
                )}
                <button
                  type="button"
                  className={onSwitchCodex ? 'codex-lacuna-secondary-btn' : 'codex-lacuna-primary-btn'}
                  onClick={() => setIsLacunaEndplate(false)}
                >
                  ← Return to p.1518 (Heb 9:14)
                </button>
                {onJumpToEnglishVerse && (
                  <button
                    type="button"
                    className="codex-lacuna-secondary-btn"
                    onClick={() => onJumpToEnglishVerse('hebrews', 9, 15)}
                  >
                    Read Heb 9:15 in English Bible →
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* 3. 3-Detent Companion Tray */}
      {renderCompanionTray()}

      {/* 4. Pinned 44px RTL/LTR Flip Dock */}
      {renderFlipDock()}

      {/* Portaled Modals */}
      {renderJumpSheet()}
      {renderInfoSheet()}
    </div>
  );

  return createPortal(readerNode, getModalPortalRoot());
};

export default CodexReaderView;
