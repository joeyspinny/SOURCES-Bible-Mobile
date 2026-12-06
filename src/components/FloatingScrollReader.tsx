import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, PointerEvent, WheelEvent } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  KeyRound,
  Search,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import type { BookAnalysis, Manuscript, VerseProvenance } from '../types/bible';
import { buildVerseTendrils } from '../types/mobile';
import type { WordSearchQuery } from '../types/mobile';
import { getExactFolioHighlightsForVerse } from '../data/scrollHighlights';
import { useBookText, useOriginalBookText } from '../hooks/useBibleText';
import type { OriginalVerseData, OriginalWord } from '../hooks/useBibleText';
import { ESV_COPYRIGHT_URL } from '../utils/esvApi';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { getActiveScreenRotation, toRotatedDelta } from '../utils/screenRotation';
import { assetUrl } from '../utils/assetUrl';
import { VerseTendrilsOverlay } from './VerseTendrilsOverlay';
import '../styles/scrollReader.css';

export interface FloatingScrollReaderProps {
  book: BookAnalysis;
  chapter: number;
  activeVerse: number;
  openedAtCenter?: boolean;
  translationId: string;
  manuscripts: Manuscript[];
  manuscriptsById: Map<string, Manuscript>;
  verseProvenances: VerseProvenance[];
  onChangeChapter: (chapter: number) => void;
  onChangeTranslation: (translationId: string) => void;
  onSelectVerse: (verse: number) => void;
  onSwipeUpProvenance: (verse: number) => void;
  onClickWord: (query: WordSearchQuery) => void;
  onInspectWordOnScroll?: (query: WordSearchQuery, verse: number) => void;
  onBackToExploded: () => void;
  onOpenEsvKeyModal?: () => void;
}

interface ChapterVerse {
  verse: number;
  text: string;
}

interface TextToken {
  raw: string;
  isWhitespace: boolean;
  leading: string;
  core: string;
  trailing: string;
  wordIndex: number;
}

const KOLLEMA_SECTION_INTERVAL = 6;

const GLOSS_STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'of',
  'to',
  'in',
  'and',
  'or',
  'for',
  'that',
  'is',
  'was',
  'it',
  'he',
  'she',
  'they',
  'with',
  'by',
  'on',
  'at',
  'from',
  'as',
  'be',
  'are',
  'obj',
  'marker',
]);

function getChapterVerses(
  chapterMap: Record<string, string> | null | undefined,
): ChapterVerse[] {
  if (!chapterMap) return [];
  return Object.entries(chapterMap)
    .map(([vKey, text]) => ({ verse: Number(vKey), text: String(text || '').trim() }))
    .filter((item) => Number.isFinite(item.verse) && item.verse > 0 && item.text.length > 0)
    .sort((a, b) => a.verse - b.verse);
}

function tokenizeVerseText(text: string): { tokens: TextToken[]; wordCount: number } {
  const parts = text.split(/(\s+)/);
  let wordCount = 0;
  const tokens: TextToken[] = parts.map((part) => {
    if (!part || /^\s+$/.test(part)) {
      return {
        raw: part,
        isWhitespace: true,
        leading: '',
        core: '',
        trailing: '',
        wordIndex: -1,
      };
    }

    const match = part.match(
      /^([^A-Za-z0-9\u00C0-\u024F]*)([A-Za-z0-9\u00C0-\u024F]+(?:['’-][A-Za-z0-9\u00C0-\u024F]+)*)([^A-Za-z0-9\u00C0-\u024F]*)$/,
    );
    if (!match || !match[2]) {
      return {
        raw: part,
        isWhitespace: true,
        leading: '',
        core: '',
        trailing: '',
        wordIndex: -1,
      };
    }

    const idx = wordCount;
    wordCount += 1;
    return {
      raw: part,
      isWhitespace: false,
      leading: match[1] ?? '',
      core: match[2],
      trailing: match[3] ?? '',
      wordIndex: idx,
    };
  });

  return { tokens, wordCount };
}

function cleanGlossTokens(gloss: string): string[] {
  return gloss
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .filter(Boolean);
}

const ENGLISH_WORD_ALIASES: Record<string, string[]> = {
  lord: ['yahweh', 'yhwh', 'adonai', 'kyrios'],
  god: ['elohim', 'el', 'theos'],
  galilee: ['galileans', 'galilean'],
  heaven: ['sky', 'ouranos'],
  sky: ['heaven', 'ouranos'],
};

function resolveOriginalWordForToken(
  coreWord: string,
  wordIndex: number,
  totalWords: number,
  origVerse: OriginalVerseData | null,
  sourceVerseRef: string,
): WordSearchQuery {
  const cleanEnglish = coreWord.replace(/^['’]+|['’]+$/g, '');
  const needle = cleanEnglish.toLowerCase();

  if (!origVerse || !origVerse.words || origVerse.words.length === 0 || !needle) {
    return { englishWord: cleanEnglish, sourceVerseRef };
  }

  const tokenRatio = totalWords <= 1 ? 0.5 : wordIndex / (totalWords - 1);
  const totalOrig = origVerse.words.length;
  const aliases = ENGLISH_WORD_ALIASES[needle] ?? [];

  let bestWord: OriginalWord | null = null;
  let bestScore = 0;

  origVerse.words.forEach((ow, idx) => {
    const glossTokens = cleanGlossTokens(ow.gloss || '');
    if (glossTokens.length === 0) return;

    const glossJoined = glossTokens.join(' ');
    const contentTokens = glossTokens.filter((t) => !GLOSS_STOPWORDS.has(t));
    const needleIsStopword = GLOSS_STOPWORDS.has(needle);

    let score = 0;

    if (glossJoined === needle) {
      score = 110;
    } else if (!needleIsStopword && contentTokens.includes(needle)) {
      score = 92;
    } else if (aliases.some((a) => contentTokens.includes(a) || glossTokens.includes(a))) {
      score = 88;
    } else if (glossTokens.includes(needle)) {
      score = needleIsStopword ? 55 : 80;
    } else if (needle.length >= 4) {
      const stem = needle.slice(0, -1);
      const hasPrefix = contentTokens.some(
        (gt) => gt.length >= 3 && (gt.startsWith(stem) || needle.startsWith(gt)),
      );
      if (hasPrefix) {
        score = 46;
      }
    }

    if (score === 0) return;

    if (ow.strongs) score += 6;
    const origRatio = totalOrig <= 1 ? 0.5 : idx / (totalOrig - 1);
    score -= Math.abs(origRatio - tokenRatio) * 14;

    if (score > bestScore) {
      bestScore = score;
      bestWord = ow;
    }
  });

  if (bestWord && bestScore >= 38) {
    const matched = bestWord as OriginalWord;
    return {
      englishWord: cleanEnglish,
      originalWord: matched.orig,
      transliteration: matched.translit,
      gloss: matched.gloss,
      strongs: matched.strongs,
      sourceVerseRef,
    };
  }

  return {
    englishWord: cleanEnglish,
    sourceVerseRef,
  };
}

function buildKeyGlossSet(origVerse: OriginalVerseData | null): Set<string> {
  const set = new Set<string>();
  if (!origVerse?.words) return set;
  for (const w of origVerse.words) {
    if (!w.strongs) continue;
    for (const tok of cleanGlossTokens(w.gloss || '')) {
      if (tok.length >= 3 && !GLOSS_STOPWORDS.has(tok)) {
        set.add(tok);
      }
    }
  }
  return set;
}

interface ScrollRollerProps {
  side: 'left' | 'right';
}

function ScrollRoller({ side }: ScrollRollerProps) {
  const isLeft = side === 'left';

  return (
    <div
      className={`scroll-roller scroll-roller--${side}`}
      data-testid={`scroll-roller-${side}`}
      aria-hidden="true"
    >
      {/* Top Protruding Blender-Cycles Olivewood & Fluted Brass Finial (Umbilicus) */}
      <div className="scroll-finial scroll-finial--top">
        <div className="scroll-finial-sprite scroll-finial-sprite--top">
          <img
            className="scroll-finial-img"
            src={assetUrl('/images/scroll-ui/finial_top.png')}
            alt=""
            draggable={false}
          />
          <div className="scroll-finial-sheen scroll-finial-sheen--top" />
        </div>
        <div
          className={`scroll-spiral-cap scroll-spiral-cap--top ${
            isLeft ? 'scroll-spiral-cap--left' : 'scroll-spiral-cap--right'
          }`}
          data-testid="scroll-spiral-cap"
        >
          <div className="scroll-spiral-perspective">
            <div className="scroll-spiral-rot scroll-spiral-rot--top">
              <div className="scroll-finial-unfurl-spin">
                <img
                  className="scroll-spiral-img"
                  src={assetUrl('/images/scroll-ui/spiral_cap.png')}
                  alt=""
                  draggable={false}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Central Blender-Cycles 3D Rolled Parchment Cylinder (Dynamic Mass Transfer) */}
      <div className="scroll-roller-core">
        <div className="scroll-roller-shaft" />
        <div
          className={`scroll-roll-body ${
            isLeft ? 'scroll-roll-body--left' : 'scroll-roll-body--right'
          }`}
        >
          <img
            className="scroll-roll-img"
            src={assetUrl(
              isLeft
                ? '/images/scroll-ui/roller_left.png'
                : '/images/scroll-ui/roller_right.png'
            )}
            alt=""
            draggable={false}
          />
          <div
            className={`scroll-roll-edge-shadow ${
              isLeft ? 'scroll-roll-edge-shadow--left' : 'scroll-roll-edge-shadow--right'
            }`}
          />
        </div>
      </div>

      {/* Bottom Protruding Blender-Cycles Olivewood & Fluted Brass Finial (Umbilicus) */}
      <div className="scroll-finial scroll-finial--bottom">
        <div
          className={`scroll-spiral-cap scroll-spiral-cap--bottom ${
            isLeft ? 'scroll-spiral-cap--left' : 'scroll-spiral-cap--right'
          }`}
          data-testid="scroll-spiral-cap"
        >
          <div className="scroll-spiral-perspective">
            <div className="scroll-spiral-rot scroll-spiral-rot--bottom">
              <div className="scroll-finial-unfurl-spin scroll-finial-unfurl-spin--reverse">
                <img
                  className="scroll-spiral-img scroll-spiral-img--bottom"
                  src={assetUrl('/images/scroll-ui/spiral_cap.png')}
                  alt=""
                  draggable={false}
                />
              </div>
            </div>
          </div>
        </div>
        <div className="scroll-finial-sprite scroll-finial-sprite--bottom">
          <img
            className="scroll-finial-img"
            src={assetUrl('/images/scroll-ui/finial_bottom.png')}
            alt=""
            draggable={false}
          />
          <div className="scroll-finial-sheen scroll-finial-sheen--bottom" />
        </div>
      </div>
    </div>
  );
}

interface ScrollSheetOverlayProps {
  chapterNumber: number;
  hasPrevChapter: boolean;
  hasNextChapter: boolean;
}

function ScrollSheetOverlay({
  chapterNumber,
  hasPrevChapter,
  hasNextChapter,
}: ScrollSheetOverlayProps) {
  const variant = (chapterNumber - 1) % 4;

  return (
    <div
      className={`scroll-page-fx scroll-page-fx--v${variant}`}
      aria-hidden="true"
    >
      {/* Dry-point scribal horizontal ruling & vertical margin pricking across entire vertical sheet */}
      <div className="scroll-sheet-ruling" />

      {/* Organic vellum imperfections (creases, foxing, margin water stains) tiled along column */}
      <div className="scroll-sheet-foxing-repeat" />
      <svg
        className="scroll-sheet-imperfections-svg"
        viewBox="0 0 360 460"
        preserveAspectRatio="none"
      >
        {variant === 0 && (
          <>
            <path
              d="M -10 74 Q 95 62, 185 88 T 370 66"
              fill="none"
              stroke="rgba(116, 78, 38, 0.09)"
              strokeWidth="0.9"
            />
            <path
              d="M 250 -6 Q 272 110, 310 210"
              fill="none"
              stroke="rgba(128, 88, 44, 0.075)"
              strokeWidth="0.8"
            />
            <ellipse cx="322" cy="42" rx="34" ry="22" fill="rgba(146, 98, 46, 0.06)" />
            <ellipse
              cx="324"
              cy="44"
              rx="28"
              ry="17"
              fill="none"
              stroke="rgba(118, 76, 34, 0.08)"
              strokeWidth="0.7"
            />
            <circle cx="42" cy="412" r="2.2" fill="rgba(112, 70, 28, 0.14)" />
            <circle cx="51" cy="424" r="1.4" fill="rgba(112, 70, 28, 0.11)" />
            <circle cx="316" cy="396" r="1.9" fill="rgba(112, 70, 28, 0.12)" />
          </>
        )}
        {variant === 1 && (
          <>
            <path
              d="M 14 420 Q 110 340, 224 378 T 365 316"
              fill="none"
              stroke="rgba(116, 78, 38, 0.085)"
              strokeWidth="0.9"
            />
            <ellipse cx="44" cy="54" rx="28" ry="19" fill="rgba(142, 94, 42, 0.055)" />
            <ellipse cx="298" cy="424" rx="40" ry="24" fill="rgba(138, 92, 42, 0.06)" />
            <ellipse
              cx="300"
              cy="424"
              rx="33"
              ry="18"
              fill="none"
              stroke="rgba(114, 72, 32, 0.07)"
              strokeWidth="0.7"
            />
            <circle cx="328" cy="78" r="1.8" fill="rgba(108, 68, 28, 0.14)" />
            <circle cx="319" cy="91" r="1.2" fill="rgba(108, 68, 28, 0.11)" />
            <circle cx="36" cy="382" r="2.0" fill="rgba(108, 68, 28, 0.12)" />
          </>
        )}
        {variant === 2 && (
          <>
            <path
              d="M 48 -4 Q 94 128, 38 256"
              fill="none"
              stroke="rgba(118, 78, 38, 0.08)"
              strokeWidth="0.85"
            />
            <path
              d="M -6 312 Q 140 296, 368 338"
              fill="none"
              stroke="rgba(124, 84, 42, 0.075)"
              strokeWidth="0.8"
            />
            <ellipse cx="312" cy="28" rx="32" ry="18" fill="rgba(142, 94, 44, 0.06)" />
            <circle cx="286" cy="44" r="1.6" fill="rgba(112, 70, 28, 0.14)" />
            <circle cx="44" cy="428" r="2.1" fill="rgba(112, 70, 28, 0.13)" />
            <circle cx="60" cy="434" r="1.2" fill="rgba(112, 70, 28, 0.1)" />
          </>
        )}
        {variant === 3 && (
          <>
            <path
              d="M 368 112 Q 248 136, 178 96 T -8 132"
              fill="none"
              stroke="rgba(116, 78, 38, 0.08)"
              strokeWidth="0.85"
            />
            <ellipse cx="48" cy="418" rx="38" ry="22" fill="rgba(144, 96, 44, 0.06)" />
            <ellipse
              cx="48"
              cy="418"
              rx="30"
              ry="16"
              fill="none"
              stroke="rgba(114, 72, 32, 0.075)"
              strokeWidth="0.7"
            />
            <circle cx="322" cy="402" r="2.2" fill="rgba(112, 70, 28, 0.13)" />
            <circle cx="310" cy="414" r="1.3" fill="rgba(112, 70, 28, 0.11)" />
            <circle cx="28" cy="38" r="1.7" fill="rgba(112, 70, 28, 0.13)" />
          </>
        )}
      </svg>

      {/* Hand-stitched vertical Kollemata seam between adjacent chapters */}
      {hasPrevChapter && (
        <div className="scroll-kollema-seam" data-testid="scroll-kollema-seam">
          <div className="scroll-kollema-overlap" />
          <div className="scroll-kollema-stitches" />
        </div>
      )}

      {/* Subtle right sheet edge lip before next stitched chapter */}
      {hasNextChapter && <div className="scroll-kollema-right-lip" />}
    </div>
  );
}

export function FloatingScrollReader({
  book,
  chapter,
  activeVerse,
  openedAtCenter = false,
  translationId,
  manuscripts,
  manuscriptsById,
  verseProvenances,
  onChangeChapter,
  onChangeTranslation,
  onSelectVerse,
  onSwipeUpProvenance,
  onClickWord,
  onInspectWordOnScroll,
  onBackToExploded,
  onOpenEsvKeyModal,
}: FloatingScrollReaderProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollWindowRef = useRef<HTMLDivElement>(null);
  const trackViewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const activeColumnRef = useRef<HTMLElement | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const activeChapterBtnRef = useRef<HTMLButtonElement>(null);
  const verseElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const parchmentFilterId = useId().replace(/:/g, '');

  const [isUnfurling, setIsUnfurling] = useState(true);
  const [showCenterNote, setShowCenterNote] = useState(openedAtCenter);
  const [activeVerseEl, setActiveVerseEl] = useState<HTMLElement | null>(null);
  const [pulsingVerse, setPulsingVerse] = useState<number | null>(null);
  const [dockDragY, setDockDragY] = useState(0);
  const [selectedScrollWord, setSelectedScrollWord] = useState<{
    query: WordSearchQuery;
    verse: number;
    wordIndex: number;
  } | null>(null);

  const dockGestureRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    moved: boolean;
    triggered: boolean;
  }>({ active: false, startX: 0, startY: 0, moved: false, triggered: false });

  const swipeRef = useRef<{
    active: boolean;
    pointerId: number | null;
    axis: 'undecided' | 'horizontal' | 'vertical';
    startX: number;
    startY: number;
    startScrollTop: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    dragPx: number;
  }>({
    active: false,
    pointerId: null,
    axis: 'undecided',
    startX: 0,
    startY: 0,
    startScrollTop: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    dragPx: 0,
  });

  const slideAnimRef = useRef<{
    active: boolean;
    rafId: number;
    timeoutId: number;
    targetDelta: -1 | 0 | 1;
  }>({
    active: false,
    rafId: 0,
    timeoutId: 0,
    targetDelta: 0,
  });

  const rollerPhysicsRef = useRef<{
    visualChapterPos: number;
    targetChapterPos: number;
    lastVisualPos: number;
    lastTime: number;
    velocity: number;
    rafId: number;
    lastBookId: string;
  }>({
    visualChapterPos: Math.max(0, chapter - 1),
    targetChapterPos: Math.max(0, chapter - 1),
    lastVisualPos: Math.max(0, chapter - 1),
    lastTime: 0,
    velocity: 0,
    rafId: 0,
    lastBookId: book.id,
  });

  const committedFromSlideRef = useRef<boolean>(false);
  const suppressClickUntilRef = useRef<number>(0);
  const wheelCooldownUntilRef = useRef<number>(0);
  const wheelAccumRef = useRef<{ dx: number; lastTime: number }>({ dx: 0, lastTime: 0 });
  const internalVerseSelectRef = useRef<number | null>(null);
  const pendingAutoScrollRef = useRef<{
    bookId: string;
    chapter: number;
    verse: number;
    pulse: boolean;
  } | null>(null);

  const lastDockTriggerRef = useRef<number>(0);
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null);
  const hoverSuppressUntilRef = useRef<number>(0);

  const prevLocationRef = useRef<{ bookId: string; chapter: number; verse: number }>({
    bookId: book.id,
    chapter,
    verse: activeVerse,
  });

  const {
    chapters: bookChapters,
    loading: bookLoading,
    error: bookError,
    isEsvLive,
    isEsvFallback,
    esvError,
    hasEsvKey,
  } = useBookText(book.id, translationId, chapter, book.name);
  const { chapters: origChapters } = useOriginalBookText(book.id, chapter);

  // Suppress synthetic mouse hover events briefly after any book/chapter/verse jump
  useEffect(() => {
    hoverSuppressUntilRef.current = performance.now() + 750;
  }, [book.id, chapter, activeVerse]);

  // Track global pointer coordinates so real mouse hover deltas work accurately
  useEffect(() => {
    const recordPos = (e: globalThis.PointerEvent) => {
      if (e.pointerType === 'mouse') {
        lastMousePosRef.current = { x: e.clientX, y: e.clientY };
      }
    };
    window.addEventListener('pointerdown', recordPos, { passive: true });
    window.addEventListener('pointermove', recordPos, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', recordPos);
      window.removeEventListener('pointermove', recordPos);
    };
  }, []);

  // Center-outward chiasm scroll unfurl whenever book.id mounts or changes
  useEffect(() => {
    setIsUnfurling(true);
    const timer = window.setTimeout(() => {
      setIsUnfurling(false);
    }, 680);
    return () => window.clearTimeout(timer);
  }, [book.id]);

  // Gentle chiasm opened-at-center note (starts once book text is loaded)
  useEffect(() => {
    if (!openedAtCenter || bookLoading) {
      setShowCenterNote(false);
      return;
    }
    setShowCenterNote(true);
    const timer = window.setTimeout(() => {
      setShowCenterNote(false);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [book.id, bookLoading, openedAtCenter]);

  // Center active chapter pill inside horizontal chapter strip (Ch. 1 remains sticky-left)
  useEffect(() => {
    activeChapterBtnRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [book.id, chapter]);

  const totalChapters = Math.max(1, book.chapterCount);

  // Build visible 3-column chapter slots: [chapter - 1, chapter, chapter + 1]
  const visibleChapters = useMemo(() => {
    const list: number[] = [];
    if (chapter > 1) list.push(chapter - 1);
    list.push(chapter);
    if (chapter < totalChapters) list.push(chapter + 1);
    return list;
  }, [chapter, totalChapters]);

  const activeSlotIndex = chapter > 1 ? 1 : 0;

  const chapterMap = bookChapters?.[String(chapter)] ?? null;
  const origChapterMap = origChapters?.[String(chapter)] ?? null;
  const activeChapterVerses = useMemo(() => getChapterVerses(chapterMap), [chapterMap]);
  const hasChapterContent = !bookLoading && !bookError && activeChapterVerses.length > 0;

  // Resolve effective active verse safely within loaded chapter verses
  const effectiveActiveVerse = useMemo(() => {
    if (chapterMap && chapterMap[String(activeVerse)]) {
      return activeVerse;
    }
    if (activeChapterVerses.length > 0) {
      return activeChapterVerses[0].verse;
    }
    return activeVerse;
  }, [activeVerse, activeChapterVerses, chapterMap]);

  // Pre-index ESV textual notes / provenance for this book + chapter
  const chapterProvenanceByVerse = useMemo(() => {
    const map = new Map<number, VerseProvenance>();
    for (const vp of verseProvenances) {
      if (vp.bookId !== book.id || vp.chapter !== chapter) continue;
      const end = vp.verseEnd ?? vp.verse;
      for (let v = vp.verse; v <= end; v += 1) {
        map.set(v, vp);
      }
    }
    return map;
  }, [book.id, chapter, verseProvenances]);

  // Compute real age-graded light tendrils for this book & chapter
  const tendrils = useMemo(
    () => buildVerseTendrils(book, chapter, manuscripts, manuscriptsById),
    [book, chapter, manuscripts, manuscriptsById],
  );

  const registerVerseRef = useCallback(
    (chNum: number, verseNum: number) => (el: HTMLElement | null) => {
      const key = `${chNum}:${verseNum}`;
      if (el) {
        verseElementsRef.current.set(key, el);
      } else {
        verseElementsRef.current.delete(key);
      }
    },
    [],
  );

  useEffect(() => {
    const el = verseElementsRef.current.get(`${chapter}:${effectiveActiveVerse}`) ?? null;
    setActiveVerseEl(el);
  }, [effectiveActiveVerse, activeChapterVerses, book.id, chapter, translationId]);

  const getViewportWidth = useCallback((): number => {
    const vp = trackViewportRef.current;
    return vp && vp.clientWidth > 0 ? vp.clientWidth : 340;
  }, []);

  const applyTrackTransform = useCallback(
    (dragPx: number) => {
      const track = trackRef.current;
      if (!track) return;
      const basePct = -activeSlotIndex * 100;
      track.style.transition = 'none';
      track.style.transform = `translate3d(calc(${basePct}% + ${dragPx.toFixed(1)}px), 0, 0)`;
    },
    [activeSlotIndex],
  );

  // Sync CSS custom properties on stageRef from continuous book-wide chapter position
  const applyRollerCssVars = useCallback(
    (visualPos: number, now: number): number => {
      const stage = stageRef.current;
      if (!stage) return 0;

      const vpW = getViewportWidth();
      const denom = Math.max(1, totalChapters - 1);
      const progress =
        totalChapters <= 1 ? 0.5 : Math.min(1, Math.max(0, visualPos / denom));
      const virtualScrollPx = visualPos * vpW;
      const rollerDeg = virtualScrollPx * 0.85;

      const phy = rollerPhysicsRef.current;
      const dt = phy.lastTime > 0 ? Math.max(4, now - phy.lastTime) : 16;
      const dPos = visualPos - phy.lastVisualPos;
      const instVel = Math.max(-1, Math.min(1, (dPos * vpW) / dt * 0.85));
      const nextVel = phy.velocity * 0.72 + instVel * 0.28;
      const clampedVel = Math.abs(nextVel) < 0.004 && Math.abs(dPos) < 0.0005 ? 0 : nextVel;

      phy.lastVisualPos = visualPos;
      phy.lastTime = now;
      phy.velocity = clampedVel;

      stage.style.setProperty('--scroll-px', `${virtualScrollPx.toFixed(2)}px`);
      stage.style.setProperty('--scroll-progress', progress.toFixed(4));
      stage.style.setProperty('--roller-deg', `${rollerDeg.toFixed(2)}deg`);
      stage.style.setProperty('--roller-neg-deg', `${(-rollerDeg).toFixed(2)}deg`);
      stage.style.setProperty('--scroll-vel', clampedVel.toFixed(3));
      stage.style.setProperty('--roller-flute-shift', `${(-virtualScrollPx * 0.45).toFixed(2)}px`);

      return clampedVel;
    },
    [getViewportWidth, totalChapters],
  );

  const notifyTendrilsMove = useCallback(() => {
    trackViewportRef.current?.dispatchEvent(new Event('scroll'));
  }, []);

  const stopRollerAnimation = useCallback(() => {
    const phy = rollerPhysicsRef.current;
    if (phy.rafId) {
      cancelAnimationFrame(phy.rafId);
      phy.rafId = 0;
    }
  }, []);

  const animateRollerToTarget = useCallback(() => {
    const phy = rollerPhysicsRef.current;
    if (phy.rafId) return;

    const step = (now: number) => {
      const diff = phy.targetChapterPos - phy.visualChapterPos;
      if (Math.abs(diff) < 0.002) {
        phy.visualChapterPos = phy.targetChapterPos;
        const vel = applyRollerCssVars(phy.visualChapterPos, now);
        if (Math.abs(vel) < 0.004) {
          phy.rafId = 0;
          return;
        }
      } else {
        phy.visualChapterPos += diff * 0.22;
        applyRollerCssVars(phy.visualChapterPos, now);
      }
      phy.rafId = requestAnimationFrame(step);
    };

    phy.rafId = requestAnimationFrame(step);
  }, [applyRollerCssVars]);

  const cancelSlideAnim = useCallback(() => {
    const anim = slideAnimRef.current;
    if (anim.rafId) {
      cancelAnimationFrame(anim.rafId);
      anim.rafId = 0;
    }
    if (anim.timeoutId) {
      window.clearTimeout(anim.timeoutId);
      anim.timeoutId = 0;
    }
    anim.active = false;
    anim.targetDelta = 0;
  }, []);

  // Animate horizontal track to target chapter (-1 prev, 0 snap back, +1 next)
  const animateSlideTo = useCallback(
    (delta: -1 | 0 | 1, durationMs = 250) => {
      if (delta === -1 && chapter <= 1) delta = 0;
      if (delta === 1 && chapter >= totalChapters) delta = 0;

      cancelSlideAnim();
      stopRollerAnimation();

      const vpW = getViewportWidth();
      const startDragPx = swipeRef.current.dragPx;
      const targetDragPx = delta === 0 ? 0 : -delta * vpW;

      const finishSlide = (now: number) => {
        const anim = slideAnimRef.current;
        if (anim.rafId) {
          cancelAnimationFrame(anim.rafId);
          anim.rafId = 0;
        }
        if (anim.timeoutId) {
          window.clearTimeout(anim.timeoutId);
          anim.timeoutId = 0;
        }
        anim.active = false;
        anim.targetDelta = 0;
        swipeRef.current.dragPx = targetDragPx;

        if (delta !== 0) {
          committedFromSlideRef.current = true;
          void hapticSelection();
          onChangeChapter(chapter + delta);
        } else {
          swipeRef.current.dragPx = 0;
          applyTrackTransform(0);
          rollerPhysicsRef.current.visualChapterPos = chapter - 1;
          rollerPhysicsRef.current.targetChapterPos = chapter - 1;
          applyRollerCssVars(chapter - 1, now);
          notifyTendrilsMove();
        }
      };

      if (Math.abs(targetDragPx - startDragPx) < 1 || durationMs <= 0) {
        applyTrackTransform(targetDragPx);
        const pos = chapter - 1 + (delta === 0 ? 0 : delta);
        rollerPhysicsRef.current.visualChapterPos = pos;
        rollerPhysicsRef.current.targetChapterPos = pos;
        applyRollerCssVars(pos, performance.now());
        notifyTendrilsMove();
        finishSlide(performance.now());
        return;
      }

      const anim = slideAnimRef.current;
      anim.active = true;
      anim.targetDelta = delta;
      const startTime = performance.now();

      const step = (now: number) => {
        if (!anim.active) return;
        const rawT = Math.min(1, Math.max(0, (now - startTime) / durationMs));
        const eased = 1 - Math.pow(1 - rawT, 3);
        const curDragPx = startDragPx + (targetDragPx - startDragPx) * eased;

        swipeRef.current.dragPx = curDragPx;
        applyTrackTransform(curDragPx);

        const liveOffset = -curDragPx / Math.max(1, vpW);
        const pos = chapter - 1 + liveOffset;
        rollerPhysicsRef.current.visualChapterPos = pos;
        rollerPhysicsRef.current.targetChapterPos = pos;
        applyRollerCssVars(pos, now);
        notifyTendrilsMove();

        if (rawT < 1) {
          anim.rafId = requestAnimationFrame(step);
        } else {
          finishSlide(now);
        }
      };

      anim.rafId = requestAnimationFrame(step);
      anim.timeoutId = window.setTimeout(() => {
        if (anim.active) {
          finishSlide(performance.now());
        }
      }, durationMs + 50);
    },
    [
      applyRollerCssVars,
      applyTrackTransform,
      cancelSlideAnim,
      chapter,
      getViewportWidth,
      notifyTendrilsMove,
      onChangeChapter,
      stopRollerAnimation,
      totalChapters,
    ],
  );

  // Synchronously realign 3-column track before paint whenever chapter or book changes
  useLayoutEffect(() => {
    cancelSlideAnim();
    swipeRef.current.active = false;
    swipeRef.current.pointerId = null;
    swipeRef.current.axis = 'undecided';
    swipeRef.current.dragPx = 0;
    applyTrackTransform(0);

    const phy = rollerPhysicsRef.current;
    const targetPos = Math.max(0, chapter - 1);
    const bookChanged = phy.lastBookId !== book.id;
    phy.lastBookId = book.id;
    phy.targetChapterPos = targetPos;

    if (bookChanged || committedFromSlideRef.current) {
      committedFromSlideRef.current = false;
      stopRollerAnimation();
      phy.visualChapterPos = targetPos;
      phy.lastVisualPos = targetPos;
      phy.velocity = 0;
      applyRollerCssVars(targetPos, performance.now());
    } else {
      animateRollerToTarget();
    }
  }, [
    animateRollerToTarget,
    applyRollerCssVars,
    applyTrackTransform,
    book.id,
    cancelSlideAnim,
    chapter,
    hasChapterContent,
    stopRollerAnimation,
  ]);

  // Keep roller physics accurate on resize
  useEffect(() => {
    const vp = trackViewportRef.current;
    if (!vp || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!swipeRef.current.active && !slideAnimRef.current.active) {
        applyTrackTransform(0);
        applyRollerCssVars(rollerPhysicsRef.current.visualChapterPos, performance.now());
      }
    });
    ro.observe(vp);
    return () => ro.disconnect();
  }, [applyRollerCssVars, applyTrackTransform, hasChapterContent]);

  // Cleanup animation frames on unmount
  useEffect(() => {
    return () => {
      cancelSlideAnim();
      stopRollerAnimation();
    };
  }, [cancelSlideAnim, stopRollerAnimation]);

  // Detect external chapter/verse changes (e.g. WordSearch jump vs user verse click)
  useEffect(() => {
    const prev = prevLocationRef.current;
    const bookOrChapterChanged = prev.bookId !== book.id || prev.chapter !== chapter;
    const verseChanged = prev.verse !== activeVerse;
    prevLocationRef.current = { bookId: book.id, chapter, verse: activeVerse };

    if (internalVerseSelectRef.current === activeVerse && !bookOrChapterChanged) {
      internalVerseSelectRef.current = null;
      return;
    }
    internalVerseSelectRef.current = null;

    if (bookOrChapterChanged) {
      if (activeVerse > 1) {
        pendingAutoScrollRef.current = {
          bookId: book.id,
          chapter,
          verse: activeVerse,
          pulse: true,
        };
      } else {
        pendingAutoScrollRef.current = null;
        if (activeColumnRef.current) {
          activeColumnRef.current.scrollTop = 0;
        }
      }
    } else if (verseChanged) {
      pendingAutoScrollRef.current = {
        bookId: book.id,
        chapter,
        verse: activeVerse,
        pulse: true,
      };
    }
  }, [activeVerse, book.id, chapter]);

  // Execute pending auto-scroll once verses for the target chapter are rendered
  useEffect(() => {
    const pending = pendingAutoScrollRef.current;
    if (!pending) return;
    if (pending.bookId !== book.id || pending.chapter !== chapter) return;
    if (bookLoading || activeChapterVerses.length === 0) return;

    const targetEl = verseElementsRef.current.get(`${chapter}:${effectiveActiveVerse}`);
    if (!targetEl) return;

    pendingAutoScrollRef.current = null;

    const rafId = requestAnimationFrame(() => {
      targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
      notifyTendrilsMove();
    });

    if (pending.pulse) {
      setPulsingVerse(effectiveActiveVerse);
      const t = window.setTimeout(() => setPulsingVerse(null), 1350);
      return () => {
        cancelAnimationFrame(rafId);
        window.clearTimeout(t);
      };
    }

    return () => cancelAnimationFrame(rafId);
  }, [
    activeChapterVerses.length,
    book.id,
    bookLoading,
    chapter,
    effectiveActiveVerse,
    notifyTendrilsMove,
  ]);

  // Clear word action bar on book or chapter change
  useEffect(() => {
    setSelectedScrollWord(null);
  }, [book.id, chapter]);

  // Keyboard ArrowLeft / ArrowRight navigation between chapters
  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft' && chapter > 1) {
        e.preventDefault();
        animateSlideTo(-1, 250);
      } else if (e.key === 'ArrowRight' && chapter < totalChapters) {
        e.preventDefault();
        animateSlideTo(1, 250);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [animateSlideTo, chapter, totalChapters]);

  // Pointer-based horizontal swipe with strict vertical-scroll axis lock
  const handleViewportPointerDown = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const s = swipeRef.current;
    s.active = true;
    s.pointerId = e.pointerId;
    s.axis = 'undecided';
    s.startX = e.clientX;
    s.startY = e.clientY;
    s.startScrollTop = activeColumnRef.current?.scrollTop ?? 0;
    s.lastX = e.clientX;
    s.lastY = e.clientY;
    s.lastTime = performance.now();
    s.vx = 0;
    s.dragPx = 0;
  }, []);

  const handleViewportPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const s = swipeRef.current;
      if (!s.active || s.pointerId !== e.pointerId) return;
      if (s.axis === 'vertical') return;

      const rotDeg = getActiveScreenRotation();
      const { dx, dy } = toRotatedDelta(e.clientX - s.startX, e.clientY - s.startY, rotDeg);

      if (s.axis === 'undecided') {
        const curScrollTop = activeColumnRef.current?.scrollTop ?? 0;
        if (Math.abs(curScrollTop - s.startScrollTop) > 2) {
          s.axis = 'vertical';
          return;
        }
        if (Math.abs(dy) > 9 && Math.abs(dy) * 1.15 >= Math.abs(dx)) {
          s.axis = 'vertical';
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          s.axis = 'horizontal';
          cancelSlideAnim();
          stopRollerAnimation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Safe fallback
          }
        } else {
          return;
        }
      }

      // Horizontal swipe active
      const now = performance.now();
      const dt = Math.max(4, now - s.lastTime);
      const stepDelta = toRotatedDelta(e.clientX - s.lastX, e.clientY - s.lastY, rotDeg);
      const instVx = stepDelta.dx / dt;
      s.vx = s.vx * 0.65 + instVx * 0.35;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.lastTime = now;

      const vpW = getViewportWidth();
      let effectiveDx = dx;
      if ((chapter <= 1 && dx > 0) || (chapter >= totalChapters && dx < 0)) {
        effectiveDx = dx * 0.24;
      } else {
        effectiveDx = Math.max(-vpW, Math.min(vpW, dx));
      }

      s.dragPx = effectiveDx;
      applyTrackTransform(effectiveDx);

      const liveOffset = -effectiveDx / Math.max(1, vpW);
      const pos = chapter - 1 + liveOffset;
      rollerPhysicsRef.current.visualChapterPos = pos;
      rollerPhysicsRef.current.targetChapterPos = pos;
      applyRollerCssVars(pos, now);
      notifyTendrilsMove();
    },
    [
      applyRollerCssVars,
      applyTrackTransform,
      cancelSlideAnim,
      chapter,
      getViewportWidth,
      notifyTendrilsMove,
      stopRollerAnimation,
      totalChapters,
    ],
  );

  const handleViewportPointerEnd = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const s = swipeRef.current;
      if (!s.active || s.pointerId !== e.pointerId) return;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Safe fallback
      }

      const wasHorizontal = s.axis === 'horizontal';
      const dragPx = s.dragPx;
      const vx = s.vx;
      s.active = false;
      s.pointerId = null;
      s.axis = 'undecided';

      if (!wasHorizontal) return;

      suppressClickUntilRef.current = performance.now() + 200;

      const vpW = getViewportWidth();
      const threshold = Math.min(84, vpW * 0.22);
      const goNext =
        chapter < totalChapters && (dragPx <= -threshold || (vx < -0.35 && dragPx < -18));
      const goPrev = chapter > 1 && (dragPx >= threshold || (vx > 0.35 && dragPx > 18));

      if (goNext) {
        animateSlideTo(1, 230);
      } else if (goPrev) {
        animateSlideTo(-1, 230);
      } else {
        animateSlideTo(0, 210);
      }
    },
    [animateSlideTo, chapter, getViewportWidth, totalChapters],
  );

  const handleViewportClickCapture = useCallback((e: MouseEvent<HTMLDivElement>) => {
    if (performance.now() < suppressClickUntilRef.current) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, []);

  // Deliberate trackpad horizontal wheel swipe support (strictly gated so vertical scroll never triggers)
  const handleViewportWheel = useCallback(
    (e: WheelEvent<HTMLDivElement>) => {
      const now = performance.now();
      if (now < wheelCooldownUntilRef.current) return;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 2.2) return;
      if (Math.abs(e.deltaX) < 8) return;

      const acc = wheelAccumRef.current;
      if (now - acc.lastTime > 260) {
        acc.dx = 0;
      }
      acc.dx += e.deltaX;
      acc.lastTime = now;

      if (acc.dx >= 75 && chapter < totalChapters) {
        acc.dx = 0;
        wheelCooldownUntilRef.current = now + 560;
        animateSlideTo(1, 250);
      } else if (acc.dx <= -75 && chapter > 1) {
        acc.dx = 0;
        wheelCooldownUntilRef.current = now + 560;
        animateSlideTo(-1, 250);
      }
    },
    [animateSlideTo, chapter, totalChapters],
  );

  const handleWordAction = useCallback(
    (
      e: MouseEvent<HTMLButtonElement>,
      verseNum: number,
      coreWord: string,
      wordIndex: number,
      totalWords: number,
    ) => {
      e.stopPropagation();
      const isAlreadyActive = effectiveActiveVerse === verseNum;

      if (!isAlreadyActive) {
        internalVerseSelectRef.current = verseNum;
        onSelectVerse(verseNum);
      }

      void hapticLight();
      const origVerse = origChapterMap?.[String(verseNum)] ?? null;
      const sourceVerseRef = `${book.name} ${chapter}:${verseNum}`;
      const query = resolveOriginalWordForToken(
        coreWord,
        wordIndex,
        totalWords,
        origVerse,
        sourceVerseRef,
      );
      setSelectedScrollWord((prev) => {
        if (
          prev &&
          prev.verse === verseNum &&
          prev.wordIndex === wordIndex &&
          isAlreadyActive
        ) {
          return null;
        }
        return { query, verse: verseNum, wordIndex };
      });
    },
    [book.name, chapter, effectiveActiveVerse, onSelectVerse, origChapterMap],
  );

  const triggerDockOpen = useCallback(
    (isSwipe: boolean) => {
      const now = performance.now();
      if (now - lastDockTriggerRef.current < 300) return;
      lastDockTriggerRef.current = now;
      if (isSwipe) {
        void hapticMedium();
      } else {
        void hapticLight();
      }
      onSwipeUpProvenance(effectiveActiveVerse);
    },
    [effectiveActiveVerse, onSwipeUpProvenance],
  );

  // Bottom Dock Swipe-Up Gesture + Tap Fallback
  const handleDockPointerDown = useCallback((e: PointerEvent<HTMLDivElement>) => {
    dockGestureRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      triggered: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safe fallback
    }
  }, []);

  const handleDockPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const g = dockGestureRef.current;
      if (!g.active || g.triggered) return;
      const { dy: deltaY } = toRotatedDelta(
        e.clientX - g.startX,
        e.clientY - g.startY,
        getActiveScreenRotation(),
      );
      if (Math.abs(deltaY) > 6) {
        g.moved = true;
      }
      if (deltaY < 0) {
        setDockDragY(Math.max(-68, deltaY));
        if (deltaY <= -36) {
          g.triggered = true;
          g.active = false;
          setDockDragY(0);
          triggerDockOpen(true);
        }
      } else {
        setDockDragY(0);
      }
    },
    [triggerDockOpen],
  );

  const handleDockPointerEnd = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const g = dockGestureRef.current;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Safe fallback
      }
      setDockDragY(0);
      if (g.active && !g.triggered && !g.moved) {
        triggerDockOpen(false);
      }
      g.active = false;
    },
    [triggerDockOpen],
  );

  const handleDockClick = useCallback(() => {
    if (dockGestureRef.current.moved) return;
    triggerDockOpen(false);
  }, [triggerDockOpen]);

  const handleDockKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        triggerDockOpen(false);
      }
    },
    [triggerDockOpen],
  );

  const normalizedTrans = (translationId || 'esv').toLowerCase();
  const oldestAge = tendrils[0]?.ageYears ?? book.oldestSourceAgeYears;
  const chapterNumbers = useMemo(
    () => Array.from({ length: totalChapters }, (_, i) => i + 1),
    [totalChapters],
  );

  return (
    <section
      ref={stageRef}
      className="floating-scroll-stage"
      aria-label={`${book.name} Chapter ${chapter} Floating Scroll Reader`}
      data-testid="floating-scroll-reader"
      data-book-id={book.id}
      data-chapter={chapter}
      data-active-verse={effectiveActiveVerse}
    >
      {/* Top Floating Cosmic Bar */}
      <header className="scroll-top-bar">
        <div className="scroll-top-row">
          <button
            type="button"
            className="scroll-back-btn"
            onClick={() => {
              void hapticLight();
              onBackToExploded();
            }}
            aria-label="Back to 66 Books"
          >
            <ArrowLeft size={14} />
            <span>66 Books</span>
          </button>

          <div className="scroll-book-heading">
            <span className="scroll-book-title">{book.name}</span>
            <span className="scroll-book-chapter-tag">
              Ch. {chapter}
              {totalChapters > 1 ? `/${totalChapters}` : ''}
            </span>
          </div>

          <div className="scroll-translation-controls">
            <div className="scroll-translation-toggle" role="group" aria-label="Bible Translation">
              <button
                type="button"
                className={`scroll-trans-btn ${
                  normalizedTrans === 'esv' ? 'scroll-trans-btn--active' : ''
                }`}
                data-testid="trans-btn-esv"
                onClick={() => {
                  if (normalizedTrans !== 'esv') {
                    void hapticSelection();
                    onChangeTranslation('esv');
                  }
                }}
                aria-pressed={normalizedTrans === 'esv'}
              >
                ESV
              </button>
              <button
                type="button"
                className={`scroll-trans-btn ${
                  normalizedTrans === 'bsb' ? 'scroll-trans-btn--active' : ''
                }`}
                data-testid="trans-btn-bsb"
                onClick={() => {
                  if (normalizedTrans !== 'bsb') {
                    void hapticSelection();
                    onChangeTranslation('bsb');
                  }
                }}
                aria-pressed={normalizedTrans === 'bsb'}
              >
                BSB
              </button>
              <button
                type="button"
                className={`scroll-trans-btn ${
                  normalizedTrans === 'web' ? 'scroll-trans-btn--active' : ''
                }`}
                data-testid="trans-btn-web"
                onClick={() => {
                  if (normalizedTrans !== 'web') {
                    void hapticSelection();
                    onChangeTranslation('web');
                  }
                }}
                aria-pressed={normalizedTrans === 'web'}
              >
                WEB
              </button>
            </div>

            {(isEsvLive || (normalizedTrans === 'esv' && hasEsvKey)) && onOpenEsvKeyModal && (
              <button
                type="button"
                className={`scroll-esv-key-icon-btn ${
                  isEsvLive ? 'scroll-esv-key-icon-btn--live' : ''
                }`}
                data-testid="esv-manage-key-btn"
                onClick={() => {
                  void hapticSelection();
                  onOpenEsvKeyModal();
                }}
                title={isEsvLive ? 'Manage Crossway ESV API key (Live)' : 'Manage Crossway ESV API key'}
                aria-label="Manage Crossway ESV API key"
              >
                <KeyRound size={12} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Horizontal Chapter Selector Strip (Ch. 1 stays sticky-left for one-tap return) */}
        <nav
          className="scroll-chapter-strip no-scrollbar"
          aria-label={`${book.name} chapters`}
        >
          <span className="scroll-chapter-label">Ch</span>
          {chapterNumbers.map((chNum) => {
            const isActiveCh = chNum === chapter;
            const isStickyFirst = chNum === 1 && totalChapters > 8;
            return (
              <button
                key={chNum}
                ref={isActiveCh ? activeChapterBtnRef : null}
                type="button"
                className={`scroll-chapter-pill ${
                  isActiveCh ? 'scroll-chapter-pill--active' : ''
                } ${isStickyFirst ? 'scroll-chapter-pill--sticky-one' : ''}`}
                onClick={() => {
                  if (chNum !== chapter) {
                    void hapticSelection();
                    onChangeChapter(chNum);
                  }
                }}
                aria-current={isActiveCh ? 'page' : undefined}
              >
                {chNum}
              </button>
            );
          })}
        </nav>

        {/* Compact 1-line Crossway ESV Key Connect Strip (when ESV selected without live stream) */}
        {normalizedTrans === 'esv' && !isEsvLive && (
          <div
            className="scroll-esv-connect-banner"
            data-testid="esv-connect-banner"
            role="status"
          >
            <span className="scroll-esv-connect-text" title={esvError ?? undefined}>
              <KeyRound size={11} className="scroll-esv-connect-icon" aria-hidden="true" />
              <span className="scroll-esv-connect-copy">
                {esvError
                  ? 'ESV API unavailable · Showing BSB fallback'
                  : 'ESV primary · Connect free Crossway key for live ESV (showing BSB)'}
              </span>
            </span>
            {onOpenEsvKeyModal && (
              <button
                type="button"
                className="scroll-esv-connect-btn"
                data-testid="esv-connect-key-btn"
                onClick={() => {
                  void hapticSelection();
                  onOpenEsvKeyModal();
                }}
              >
                Connect Key
              </button>
            )}
          </div>
        )}
      </header>

      {/* Center-Opening Chiasm Scroll Viewport */}
      <div className="scroll-stage-center">
        <div
          key={book.id}
          className={`scroll-assembly ${
            isUnfurling ? 'scroll-assembly--unfurling' : 'scroll-assembly--open'
          }`}
        >
          {/* Left Wooden/Brass Roller (Umbilicus) with Rotating Top & Bottom Spirals */}
          <ScrollRoller side="left" />

          {/* Center Golden Chiasm Seam during Unfurl */}
          <div className="scroll-chiasm-seam" aria-hidden="true">
            <div className="scroll-chiasm-line" />
            <div className="scroll-chiasm-glyph">A · B · C · B′ · A′</div>
          </div>

          {/* Outer Backlit Parchment Aura (unclipped by deckled edge mask) */}
          <div className="scroll-parchment-glow" aria-hidden="true" />

          {/* Warm Backlit Archival Parchment */}
          <div ref={scrollWindowRef} className="scroll-parchment-window">
            {/* Organic Calfskin Fiber Grain via SVG feTurbulence */}
            <svg className="scroll-grain-svg" aria-hidden="true">
              <defs>
                <filter id={parchmentFilterId} x="0%" y="0%" width="100%" height="100%">
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency="0.036 0.068"
                    numOctaves="3"
                    seed="17"
                    result="grain"
                  />
                  <feColorMatrix
                    type="matrix"
                    in="grain"
                    values="0 0 0 0 0.42  0 0 0 0 0.27  0 0 0 0 0.12  0 0 0 0.19 0"
                  />
                </filter>
              </defs>
              <rect width="100%" height="100%" filter={`url(#${parchmentFilterId})`} />
            </svg>

            {/* Aged Deckled Edge Browning (travels horizontally with --scroll-px) */}
            <div className="scroll-deckle-browning scroll-deckle-browning--top" aria-hidden="true" />
            <div
              className="scroll-deckle-browning scroll-deckle-browning--bottom"
              aria-hidden="true"
            />

            {/* Cylindrical Roll Shading & Dynamic Velocity Specular Crest */}
            <div className="scroll-curl-shade scroll-curl-shade--left" aria-hidden="true" />
            <div className="scroll-curl-shade scroll-curl-shade--right" aria-hidden="true" />

            {/* Subtle Left/Right Chapter Edge Arrows */}
            {chapter > 1 && !bookLoading && (
              <button
                type="button"
                className="scroll-edge-arrow scroll-edge-arrow--left"
                onClick={() => animateSlideTo(-1, 250)}
                aria-label={`Previous chapter (Ch. ${chapter - 1})`}
                data-testid="scroll-edge-prev-chapter"
              >
                <ChevronLeft size={16} />
              </button>
            )}
            {chapter < totalChapters && !bookLoading && (
              <button
                type="button"
                className="scroll-edge-arrow scroll-edge-arrow--right"
                onClick={() => animateSlideTo(1, 250)}
                aria-label={`Next chapter (Ch. ${chapter + 1})`}
                data-testid="scroll-edge-next-chapter"
              >
                <ChevronRight size={16} />
              </button>
            )}

            {/* Gentle Chiasm Note when book opens at center */}
            {showCenterNote && !bookLoading && (
              <div
                className="scroll-center-note"
                role="status"
                aria-live="polite"
                data-testid="scroll-center-chiasm-note"
              >
                <span className="scroll-center-note-glyph" aria-hidden="true">
                  ✦
                </span>
                <span>
                  Opened at center · Ch. {chapter} of {totalChapters}
                </span>
              </div>
            )}

            {bookLoading ? (
              <div className="scroll-parchment-state">
                Unfurling {book.name} {chapter}…
              </div>
            ) : bookError || activeChapterVerses.length === 0 ? (
              <div className="scroll-parchment-state">
                <span>
                  {bookError ?? `Text unavailable for ${book.name} ${chapter}.`}
                </span>
              </div>
            ) : (
              <>
                <div
                  ref={trackViewportRef}
                  className="scroll-chapter-track-viewport"
                  data-testid="scroll-horizontal-pager"
                  onPointerDown={handleViewportPointerDown}
                  onPointerMove={handleViewportPointerMove}
                  onPointerUp={handleViewportPointerEnd}
                  onPointerCancel={handleViewportPointerEnd}
                  onClickCapture={handleViewportClickCapture}
                  onWheel={handleViewportWheel}
                >
                  <div
                    ref={trackRef}
                    className="scroll-chapter-track"
                    style={{ transform: `translate3d(${-activeSlotIndex * 100}%, 0, 0)` }}
                  >
                    {visibleChapters.map((slotCh) => {
                      const isCurrentSlot = slotCh === chapter;
                      const slotMap = bookChapters?.[String(slotCh)] ?? null;
                      const slotVerses = isCurrentSlot
                        ? activeChapterVerses
                        : getChapterVerses(slotMap);
                      const slotOrigMap = isCurrentSlot ? origChapterMap : null;

                      return (
                        <article
                          key={slotCh}
                          ref={(el) => {
                            if (isCurrentSlot) {
                              activeColumnRef.current = el;
                            }
                          }}
                          className="scroll-chapter-column no-scrollbar"
                          data-chapter-col={slotCh}
                          data-active-col={isCurrentSlot ? 'true' : 'false'}
                          aria-hidden={!isCurrentSlot}
                        >
                          <div className="scroll-chapter-sheet">
                            <ScrollSheetOverlay
                              chapterNumber={slotCh}
                              hasPrevChapter={slotCh > 1}
                              hasNextChapter={slotCh < totalChapters}
                            />

                            <div className="scroll-chapter-inner">
                              <div className="scroll-page-header">
                                <span className="scroll-page-rubric">
                                  {book.name} · Chapter {slotCh} (
                                  {isCurrentSlot && isEsvLive
                                    ? 'ESV'
                                    : isCurrentSlot && isEsvFallback
                                      ? 'BSB · ESV Fallback'
                                      : normalizedTrans.toUpperCase()}
                                  )
                                </span>
                                <span className="scroll-page-range">
                                  {slotVerses.length}{' '}
                                  {slotVerses.length === 1 ? 'verse' : 'verses'}
                                </span>
                              </div>

                              <div className="scroll-verses-list">
                                {slotVerses.map((v, vIdx) => {
                                  const isActive =
                                    isCurrentSlot && effectiveActiveVerse === v.verse;
                                  const isPulsing = isCurrentSlot && pulsingVerse === v.verse;
                                  const origVerse = slotOrigMap?.[String(v.verse)] ?? null;
                                  const exactFolios = isCurrentSlot
                                    ? getExactFolioHighlightsForVerse(book.id, slotCh, v.verse)
                                    : [];
                                  const hasScrollLetters = exactFolios.length > 0;
                                  const prov = isCurrentSlot
                                    ? chapterProvenanceByVerse.get(v.verse) ?? null
                                    : null;
                                  const hasEsvNote = Boolean(
                                    prov &&
                                      (prov.esvFootnotes.length > 0 || prov.hasTextualAssumption),
                                  );
                                  const keyGlosses = isCurrentSlot
                                    ? buildKeyGlossSet(origVerse)
                                    : null;
                                  const { tokens, wordCount } = tokenizeVerseText(v.text);

                                  const showHorizontalKollemaSeam =
                                    slotVerses.length > 8 &&
                                    vIdx > 0 &&
                                    vIdx % KOLLEMA_SECTION_INTERVAL === 0 &&
                                    slotVerses.length - vIdx >= 2;

                                  return (
                                    <div key={v.verse}>
                                      {showHorizontalKollemaSeam && (
                                        <div
                                          className="scroll-kollema-h-seam"
                                          aria-hidden="true"
                                          data-testid="scroll-kollema-h-seam"
                                        >
                                          <span className="scroll-kollema-h-stitches" />
                                        </div>
                                      )}

                                      <div
                                        ref={
                                          isCurrentSlot
                                            ? registerVerseRef(slotCh, v.verse)
                                            : undefined
                                        }
                                        data-verse-number={v.verse}
                                        data-active={isActive ? 'true' : 'false'}
                                        className={`scroll-verse-block ${
                                          isActive ? 'scroll-verse-block--active' : ''
                                        } ${isPulsing ? 'scroll-verse-block--pulse' : ''}`}
                                        onPointerMove={(e) => {
                                          if (!isCurrentSlot || e.pointerType !== 'mouse') return;
                                          if (swipeRef.current.axis === 'horizontal') return;
                                          const prev = lastMousePosRef.current;
                                          lastMousePosRef.current = {
                                            x: e.clientX,
                                            y: e.clientY,
                                          };
                                          if (!prev) return;
                                          if (
                                            Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 2
                                          ) {
                                            return;
                                          }
                                          if (performance.now() < hoverSuppressUntilRef.current) {
                                            return;
                                          }
                                          if (effectiveActiveVerse !== v.verse) {
                                            internalVerseSelectRef.current = v.verse;
                                            onSelectVerse(v.verse);
                                          }
                                        }}
                                        onClick={() => {
                                          if (!isCurrentSlot) return;
                                          if (effectiveActiveVerse !== v.verse) {
                                            void hapticSelection();
                                            internalVerseSelectRef.current = v.verse;
                                            onSelectVerse(v.verse);
                                          }
                                        }}
                                      >
                                        <div className="scroll-verse-text">
                                          <span className="scroll-verse-top-meta">
                                            <span className="scroll-verse-num">{v.verse}</span>
                                            {hasScrollLetters && (
                                              <span
                                                className="scroll-micro-badge scroll-micro-badge--folio"
                                                title="Exact letters photographed on surviving ancient scroll"
                                              >
                                                ✦ Scroll Letters
                                              </span>
                                            )}
                                            {hasEsvNote && (
                                              <span
                                                className="scroll-micro-badge scroll-micro-badge--note"
                                                title="ESV textual note available in reverse provenance"
                                              >
                                                ESV Note
                                              </span>
                                            )}
                                          </span>

                                          {tokens.map((tok, tIdx) => {
                                            if (tok.isWhitespace) {
                                              return <span key={tIdx}>{tok.raw}</span>;
                                            }
                                            const isKeyWord = Boolean(
                                              keyGlosses?.has(tok.core.toLowerCase()),
                                            );
                                            const isSelectedWord =
                                              isCurrentSlot &&
                                              selectedScrollWord?.verse === v.verse &&
                                              selectedScrollWord?.wordIndex === tok.wordIndex;
                                            return (
                                              <span key={tIdx} style={{ whiteSpace: 'nowrap' }}>
                                                {tok.leading}
                                                <button
                                                  type="button"
                                                  tabIndex={isCurrentSlot ? 0 : -1}
                                                  className={`scroll-word-btn ${
                                                    isKeyWord ? 'scroll-word-btn--key' : ''
                                                  } ${
                                                    isSelectedWord
                                                      ? 'scroll-word-btn--selected'
                                                      : ''
                                                  }`}
                                                  data-word={tok.core}
                                                  onClick={(e) => {
                                                    if (!isCurrentSlot) return;
                                                    handleWordAction(
                                                      e,
                                                      v.verse,
                                                      tok.core,
                                                      tok.wordIndex,
                                                      wordCount,
                                                    );
                                                  }}
                                                  title={`Inspect "${tok.core}" on ancient scrolls or search across 66 books`}
                                                >
                                                  {tok.core}
                                                </button>
                                                {tok.trailing}
                                              </span>
                                            );
                                          })}
                                        </div>

                                        {isActive && (
                                          <div className="scroll-verse-hint">
                                            <Sparkles size={11} />
                                            <span>
                                              Tap any word to inspect on scrolls or search Bible
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {isCurrentSlot && isEsvLive && (
                                <div
                                  className="scroll-esv-attribution"
                                  data-testid="scroll-esv-attribution"
                                >
                                  Scripture quotations are from the ESV® Bible, © 2001 by Crossway ·{' '}
                                  <a
                                    href={ESV_COPYRIGHT_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="scroll-esv-attribution-link"
                                  >
                                    esv.org
                                  </a>
                                </div>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>

                {/* Parchment Footer: Previous Chapter · Position & Gestures · Next Chapter */}
                <footer className="scroll-parchment-footer" data-testid="scroll-parchment-footer">
                  <button
                    type="button"
                    className="scroll-chapter-nav-btn"
                    disabled={chapter <= 1}
                    onClick={() => animateSlideTo(-1, 250)}
                    aria-label={
                      chapter > 1 ? `Previous chapter ${chapter - 1}` : 'At first chapter'
                    }
                    data-testid="scroll-prev-chapter-btn"
                  >
                    <ChevronLeft size={13} />
                    <span>{chapter > 1 ? `Ch. ${chapter - 1}` : 'Start'}</span>
                  </button>

                  <div className="scroll-footer-center">
                    <span className="scroll-footer-chapter-pos">
                      Ch. {chapter} of {totalChapters}
                    </span>
                    <span className="scroll-footer-gesture-hint">
                      Swipe ↔ for chapters · Scroll ↕ to read
                    </span>
                  </div>

                  <button
                    type="button"
                    className="scroll-chapter-nav-btn"
                    disabled={chapter >= totalChapters}
                    onClick={() => animateSlideTo(1, 250)}
                    aria-label={
                      chapter < totalChapters
                        ? `Next chapter ${chapter + 1}`
                        : 'At final chapter'
                    }
                    data-testid="scroll-next-chapter-btn"
                  >
                    <span>{chapter < totalChapters ? `Ch. ${chapter + 1}` : 'End'}</span>
                    <ChevronRight size={13} />
                  </button>
                </footer>
              </>
            )}
          </div>

          {/* Right Wooden/Brass Roller (Umbilicus) with Rotating Top & Bottom Spirals */}
          <ScrollRoller side="right" />
        </div>
      </div>

      {/* Glowing SVG Cubic Bezier Verse Light Tendrils */}
      <VerseTendrilsOverlay
        tendrils={tendrils}
        containerRef={stageRef}
        scrollWindowRef={scrollWindowRef}
        scrollPagerRef={trackViewportRef}
        dockRef={dockRef}
        activeVerseEl={activeVerseEl}
        activeVerseKey={`${book.id}:${chapter}:${effectiveActiveVerse}`}
        isUnfurling={isUnfurling}
      />

      {/* Floating Word Action Bar (Inspect on Ancient Scrolls | Search across 66 books) */}
      {selectedScrollWord && (
        <div
          className="scroll-word-action-bar"
          role="region"
          aria-label={`Word actions for ${selectedScrollWord.query.englishWord || 'selected word'}`}
          data-testid="scroll-word-action-bar"
        >
          <div className="scroll-word-action-meta">
            <span className="scroll-word-action-chip">
              <span>&ldquo;{selectedScrollWord.query.englishWord}&rdquo;</span>
              {selectedScrollWord.query.originalWord && (
                <span className="scroll-word-action-orig">
                  · {selectedScrollWord.query.originalWord}
                </span>
              )}
              {selectedScrollWord.query.strongs && (
                <span className="scroll-word-action-strongs">
                  {selectedScrollWord.query.strongs}
                </span>
              )}
            </span>
            <button
              type="button"
              className="scroll-word-action-close"
              onClick={() => setSelectedScrollWord(null)}
              aria-label="Close word action bar"
            >
              <X size={12} />
            </button>
          </div>
          <div className="scroll-word-action-pills">
            <button
              type="button"
              className="scroll-word-pill scroll-word-pill--primary"
              data-testid="inspect-word-on-scroll-btn"
              onClick={() => {
                void hapticLight();
                const { query, verse } = selectedScrollWord;
                setSelectedScrollWord(null);
                if (onInspectWordOnScroll) {
                  onInspectWordOnScroll(query, verse);
                } else {
                  onSwipeUpProvenance(verse);
                }
              }}
            >
              <ZoomIn size={13} />
              <span>
                Inspect &ldquo;{selectedScrollWord.query.englishWord}&rdquo; on Ancient Scrolls
              </span>
            </button>
            <button
              type="button"
              className="scroll-word-pill scroll-word-pill--secondary"
              data-testid="search-word-across-bible-btn"
              onClick={() => {
                void hapticLight();
                const { query } = selectedScrollWord;
                setSelectedScrollWord(null);
                onClickWord(query);
              }}
            >
              <Search size={13} />
              <span>
                Search &ldquo;{selectedScrollWord.query.englishWord}&rdquo; across 66 books
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Swipe-Up Bottom Provenance Dock */}
      <div
        ref={dockRef}
        role="button"
        tabIndex={0}
        className="scroll-provenance-dock"
        data-testid="scroll-provenance-dock"
        style={
          dockDragY !== 0
            ? { transform: `translateY(${dockDragY}px)`, transition: 'none' }
            : undefined
        }
        onPointerDown={handleDockPointerDown}
        onPointerMove={handleDockPointerMove}
        onPointerUp={handleDockPointerEnd}
        onPointerCancel={handleDockPointerEnd}
        onClick={handleDockClick}
        onKeyDown={handleDockKeyDown}
        aria-label={`Swipe up or tap to trace ${book.name} ${chapter}:${effectiveActiveVerse} backwards to ancient scrolls`}
      >
        <div className="scroll-dock-handle" aria-hidden="true" />

        <div className="scroll-dock-dots-row" aria-hidden="true">
          {tendrils.slice(0, 10).map((t) => (
            <span
              key={t.id}
              className="scroll-dock-tendril-dot"
              style={{
                backgroundColor: t.color,
                boxShadow: `0 0 8px ${t.color}`,
              }}
              title={`${t.siglum} (${t.dateDisplay})`}
            />
          ))}
          {tendrils.length > 10 && (
            <span className="scroll-dock-dots-more">+{tendrils.length - 10}</span>
          )}
        </div>

        <div className="scroll-dock-main">
          <span className="scroll-dock-ref">
            {book.name} {chapter}:{effectiveActiveVerse}
          </span>
          <span className="scroll-dock-summary">
            {tendrils.length} ancient {tendrils.length === 1 ? 'source' : 'sources'} · Oldest{' '}
            {oldestAge.toLocaleString()} yrs
          </span>
        </div>

        <div className="scroll-dock-cta">
          <ChevronUp size={14} className="scroll-dock-chevron" />
          <span>Swipe up to trace backwards to scrolls</span>
        </div>
      </div>
    </section>
  );
}
