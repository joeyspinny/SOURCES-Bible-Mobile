import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, PointerEvent, WheelEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Info,
  Search,
} from 'lucide-react';
import type { BookAnalysis, Manuscript, ManuscriptTradition, VerseProvenance } from '../types/bible';
import { buildVerseTendrils } from '../types/mobile';
import type { WordSearchQuery } from '../types/mobile';
import { useBookText } from '../hooks/useBibleText';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { getActiveScreenRotation, toRotatedDelta } from '../utils/screenRotation';
import { assetUrl } from '../utils/assetUrl';
import { ScrollOverviewFolio } from './ScrollOverviewFolio';
import { VerseTendrilsOverlay } from './VerseTendrilsOverlay';
import '../styles/scrollReader.css';

export type ScrollZoomMode = 'framed' | 'expanded';
export type ScrollZoomState = 'framed' | 'expanded' | 'verse-focus';
export type ScrollAnimState = 'unrolling' | 'open' | 'rolling';

export interface FloatingScrollReaderProps {
  book: BookAnalysis;
  chapter: number;
  activeVerse: number;
  mode?: 'overview' | 'read';
  onChangeMode?: (mode: 'overview' | 'read') => void;
  openedAtCenter?: boolean;
  zoomMode?: ScrollZoomMode;
  onZoomModeChange?: (mode: ScrollZoomMode) => void;
  translationId: string;
  manuscripts: Manuscript[];
  manuscriptsById?: Map<string, Manuscript>;
  verseProvenances: VerseProvenance[];
  onChangeChapter: (chapter: number) => void;
  onChangeTranslation: (translationId: string) => void;
  onSelectVerse: (verse: number) => void;
  onSwipeUpProvenance: (verse: number) => void;
  onOpenProvenance?: (verse: number) => void;
  onClickWord?: (query: WordSearchQuery) => void;
  onInspectWordOnScroll?: (query: WordSearchQuery, verse: number) => void;
  onInspectSource?: (sourceId: string) => void;
  onInspectTradition?: (tradition: ManuscriptTradition) => void;
  onBackToExploded: () => void;
  onBackToScrolls?: () => void;
  /**
   * Pinch / Ctrl+wheel zoom-out past the framed level. Always means "zoom out
   * to the books of the Bible", even when the Back button would return to a
   * codex or other source. Falls back to the Back behavior when omitted.
   */
  onZoomOutExit?: () => void;
  backLabel?: string;
}

interface ChapterVerse {
  verse: number;
  text: string;
}

const KOLLEMA_SECTION_INTERVAL = 6;

function getChapterVerses(
  chapterMap: Record<string, string> | null | undefined,
): ChapterVerse[] {
  if (!chapterMap) return [];
  return Object.entries(chapterMap)
    .map(([vKey, text]) => ({ verse: Number(vKey), text: String(text || '').trim() }))
    .filter((item) => Number.isFinite(item.verse) && item.verse > 0 && item.text.length > 0)
    .sort((a, b) => a.verse - b.verse);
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
  mode: modeProp,
  onChangeMode,
  zoomMode: zoomModeProp,
  onZoomModeChange,
  translationId,
  manuscripts,
  manuscriptsById: manuscriptsByIdProp,
  onChangeChapter,
  onChangeTranslation,
  onSelectVerse,
  onSwipeUpProvenance,
  onOpenProvenance,
  onClickWord,
  onInspectSource,
  onInspectTradition,
  onBackToExploded,
  onBackToScrolls,
  onZoomOutExit,
  backLabel = 'Overview',
}: FloatingScrollReaderProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const topBarRef = useRef<HTMLElement>(null);
  const scrollWindowRef = useRef<HTMLDivElement>(null);
  const trackViewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const overviewColumnRef = useRef<HTMLElement | null>(null);
  const activeColumnRef = useRef<HTMLElement | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const activeChapterBtnRef = useRef<HTMLButtonElement>(null);
  const verseElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const parchmentFilterId = useId().replace(/:/g, '');

  const [internalMode, setInternalMode] = useState<'overview' | 'read'>('read');
  const resolvedMode: 'overview' | 'read' = modeProp ?? internalMode;
  const resolvedModeRef = useRef<'overview' | 'read'>(resolvedMode);
  resolvedModeRef.current = resolvedMode;

  const resolvedManuscriptsById = useMemo(
    () => manuscriptsByIdProp ?? new Map(manuscripts.map((m) => [m.id, m])),
    [manuscripts, manuscriptsByIdProp],
  );

  const [scrollAnim, setScrollAnim] = useState<ScrollAnimState>('unrolling');
  const [chapterPickerOpen, setChapterPickerOpen] = useState(false);
  const [pinchScale, setPinchScale] = useState(1);
  const [internalZoomMode, setInternalZoomMode] = useState<ScrollZoomMode>('framed');
  const [isVerseFocus, setIsVerseFocus] = useState(false);
  const [focusVerseNum, setFocusVerseNum] = useState<number | null>(null);
  const [activeVerseEl, setActiveVerseEl] = useState<HTMLElement | null>(null);
  const [pulsingVerse, setPulsingVerse] = useState<number | null>(null);
  const [dockDragY, setDockDragY] = useState(0);

  const resolvedZoomMode: ScrollZoomMode = zoomModeProp ?? internalZoomMode;
  const effectiveScrollZoom: ScrollZoomState =
    resolvedZoomMode === 'expanded' && isVerseFocus ? 'verse-focus' : resolvedZoomMode;

  const zoomStateRef = useRef<{
    mode: ScrollZoomMode;
    verseFocus: boolean;
    focusVerse: number | null;
  }>({
    mode: resolvedZoomMode,
    verseFocus: isVerseFocus,
    focusVerse: focusVerseNum,
  });

  useEffect(() => {
    zoomStateRef.current.mode = resolvedZoomMode;
    zoomStateRef.current.verseFocus = resolvedZoomMode === 'expanded' && isVerseFocus;
    zoomStateRef.current.focusVerse = focusVerseNum;
    if (resolvedZoomMode === 'framed' && isVerseFocus) {
      setIsVerseFocus(false);
      setFocusVerseNum(null);
    }
  }, [focusVerseNum, isVerseFocus, resolvedZoomMode]);

  useEffect(() => {
    if (resolvedMode === 'overview') {
      setChapterPickerOpen(false);
      setIsVerseFocus(false);
      setFocusVerseNum(null);
      if (overviewColumnRef.current) {
        overviewColumnRef.current.scrollTop = 0;
      }
    }
  }, [book.id, resolvedMode]);

  const applyMode = useCallback(
    (nextMode: 'overview' | 'read') => {
      if (modeProp === undefined) {
        setInternalMode(nextMode);
      }
      onChangeMode?.(nextMode);
    },
    [modeProp, onChangeMode],
  );

  const applyZoomMode = useCallback(
    (nextMode: ScrollZoomMode) => {
      zoomStateRef.current.mode = nextMode;
      if (zoomModeProp === undefined) {
        setInternalZoomMode(nextMode);
      }
      onZoomModeChange?.(nextMode);
    },
    [onZoomModeChange, zoomModeProp],
  );

  const handleBackToScrolls = useCallback(() => {
    (onBackToScrolls ?? onBackToExploded)();
  }, [onBackToExploded, onBackToScrolls]);

  const openProvenance = useCallback(
    (verseNum: number) => {
      (onOpenProvenance ?? onSwipeUpProvenance)(verseNum);
    },
    [onOpenProvenance, onSwipeUpProvenance],
  );

  const lastTapRef = useRef<{ verse: number; time: number }>({ verse: 0, time: 0 });
  const lastProvenanceOpenAtRef = useRef<number>(0);

  const isRollingOutRef = useRef<boolean>(false);
  const scrollAnimTimerRef = useRef<number>(0);
  const scrollAnimRafRef = useRef<number>(0);

  const activePointersRef = useRef<Set<number>>(new Set());
  const pinchRef = useRef<{
    active: boolean;
    hadPinchInGesture: boolean;
    startDist: number;
    focalX: number;
    focalY: number;
    detentUntil: number;
    focusedVerse: number | null;
    rolledOut: boolean;
    openedProvenance: boolean;
    wheelAccum: number;
    wheelResetTimer: number;
  }>({
    active: false,
    hadPinchInGesture: false,
    startDist: 0,
    focalX: 0,
    focalY: 0,
    detentUntil: 0,
    focusedVerse: null,
    rolledOut: false,
    openedProvenance: false,
    wheelAccum: 0,
    wheelResetTimer: 0,
  });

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
    smooth?: boolean;
  } | null>(
    activeVerse > 1
      ? {
          bookId: book.id,
          chapter,
          verse: activeVerse,
          pulse: true,
          smooth: false,
        }
      : null,
  );
  const recentJumpRef = useRef<{
    bookId: string;
    chapter: number;
    verse: number;
    until: number;
  } | null>(null);

  const lastDockTriggerRef = useRef<number>(0);

  const prevLocationRef = useRef<{ bookId: string; chapter: number; verse: number }>({
    bookId: book.id,
    chapter,
    verse: activeVerse,
  });

  const {
    chapters: bookChapters,
    loading: bookLoading,
    error: bookError,
    activeTranslation,
    copyright: bookCopyright,
    fallbackNotice: bookFallbackNotice,
    partialNotice: bookPartialNotice,
  } = useBookText(book.id, translationId, chapter, book.name);

  const cancelScrollAnimTimers = useCallback(() => {
    if (scrollAnimTimerRef.current) {
      window.clearTimeout(scrollAnimTimerRef.current);
      scrollAnimTimerRef.current = 0;
    }
    if (scrollAnimRafRef.current) {
      cancelAnimationFrame(scrollAnimRafRef.current);
      scrollAnimRafRef.current = 0;
    }
  }, []);

  const runUnrollRollerSpin = useCallback(
    (direction: 'unroll' | 'rollup', durationMs: number) => {
      if (scrollAnimRafRef.current) {
        cancelAnimationFrame(scrollAnimRafRef.current);
        scrollAnimRafRef.current = 0;
      }
      const stage = stageRef.current;
      if (!stage) return;

      const vpW = trackViewportRef.current?.clientWidth || 340;
      const basePos = rollerPhysicsRef.current.visualChapterPos;
      const baseScrollPx = basePos * vpW;
      const baseRollerDeg = baseScrollPx * 0.85;
      const startTime = performance.now();

      const step = (now: number) => {
        const rawT = Math.min(1, Math.max(0, (now - startTime) / Math.max(1, durationMs)));
        const eased =
          direction === 'unroll'
            ? 1 - Math.pow(1 - rawT, 3)
            : rawT < 0.5
              ? 2 * rawT * rawT
              : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

        const spinOffset = direction === 'unroll' ? (1 - eased) * -420 : eased * 420;
        const counterOffset = direction === 'unroll' ? (1 - eased) * -540 : eased * 540;
        const fluteShift =
          -baseScrollPx * 0.45 + (direction === 'unroll' ? (1 - eased) * 86 : -eased * 86);

        stage.style.setProperty('--roller-deg', `${(baseRollerDeg + spinOffset).toFixed(2)}deg`);
        stage.style.setProperty(
          '--roller-neg-deg',
          `${(-(baseRollerDeg + spinOffset)).toFixed(2)}deg`,
        );
        stage.style.setProperty('--roller-unroll-deg', `${counterOffset.toFixed(2)}deg`);
        stage.style.setProperty('--roller-flute-shift', `${fluteShift.toFixed(2)}px`);

        if (rawT < 1) {
          scrollAnimRafRef.current = requestAnimationFrame(step);
        } else {
          scrollAnimRafRef.current = 0;
          if (direction === 'unroll') {
            stage.style.setProperty('--roller-deg', `${baseRollerDeg.toFixed(2)}deg`);
            stage.style.setProperty('--roller-neg-deg', `${(-baseRollerDeg).toFixed(2)}deg`);
            stage.style.setProperty('--roller-unroll-deg', '0deg');
            stage.style.setProperty(
              '--roller-flute-shift',
              `${(-baseScrollPx * 0.45).toFixed(2)}px`,
            );
          }
        }
      };

      scrollAnimRafRef.current = requestAnimationFrame(step);
    },
    [],
  );

  const isControlledZoomRef = useRef<boolean>(zoomModeProp !== undefined);
  isControlledZoomRef.current = zoomModeProp !== undefined;

  // Center-outward chiasm scroll unroll (~480ms smooth ease-out) whenever book.id mounts or changes
  useEffect(() => {
    cancelScrollAnimTimers();
    isRollingOutRef.current = false;
    setScrollAnim('unrolling');
    setChapterPickerOpen(false);
    setPinchScale(1);
    setIsVerseFocus(false);
    setFocusVerseNum(null);
    zoomStateRef.current.verseFocus = false;
    zoomStateRef.current.focusVerse = null;
    if (!isControlledZoomRef.current) {
      zoomStateRef.current.mode = 'framed';
      setInternalZoomMode('framed');
    }
    pinchRef.current.active = false;
    pinchRef.current.hadPinchInGesture = false;
    pinchRef.current.detentUntil = 0;
    pinchRef.current.focusedVerse = null;
    pinchRef.current.rolledOut = false;
    pinchRef.current.openedProvenance = false;
    pinchRef.current.wheelAccum = 0;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const unrollDurationMs = prefersReducedMotion ? 40 : 480;

    if (!prefersReducedMotion) {
      runUnrollRollerSpin('unroll', unrollDurationMs);
    }

    scrollAnimTimerRef.current = window.setTimeout(() => {
      scrollAnimTimerRef.current = 0;
      if (!isRollingOutRef.current) {
        setScrollAnim('open');
      }
    }, unrollDurationMs);

    return () => {
      cancelScrollAnimTimers();
    };
  }, [book.id, cancelScrollAnimTimers, runUnrollRollerSpin]);

  // Close chapter picker when clicking outside or pressing Escape, and scroll active chapter into view when opened
  useEffect(() => {
    if (!chapterPickerOpen) return;
    activeChapterBtnRef.current?.scrollIntoView({
      behavior: 'auto',
      block: 'center',
      inline: 'center',
    });

    const handleDocPointerDown = (e: globalThis.PointerEvent) => {
      if (topBarRef.current && !topBarRef.current.contains(e.target as Node)) {
        setChapterPickerOpen(false);
      }
    };
    const handleDocKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (
          e.defaultPrevented ||
          document.querySelector(
            '.fb-backdrop, .gt-layer, .ws-backdrop, .isv-overlay, .rps-sheet, .ij-overlay, .iss-backdrop',
          )
        ) {
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        setChapterPickerOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleDocPointerDown);
    window.addEventListener('keydown', handleDocKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handleDocPointerDown);
      window.removeEventListener('keydown', handleDocKeyDown, true);
    };
  }, [chapterPickerOpen]);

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

  // Compute real age-graded light tendrils for this book & chapter
  const tendrils = useMemo(
    () => buildVerseTendrils(book, chapter, manuscripts, resolvedManuscriptsById),
    [book, chapter, manuscripts, resolvedManuscriptsById],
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
    if (resolvedMode !== 'read') {
      setActiveVerseEl(null);
      return;
    }
    const el = verseElementsRef.current.get(`${chapter}:${effectiveActiveVerse}`) ?? null;
    setActiveVerseEl(el);
  }, [effectiveActiveVerse, activeChapterVerses, book.id, chapter, resolvedMode, translationId]);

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

  // Synchronously realign 3-column track before paint whenever chapter, book, or mode changes
  useLayoutEffect(() => {
    cancelSlideAnim();
    swipeRef.current.active = false;
    swipeRef.current.pointerId = null;
    swipeRef.current.axis = 'undecided';
    swipeRef.current.dragPx = 0;
    if (resolvedMode === 'read') {
      applyTrackTransform(0);
    }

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
    resolvedMode,
    stopRollerAnimation,
  ]);

  // Keep roller physics accurate on resize
  useEffect(() => {
    if (resolvedMode !== 'read') return;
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
  }, [applyRollerCssVars, applyTrackTransform, hasChapterContent, resolvedMode]);

  // Cleanup animation frames & timers on unmount
  useEffect(() => {
    return () => {
      cancelSlideAnim();
      stopRollerAnimation();
      cancelScrollAnimTimers();
    };
  }, [cancelScrollAnimTimers, cancelSlideAnim, stopRollerAnimation]);

  // Clear transient verse-focus highlight when chapter changes
  useEffect(() => {
    setIsVerseFocus(false);
    setFocusVerseNum(null);
    zoomStateRef.current.verseFocus = false;
    zoomStateRef.current.focusVerse = null;
    pinchRef.current.focusedVerse = null;
  }, [chapter]);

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
          smooth: false,
        };
      } else {
        pendingAutoScrollRef.current = null;
        recentJumpRef.current = null;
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
        smooth: true,
      };
    }
  }, [activeVerse, book.id, chapter]);

  // Execute pending auto-scroll once verses for the target chapter are rendered in read mode
  useEffect(() => {
    if (resolvedMode !== 'read') return;
    if (bookLoading || activeChapterVerses.length === 0) return;

    const pending = pendingAutoScrollRef.current;
    const recent = recentJumpRef.current;
    const matchesPending =
      Boolean(pending) && pending!.bookId === book.id && pending!.chapter === chapter;
    const matchesRecent =
      Boolean(recent) &&
      recent!.bookId === book.id &&
      recent!.chapter === chapter &&
      recent!.verse === effectiveActiveVerse &&
      performance.now() < recent!.until;

    if (!matchesPending && !matchesRecent) return;

    const targetEl = verseElementsRef.current.get(`${chapter}:${effectiveActiveVerse}`);
    const colEl = activeColumnRef.current;
    if (!targetEl || !colEl) return;

    if (matchesPending && pending) {
      pendingAutoScrollRef.current = null;
      recentJumpRef.current = {
        bookId: book.id,
        chapter,
        verse: effectiveActiveVerse,
        until: performance.now() + 1200,
      };
    }

    const TOP_SAFE_PX = 40;
    const BOTTOM_SAFE_PX = 36;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const useSmooth = Boolean(matchesPending && pending?.smooth && !prefersReducedMotion && scrollAnim === 'open');

    let cancelled = false;
    let userScrolled = false;
    let lastProgrammaticTop: number | null = null;
    let lastProgrammaticAt = 0;

    const handleUserScroll = () => {
      if (performance.now() - lastProgrammaticAt < 80) return;
      if (
        lastProgrammaticTop !== null &&
        Math.abs(colEl.scrollTop - lastProgrammaticTop) > 8
      ) {
        userScrolled = true;
      }
    };
    colEl.addEventListener('scroll', handleUserScroll, { passive: true });

    const computeSafeScrollTop = (): number | null => {
      const colRect = colEl.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const colH = colEl.clientHeight || colRect.height;
      if (colH <= 0 || colRect.height <= 0) return null;

      const targetRelTop = colEl.scrollTop + (targetRect.top - colRect.top);
      const usableH = Math.max(40, colH - TOP_SAFE_PX - BOTTOM_SAFE_PX);
      const idealTopInCol =
        targetRect.height <= usableH
          ? TOP_SAFE_PX + Math.max(0, (usableH - targetRect.height) * 0.42)
          : TOP_SAFE_PX;

      let desiredTop = targetRelTop - idealTopInCol;
      const maxTopToShowStart = Math.max(0, targetRelTop - TOP_SAFE_PX);
      desiredTop = Math.min(desiredTop, maxTopToShowStart);
      const maxScrollTop = Math.max(0, colEl.scrollHeight - colH);
      return Math.max(0, Math.min(maxScrollTop, Math.round(desiredTop)));
    };

    const alignTargetVerse = (behavior: ScrollBehavior, forceIfClipped = false) => {
      if (cancelled || userScrolled) return;
      const colRect = colEl.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      if (forceIfClipped) {
        const isTopClipped = targetRect.top < colRect.top + TOP_SAFE_PX - 1;
        const isBottomClipped =
          targetRect.height <= colRect.height - TOP_SAFE_PX - BOTTOM_SAFE_PX &&
          targetRect.bottom > colRect.bottom - BOTTOM_SAFE_PX + 1;
        if (!isTopClipped && !isBottomClipped && lastProgrammaticTop !== null) {
          return;
        }
      }

      const desiredTop = computeSafeScrollTop();
      if (desiredTop === null) return;
      lastProgrammaticTop = desiredTop;
      lastProgrammaticAt = performance.now();
      if (behavior === 'smooth') {
        colEl.scrollTo({ top: desiredTop, behavior: 'smooth' });
      } else {
        colEl.scrollTop = desiredTop;
      }
      notifyTendrilsMove();
    };

    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        alignTargetVerse(useSmooth ? 'smooth' : 'auto', !matchesPending);
      });
    });

    const settleTimer1 = window.setTimeout(() => {
      alignTargetVerse('auto', true);
    }, 160);
    const settleTimer2 = window.setTimeout(() => {
      alignTargetVerse('auto', true);
    }, 520);

    let pulseTimer: number | null = null;
    if (matchesPending && pending?.pulse) {
      setPulsingVerse(effectiveActiveVerse);
      pulseTimer = window.setTimeout(() => setPulsingVerse(null), 1350);
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(settleTimer1);
      window.clearTimeout(settleTimer2);
      if (pulseTimer !== null) window.clearTimeout(pulseTimer);
      colEl.removeEventListener('scroll', handleUserScroll);
    };
  }, [
    activeChapterVerses.length,
    book.id,
    bookFallbackNotice,
    bookLoading,
    bookPartialNotice,
    chapter,
    effectiveActiveVerse,
    notifyTendrilsMove,
    resolvedMode,
    scrollAnim,
    translationId,
  ]);

  const cancelHorizontalSwipe = useCallback(() => {
    const s = swipeRef.current;
    if (!s.active && s.dragPx === 0) return;
    const hadDrag = s.dragPx !== 0;
    s.active = false;
    s.pointerId = null;
    s.axis = 'undecided';
    s.dragPx = 0;
    cancelSlideAnim();
    if (hadDrag) {
      applyTrackTransform(0);
      rollerPhysicsRef.current.visualChapterPos = chapter - 1;
      rollerPhysicsRef.current.targetChapterPos = chapter - 1;
      applyRollerCssVars(chapter - 1, performance.now());
      notifyTendrilsMove();
    }
  }, [applyRollerCssVars, applyTrackTransform, cancelSlideAnim, chapter, notifyTendrilsMove]);

  const triggerRollUpExit = useCallback((exitTo: 'back' | 'zoomOut' = 'back') => {
    if (isRollingOutRef.current) return;
    isRollingOutRef.current = true;

    cancelScrollAnimTimers();
    cancelHorizontalSwipe();
    stopRollerAnimation();
    setChapterPickerOpen(false);
    setPinchScale(1);
    setIsVerseFocus(false);
    setFocusVerseNum(null);
    zoomStateRef.current.verseFocus = false;
    zoomStateRef.current.focusVerse = null;
    setScrollAnim('rolling');

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rollDurationMs = prefersReducedMotion ? 50 : 400;

    if (!prefersReducedMotion) {
      runUnrollRollerSpin('rollup', rollDurationMs);
    }

    scrollAnimTimerRef.current = window.setTimeout(() => {
      scrollAnimTimerRef.current = 0;
      if (exitTo === 'zoomOut' && onZoomOutExit) {
        onZoomOutExit();
      } else {
        handleBackToScrolls();
      }
    }, rollDurationMs);
  }, [
    cancelHorizontalSwipe,
    cancelScrollAnimTimers,
    handleBackToScrolls,
    onZoomOutExit,
    runUnrollRollerSpin,
    stopRollerAnimation,
  ]);

  // Keyboard ArrowLeft / ArrowRight navigation between chapters, and Escape to roll up & close the active scroll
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
      if (e.key === 'Escape') {
        if (e.defaultPrevented || chapterPickerOpen) return;
        const hasHigherOverlay = Boolean(
          document.querySelector(
            '.rps-sheet, .fb-backdrop, .gt-layer, .ws-backdrop, .ij-overlay, .isv-overlay, .iss-backdrop, .sf-lightbox-backdrop, .bo-lightbox-backdrop'
          )
        );
        if (hasHigherOverlay) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        void hapticLight();
        triggerRollUpExit();
        return;
      }
      if (resolvedMode === 'read') {
        if (e.key === 'ArrowLeft' && chapter > 1) {
          e.preventDefault();
          animateSlideTo(-1, 250);
        } else if (e.key === 'ArrowRight' && chapter < totalChapters) {
          e.preventDefault();
          animateSlideTo(1, 250);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [animateSlideTo, chapter, chapterPickerOpen, resolvedMode, totalChapters, triggerRollUpExit]);

  const findClosestVerseToY = useCallback(
    (focalY: number): number | null => {
      const colEl = activeColumnRef.current;
      if (!colEl) {
        return activeChapterVerses[0]?.verse ?? effectiveActiveVerse ?? null;
      }
      const verseEls = Array.from(colEl.querySelectorAll<HTMLElement>('[data-verse-num]'));
      if (verseEls.length === 0) {
        return activeChapterVerses[0]?.verse ?? effectiveActiveVerse ?? null;
      }

      const colRect = colEl.getBoundingClientRect();
      let bestVerse: number | null = null;
      let bestDist = Infinity;

      for (const el of verseEls) {
        const num = Number(el.getAttribute('data-verse-num'));
        if (!Number.isFinite(num) || num <= 0) continue;
        const rect = el.getBoundingClientRect();
        const centerY = rect.top + rect.height * 0.5;
        let dist = Math.abs(centerY - focalY);
        if (focalY >= rect.top && focalY <= rect.bottom) {
          dist *= 0.15;
        }
        if (rect.bottom < colRect.top || rect.top > colRect.bottom) {
          dist += 1000;
        }
        if (dist < bestDist) {
          bestDist = dist;
          bestVerse = num;
        }
      }

      return bestVerse ?? activeChapterVerses[0]?.verse ?? effectiveActiveVerse ?? null;
    },
    [activeChapterVerses, effectiveActiveVerse],
  );

  const stepZoomIn = useCallback(
    (focalY: number): boolean => {
      if (isRollingOutRef.current) return false;
      const cur = zoomStateRef.current;

      // Step A: framed -> expanded
      if (cur.mode === 'framed') {
        setChapterPickerOpen(false);
        setIsVerseFocus(false);
        setFocusVerseNum(null);
        cur.verseFocus = false;
        cur.focusVerse = null;
        pinchRef.current.focusedVerse = null;
        applyZoomMode('expanded');
        void hapticLight();
        return true;
      }

      if (resolvedModeRef.current === 'overview') {
        return false;
      }

      // Step B: expanded -> verse-focus (select verse closest to focalY + golden pulse)
      if (!cur.verseFocus) {
        const targetVerse = findClosestVerseToY(focalY) ?? effectiveActiveVerse;
        internalVerseSelectRef.current = targetVerse;
        onSelectVerse(targetVerse);
        setIsVerseFocus(true);
        setFocusVerseNum(targetVerse);
        setPulsingVerse(targetVerse);
        cur.verseFocus = true;
        cur.focusVerse = targetVerse;
        pinchRef.current.focusedVerse = targetVerse;
        void hapticSelection();
        return true;
      }

      // Step C: verse-focus -> Open ReverseProvenanceSheet on that exact closest verse,
      // keeping zoomMode = 'expanded' underneath
      const targetVerse =
        pinchRef.current.focusedVerse ??
        cur.focusVerse ??
        findClosestVerseToY(focalY) ??
        effectiveActiveVerse;
      setIsVerseFocus(false);
      setFocusVerseNum(null);
      cur.verseFocus = false;
      cur.focusVerse = null;
      pinchRef.current.focusedVerse = null;
      pinchRef.current.openedProvenance = true;
      void hapticLight();
      openProvenance(targetVerse);
      return true;
    },
    [applyZoomMode, effectiveActiveVerse, findClosestVerseToY, onSelectVerse, openProvenance],
  );

  const stepZoomOut = useCallback((): boolean => {
    if (isRollingOutRef.current) return false;
    const cur = zoomStateRef.current;

    // From expanded / verse-focus -> framed
    if (cur.mode === 'expanded') {
      setIsVerseFocus(false);
      setFocusVerseNum(null);
      cur.verseFocus = false;
      cur.focusVerse = null;
      pinchRef.current.focusedVerse = null;
      applyZoomMode('framed');
      void hapticLight();
      return true;
    }

    // From framed -> Roll-Up -> Stage 1 ('exploded'), regardless of where the
    // reader was opened from (codex / source jumps only affect the Back button)
    pinchRef.current.rolledOut = true;
    void hapticLight();
    triggerRollUpExit('zoomOut');
    return true;
  }, [applyZoomMode, triggerRollUpExit]);

  // Two-finger pinch & trackpad Ctrl+wheel continuous zoom ladder
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const getTouchMetrics = (t1: Touch, t2: Touch) => ({
      dist: Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY),
      focalX: (t1.clientX + t2.clientX) * 0.5,
      focalY: (t1.clientY + t2.clientY) * 0.5,
    });

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        if (isRollingOutRef.current) return;
        cancelHorizontalSwipe();
        suppressClickUntilRef.current = performance.now() + 500;
        const { dist, focalX, focalY } = getTouchMetrics(e.touches[0], e.touches[1]);
        const p = pinchRef.current;
        p.active = dist > 8;
        p.hadPinchInGesture = true;
        p.startDist = dist;
        p.focalX = focalX;
        p.focalY = focalY;
        p.rolledOut = false;
        p.openedProvenance = false;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length < 2) return;
      cancelHorizontalSwipe();
      suppressClickUntilRef.current = performance.now() + 500;
      if (isRollingOutRef.current) return;

      if (e.cancelable) e.preventDefault();

      const { dist, focalX, focalY } = getTouchMetrics(e.touches[0], e.touches[1]);
      const p = pinchRef.current;
      p.focalX = focalX;
      p.focalY = focalY;

      if (!p.active) {
        if (dist > 8) {
          p.active = true;
          p.hadPinchInGesture = true;
          p.startDist = dist;
          p.rolledOut = false;
          p.openedProvenance = false;
        }
        return;
      }

      if (p.rolledOut || p.openedProvenance) return;

      const now = performance.now();
      if (now < p.detentUntil) {
        // Reset startDist continuously during the ~380ms step detent so one quick pinch steps one level cleanly
        p.startDist = dist;
        setPinchScale(1);
        return;
      }

      const ratio = dist / Math.max(1, p.startDist);
      const cur = zoomStateRef.current;

      if (ratio > 1.03) {
        const previewMax = cur.mode === 'framed' ? 1.15 : 1.1;
        const previewScale = Math.min(previewMax, 1 + (ratio - 1) * 0.42);
        setPinchScale(previewScale);

        const zoomInThreshold = cur.mode === 'expanded' && cur.verseFocus ? 1.18 : 1.16;
        if (ratio >= zoomInThreshold) {
          const transitioned = stepZoomIn(focalY);
          if (transitioned) {
            p.startDist = dist;
            p.detentUntil = now + 380;
            setPinchScale(1);
            if (p.openedProvenance) {
              p.active = false;
            }
          }
        }
      } else if (ratio < 0.97) {
        const minScale = cur.mode === 'framed' ? 0.74 : 0.84;
        setPinchScale(Math.max(minScale, Math.min(1, ratio)));

        const zoomOutThreshold = cur.mode === 'framed' ? 0.78 : 0.84;
        if (ratio <= zoomOutThreshold) {
          const transitioned = stepZoomOut();
          if (transitioned) {
            p.startDist = dist;
            p.detentUntil = now + 380;
            setPinchScale(1);
            if (p.rolledOut) {
              p.active = false;
            }
          }
        }
      } else {
        setPinchScale(1);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const p = pinchRef.current;
      if (e.touches.length < 2) {
        if (p.active || p.hadPinchInGesture) {
          suppressClickUntilRef.current = performance.now() + 450;
        }
        p.active = false;
        p.startDist = 0;
        p.detentUntil = 0;
        p.openedProvenance = false;
        setPinchScale(1);
      }
      if (e.touches.length === 0) {
        p.hadPinchInGesture = false;
      }
    };

    const handlePinchWheel = (e: globalThis.WheelEvent) => {
      if (!e.ctrlKey) return;
      if (e.cancelable) e.preventDefault();
      if (isRollingOutRef.current) return;

      const p = pinchRef.current;
      if (p.wheelResetTimer) {
        window.clearTimeout(p.wheelResetTimer);
        p.wheelResetTimer = 0;
      }

      const now = performance.now();
      if (now < p.detentUntil) {
        p.wheelAccum = 0;
        setPinchScale(1);
        p.wheelResetTimer = window.setTimeout(() => {
          p.wheelAccum = 0;
          p.wheelResetTimer = 0;
          setPinchScale(1);
        }, 280);
        return;
      }

      p.wheelAccum = Math.max(-140, Math.min(140, p.wheelAccum + e.deltaY));
      const ZOOM_IN_STEP = -65;
      const ZOOM_OUT_STEP = 75;

      if (p.wheelAccum < -8) {
        const frac = Math.min(1, -p.wheelAccum / Math.abs(ZOOM_IN_STEP));
        setPinchScale(1 + frac * 0.12);
      } else if (p.wheelAccum > 8) {
        const frac = Math.min(1, p.wheelAccum / ZOOM_OUT_STEP);
        setPinchScale(1 - frac * 0.22);
      } else {
        setPinchScale(1);
      }

      if (p.wheelAccum <= ZOOM_IN_STEP) {
        p.wheelAccum = 0;
        p.detentUntil = now + 380;
        setPinchScale(1);
        stepZoomIn(e.clientY);
      } else if (p.wheelAccum >= ZOOM_OUT_STEP) {
        p.wheelAccum = 0;
        p.detentUntil = now + 380;
        setPinchScale(1);
        stepZoomOut();
      }

      p.wheelResetTimer = window.setTimeout(() => {
        p.wheelAccum = 0;
        p.wheelResetTimer = 0;
        setPinchScale(1);
      }, 280);
    };

    stageEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    stageEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    stageEl.addEventListener('touchend', handleTouchEnd, { passive: true });
    stageEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    stageEl.addEventListener('wheel', handlePinchWheel, { passive: false });

    return () => {
      if (pinchRef.current.wheelResetTimer) {
        window.clearTimeout(pinchRef.current.wheelResetTimer);
        pinchRef.current.wheelResetTimer = 0;
      }
      stageEl.removeEventListener('touchstart', handleTouchStart);
      stageEl.removeEventListener('touchmove', handleTouchMove);
      stageEl.removeEventListener('touchend', handleTouchEnd);
      stageEl.removeEventListener('touchcancel', handleTouchEnd);
      stageEl.removeEventListener('wheel', handlePinchWheel);
    };
  }, [cancelHorizontalSwipe, stepZoomIn, stepZoomOut]);

  // Pointer-based horizontal swipe with strict vertical-scroll axis lock & multi-touch guard
  const handleViewportPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isRollingOutRef.current) return;
      activePointersRef.current.add(e.pointerId);
      if (activePointersRef.current.size >= 2 || pinchRef.current.active) {
        suppressClickUntilRef.current = performance.now() + 500;
        cancelHorizontalSwipe();
        return;
      }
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
    },
    [cancelHorizontalSwipe],
  );

  const handleViewportPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (activePointersRef.current.size >= 2 || pinchRef.current.active || isRollingOutRef.current) {
        cancelHorizontalSwipe();
        return;
      }
      const s = swipeRef.current;
      if (!s.active || s.pointerId !== e.pointerId) return;

      const rotDeg = getActiveScreenRotation();
      const { dx, dy } = toRotatedDelta(e.clientX - s.startX, e.clientY - s.startY, rotDeg);
      const curScrollTop = activeColumnRef.current?.scrollTop ?? 0;
      const scrollDelta = Math.abs(curScrollTop - s.startScrollTop);

      if (s.axis === 'vertical') return;

      if (s.axis === 'undecided') {
        if (scrollDelta > 2) {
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
      cancelHorizontalSwipe,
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
      activePointersRef.current.delete(e.pointerId);
      if (pinchRef.current.active || pinchRef.current.hadPinchInGesture) {
        suppressClickUntilRef.current = performance.now() + 450;
      }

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

  // Mouse/trackpad horizontal chapter swipes (without altering menus or zoom on vertical scroll)
  const handleViewportWheel = useCallback(
    (e: WheelEvent<HTMLDivElement>) => {
      if (e.ctrlKey || isRollingOutRef.current) return;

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
      openProvenance(effectiveActiveVerse);
    },
    [effectiveActiveVerse, openProvenance],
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

  const handleOverviewReadBook = useCallback(
    (targetChapter = 1, targetVerse = 1) => {
      if (isRollingOutRef.current) return;
      void hapticLight();
      const clampedCh = Math.max(1, Math.min(totalChapters, targetChapter));
      const clampedV = Math.max(1, targetVerse);
      if (clampedCh !== chapter) {
        onChangeChapter(clampedCh);
      }
      if (clampedV > 1) {
        internalVerseSelectRef.current = null;
        onSelectVerse(clampedV);
      } else if (clampedCh === chapter && activeVerse !== 1) {
        onSelectVerse(1);
      }
      applyMode('read');
    },
    [activeVerse, applyMode, chapter, onChangeChapter, onSelectVerse, totalChapters],
  );

  const selectedTrans =
    (translationId || 'esv').toLowerCase() === 'web'
      ? 'web'
      : (translationId || 'esv').toLowerCase() === 'bsb'
        ? 'bsb'
        : 'esv';
  const chapterNumbers = useMemo(
    () => Array.from({ length: totalChapters }, (_, i) => i + 1),
    [totalChapters],
  );

  return (
    <section
      ref={stageRef}
      className="floating-scroll-stage scroll-reader-shell"
      aria-label={
        resolvedMode === 'overview'
          ? `${book.name} Overview & Sources Scroll`
          : `${book.name} Chapter ${chapter} Floating Scroll Reader`
      }
      data-testid="floating-scroll-reader"
      data-book-id={book.id}
      data-chapter={chapter}
      data-active-verse={effectiveActiveVerse}
      data-scroll-anim={scrollAnim}
      data-scroll-zoom={effectiveScrollZoom}
      data-scroll-mode={resolvedMode}
    >
      {/* Top Floating Light-Glass Bar */}
      <header ref={topBarRef} className="scroll-top-bar">
        <div className="scroll-top-row">
          <button
            type="button"
            className="scroll-back-btn"
            data-testid="scroll-back-btn"
            onClick={() => {
              if (isRollingOutRef.current) return;
              void hapticLight();
              triggerRollUpExit();
            }}
            aria-label={`Back to ${backLabel}`}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span className="scroll-back-label">{backLabel}</span>
            <span className="scroll-back-label-compact" aria-hidden="true">
              Back
            </span>
          </button>

          {resolvedMode === 'overview' ? (
            <div
              className="scroll-book-picker-btn scroll-book-picker-btn--overview"
              data-testid="scroll-overview-header-title"
              aria-label={`${book.name} overview`}
            >
              <span className="scroll-book-order">#{book.order}</span>
              <span className="scroll-book-sep" aria-hidden="true">
                ·
              </span>
              <span className="scroll-book-title">{book.name}</span>
            </div>
          ) : (
            <button
              type="button"
              className={`scroll-book-picker-btn ${
                totalChapters > 1 ? 'scroll-book-picker-btn--interactive' : ''
              }`}
              data-testid="scroll-chapter-picker-btn"
              onClick={() => {
                if (totalChapters <= 1) return;
                void hapticSelection();
                setChapterPickerOpen((prev) => !prev);
              }}
              aria-expanded={totalChapters > 1 ? chapterPickerOpen : undefined}
              aria-haspopup={totalChapters > 1 ? 'listbox' : undefined}
              aria-label={
                totalChapters > 1
                  ? `${book.name} Chapter ${chapter}, tap to choose chapter`
                  : `${book.name} Chapter ${chapter}`
              }
            >
              <span className="scroll-book-title">{book.name}</span>
              <span className="scroll-book-chapter-num">{chapter}</span>
              {totalChapters > 1 && (
                <ChevronDown
                  size={13}
                  className={`scroll-book-picker-caret ${
                    chapterPickerOpen ? 'scroll-book-picker-caret--open' : ''
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>
          )}

          <div className="scroll-top-right">
            {resolvedMode === 'overview' ? (
              <button
                type="button"
                className="scroll-top-read-btn"
                data-testid="scroll-top-read-btn"
                onClick={() => {
                  if (isRollingOutRef.current) return;
                  void hapticSelection();
                  applyMode('read');
                }}
                aria-label={`Read ${book.name}`}
              >
                <span>Read</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="scroll-overview-toggle-btn"
                  data-testid="scroll-overview-toggle"
                  onClick={() => {
                    if (isRollingOutRef.current) return;
                    void hapticSelection();
                    applyMode('overview');
                  }}
                  aria-label="Book overview & sources"
                  title="Book overview & sources"
                >
                  <Info size={14} aria-hidden="true" />
                  <span className="scroll-overview-toggle-label">Info</span>
                </button>

                <div className="scroll-translation-toggle" role="group" aria-label="Bible Translation">
                  <button
                    type="button"
                    className={`scroll-trans-btn ${
                      selectedTrans === 'esv' ? 'scroll-trans-btn--active' : ''
                    }`}
                    data-testid="trans-btn-esv"
                    onClick={() => {
                      if (selectedTrans !== 'esv') {
                        void hapticSelection();
                        onChangeTranslation('esv');
                      }
                    }}
                    aria-pressed={selectedTrans === 'esv'}
                  >
                    ESV
                  </button>
                  <span className="scroll-trans-sep" aria-hidden="true">
                    |
                  </span>
                  <button
                    type="button"
                    className={`scroll-trans-btn ${
                      selectedTrans === 'bsb' ? 'scroll-trans-btn--active' : ''
                    }`}
                    data-testid="trans-btn-bsb"
                    onClick={() => {
                      if (selectedTrans !== 'bsb') {
                        void hapticSelection();
                        onChangeTranslation('bsb');
                      }
                    }}
                    aria-pressed={selectedTrans === 'bsb'}
                  >
                    BSB
                  </button>
                  <span className="scroll-trans-sep" aria-hidden="true">
                    |
                  </span>
                  <button
                    type="button"
                    className={`scroll-trans-btn ${
                      selectedTrans === 'web' ? 'scroll-trans-btn--active' : ''
                    }`}
                    data-testid="trans-btn-web"
                    onClick={() => {
                      if (selectedTrans !== 'web') {
                        void hapticSelection();
                        onChangeTranslation('web');
                      }
                    }}
                    aria-pressed={selectedTrans === 'web'}
                  >
                    WEB
                  </button>
                </div>
              </>
            )}

            {onClickWord && (
              <button
                type="button"
                className="scroll-search-icon-btn"
                data-testid="scroll-search-btn"
                onClick={() => {
                  void hapticSelection();
                  onClickWord({});
                }}
                aria-label="Search across 66 books"
                title="Search across 66 books"
              >
                <Search size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Tap-to-open Chapter Picker Popover */}
        {resolvedMode === 'read' && chapterPickerOpen && totalChapters > 1 && (
          <div
            className="scroll-chapter-picker no-scrollbar"
            data-testid="scroll-chapter-picker"
            role="listbox"
            aria-label={`${book.name} chapters`}
          >
            {chapterNumbers.map((chNum) => {
              const isActiveCh = chNum === chapter;
              return (
                <button
                  key={chNum}
                  ref={isActiveCh ? activeChapterBtnRef : null}
                  type="button"
                  role="option"
                  aria-selected={isActiveCh}
                  className={`scroll-chapter-picker-item ${
                    isActiveCh ? 'scroll-chapter-picker-item--active' : ''
                  }`}
                  onClick={() => {
                    setChapterPickerOpen(false);
                    if (chNum !== chapter) {
                      void hapticSelection();
                      onChangeChapter(chNum);
                    }
                  }}
                >
                  {chNum}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Center-Opening Chiasm Scroll Viewport */}
      <div className="scroll-stage-center">
        <div
          key={book.id}
          className={`scroll-assembly ${
            scrollAnim === 'unrolling'
              ? 'scroll-assembly--unfurling'
              : scrollAnim === 'rolling'
                ? 'scroll-assembly--rolling'
                : 'scroll-assembly--open'
          }`}
          data-pinch-scale={pinchScale !== 1 ? pinchScale.toFixed(3) : undefined}
          style={
            scrollAnim !== 'open'
              ? undefined
              : pinchScale !== 1
                ? {
                    transform: `scale(${pinchScale.toFixed(3)})`,
                    transition: 'none',
                  }
                : {
                    transform: 'scale(1)',
                    transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }
          }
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

            {resolvedMode === 'overview' ? (
              <div
                className="scroll-chapter-track-viewport scroll-overview-viewport"
                data-testid="scroll-overview-viewport"
              >
                <article
                  ref={overviewColumnRef}
                  className="scroll-chapter-column scroll-overview-column no-scrollbar"
                  data-testid="scroll-overview-column"
                >
                  <div className="scroll-chapter-sheet">
                    <ScrollSheetOverlay
                      chapterNumber={1}
                      hasPrevChapter={false}
                      hasNextChapter={false}
                    />
                    <div className="scroll-chapter-inner scroll-chapter-inner--overview">
                      <ScrollOverviewFolio
                        book={book}
                        manuscriptsById={resolvedManuscriptsById}
                        onReadBook={handleOverviewReadBook}
                        onInspectSource={onInspectSource}
                        onInspectTradition={onInspectTradition}
                      />
                    </div>
                  </div>
                </article>
              </div>
            ) : (
              <>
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
                                      {book.name} · Chapter {slotCh}
                                    </span>
                                    <span className="scroll-page-range">
                                      {slotVerses.length}{' '}
                                      {slotVerses.length === 1 ? 'verse' : 'verses'}
                                    </span>
                                  </div>

                                  {isCurrentSlot && (bookFallbackNotice || bookPartialNotice) && (
                                    <div
                                      className="scroll-translation-notice"
                                      role="status"
                                      data-testid="scroll-translation-notice"
                                    >
                                      {bookFallbackNotice || bookPartialNotice}
                                    </div>
                                  )}

                                  <div className="scroll-verses-list">
                                    {slotVerses.map((v, vIdx) => {
                                      const isActive =
                                        isCurrentSlot && effectiveActiveVerse === v.verse;
                                      const isPulsing = isCurrentSlot && pulsingVerse === v.verse;
                                      const isFocusVerse =
                                        effectiveScrollZoom === 'verse-focus' && isActive;

                                      const showHorizontalKollemaSeam =
                                        slotVerses.length > 8 &&
                                        vIdx > 0 &&
                                        vIdx % KOLLEMA_SECTION_INTERVAL === 0 &&
                                        slotVerses.length - vIdx >= 2;

                                      const triggerVerseProvenance = () => {
                                        if (isRollingOutRef.current) return;
                                        const now = performance.now();
                                        internalVerseSelectRef.current = v.verse;
                                        onSelectVerse(v.verse);
                                        lastTapRef.current = { verse: 0, time: 0 };
                                        if (now - lastProvenanceOpenAtRef.current > 220) {
                                          lastProvenanceOpenAtRef.current = now;
                                          void hapticLight();
                                          openProvenance(v.verse);
                                        }
                                      };

                                      const handleVerseTap = () => {
                                        if (!isCurrentSlot || isRollingOutRef.current) return;
                                        const now = performance.now();
                                        if (
                                          now < suppressClickUntilRef.current ||
                                          pinchRef.current.active
                                        ) {
                                          return;
                                        }
                                        const isDoubleTap =
                                          lastTapRef.current.verse === v.verse &&
                                          now - lastTapRef.current.time <= 340;

                                        if (isDoubleTap) {
                                          triggerVerseProvenance();
                                          return;
                                        }

                                        lastTapRef.current = { verse: v.verse, time: now };
                                        if (zoomStateRef.current.verseFocus) {
                                          setIsVerseFocus(false);
                                          setFocusVerseNum(null);
                                          zoomStateRef.current.verseFocus = false;
                                          zoomStateRef.current.focusVerse = null;
                                          pinchRef.current.focusedVerse = null;
                                        }
                                        if (effectiveActiveVerse !== v.verse) {
                                          void hapticSelection();
                                        }
                                        internalVerseSelectRef.current = v.verse;
                                        onSelectVerse(v.verse);
                                      };

                                      const handleVerseDoubleClick = () => {
                                        if (!isCurrentSlot || isRollingOutRef.current) return;
                                        if (
                                          performance.now() < suppressClickUntilRef.current ||
                                          pinchRef.current.active
                                        ) {
                                          return;
                                        }
                                        triggerVerseProvenance();
                                      };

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
                                            data-testid={
                                              isCurrentSlot ? `scroll-verse-${v.verse}` : undefined
                                            }
                                            data-tour={
                                              isCurrentSlot && isActive
                                                ? 'scroll-reader-verse'
                                                : undefined
                                            }
                                            data-verse-num={isCurrentSlot ? v.verse : undefined}
                                            data-verse-number={v.verse}
                                            data-active={isActive ? 'true' : 'false'}
                                            role={isCurrentSlot ? 'button' : undefined}
                                            tabIndex={isCurrentSlot ? 0 : undefined}
                                            aria-pressed={isCurrentSlot ? isActive : undefined}
                                            className={`scroll-verse-block ${
                                              isActive ? 'scroll-verse-block--active is-active' : ''
                                            } ${isPulsing ? 'scroll-verse-block--pulse' : ''} ${
                                              isFocusVerse ? 'scroll-verse-block--focus' : ''
                                            }`}
                                            onClick={handleVerseTap}
                                            onDoubleClick={handleVerseDoubleClick}
                                            onKeyDown={(e) => {
                                              if (!isCurrentSlot) return;
                                              if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                handleVerseTap();
                                              }
                                            }}
                                          >
                                            <div className="scroll-verse-text">
                                              <span className="scroll-verse-num">{v.verse}</span>
                                              {v.text}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>

                                  {isCurrentSlot && activeTranslation === 'esv' && bookCopyright && (
                                    <p
                                      className="scroll-esv-copyright"
                                      data-testid="scroll-esv-copyright"
                                    >
                                      {bookCopyright}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>

                    {/* Quiet Borderless Parchment Footer */}
                    {totalChapters > 1 && (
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

                        <span className="scroll-footer-chapter-pos">
                          {chapter} / {totalChapters}
                        </span>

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
                    )}
                  </>
                )}
              </>
            )}
          </div>

          {/* Right Wooden/Brass Roller (Umbilicus) with Rotating Top & Bottom Spirals */}
          <ScrollRoller side="right" />
        </div>
      </div>

      {/* Glowing SVG Cubic Bezier Verse Light Tendrils (Read mode only) */}
      {resolvedMode === 'read' && (
        <VerseTendrilsOverlay
          tendrils={tendrils}
          containerRef={stageRef}
          scrollWindowRef={scrollWindowRef}
          scrollPagerRef={trackViewportRef}
          dockRef={dockRef}
          activeVerseEl={activeVerseEl}
          activeVerseKey={`${book.id}:${chapter}:${effectiveActiveVerse}`}
          isUnfurling={scrollAnim !== 'open' || pinchScale < 0.96}
        />
      )}

      {/* Calm Floating Bottom Pill Dock */}
      <div className="scroll-dock-wrap">
        {resolvedMode === 'overview' ? (
          <button
            type="button"
            className="scroll-provenance-dock scroll-overview-read-dock"
            data-testid="scroll-read-cta"
            onClick={() => {
              if (isRollingOutRef.current) return;
              void hapticLight();
              applyMode('read');
            }}
            aria-label={`Read ${book.name}`}
          >
            <BookOpen size={14} className="scroll-overview-dock-icon" aria-hidden="true" />
            <span className="scroll-dock-ref">Read {book.name}</span>
            <ArrowRight size={14} className="scroll-overview-dock-arrow" aria-hidden="true" />
          </button>
        ) : (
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
            aria-label={`Double-tap a verse, swipe up, or tap to view sources for ${book.name} ${chapter}:${effectiveActiveVerse}`}
          >
            <ChevronUp size={14} className="scroll-dock-chevron" aria-hidden="true" />
            <span className="scroll-dock-ref">
              {book.name} {chapter}:{effectiveActiveVerse}
            </span>
            <span className="scroll-dock-sep" aria-hidden="true">
              ·
            </span>
            <span className="scroll-dock-cta-label">View Sources</span>
          </div>
        )}
      </div>
    </section>
  );
}
