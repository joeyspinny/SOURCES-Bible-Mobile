import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, Share2, Sparkles, Volume2, X } from 'lucide-react';
import type {
  ChallengeContext,
  DailyFlightSpec,
  DailyPuzzleBundle,
  UnifiedAct2ModeB,
  UnifiedAct2ModeC,
  UnifiedDailyRun,
  UnifiedHuntItem,
  UnifiedStripCrop,
} from '../types/dailyGames';
import type { WordSearchQuery } from '../types/mobile';
import { assetUrl } from '../utils/assetUrl';
import { FALLBACK_UNIFIED_RUNS } from '../utils/dailyGamesApi';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { DailyShareModal, type UnifiedDailyRunSharePayload } from './DailyShareModal';
import '../styles/dailyGames.css';

export interface UnifiedDailyRunGameProps {
  bundle: DailyPuzzleBundle | null;
  day: string;
  loading?: boolean;
  error?: string | null;
  challenge?: ChallengeContext | null;
  flightActive: boolean;
  onStartFlight: (spec: Omit<DailyFlightSpec, 'active'>) => void;
  onSkipFlight: () => void;
  onClose: () => void;
  onCompleteRun?: (payload: {
    day: string;
    runId: string;
    runNumber: number;
    score: number;
    streak: number;
    completedRunIds: string[];
  }) => void;
  onExploreConcordance: (query: WordSearchQuery) => void;
  buildShareUrl: (params: ChallengeContext) => string;
}

type RunViewId = 'act1' | 'act2' | 'act3' | 'act4a' | 'act4b' | 'summary';
type HuntViewKey = 'act1' | 'act4a' | 'act4b';

interface UserBox {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

interface HuntResult {
  status: 'scored' | 'miss' | 'skipped';
  tier: 'Exact Hit' | 'Close' | 'Nearby' | 'Off Target' | 'Revealed';
  accuracyPts: number;
  speedPts: number;
  totalPts: number;
  maxAcc: number;
  maxSpeed: number;
  maxTotal: number;
  hintUsed: boolean;
  elapsedSec: number;
  accPct: number;
  speedPct: number;
}

interface HuntState {
  phase: 'play' | 'reveal';
  userBox: UserBox | null;
  hintUsed: boolean;
  result: HuntResult | null;
  elapsedMs: number;
  whizSeen: boolean;
}

interface Act2State {
  mode: 'modeC' | 'modeB';
  selectedTileId: string | null;
  activeSlotId: string | null;
  placements: Record<string, string>;
  selectedIds: string[];
  correctCount: number;
  solved: boolean;
  score: number;
}

interface Act3State {
  pickedOptionId: string | null;
  isCorrect: boolean;
  solved: boolean;
  score: number;
}

interface RunState {
  currentView: RunViewId;
  act1: HuntState;
  act2: Act2State;
  act3: Act3State;
  act4a: HuntState;
  act4b: HuntState;
  completed: boolean;
}

interface CameraState {
  zoom: number;
  panX: number;
  panY: number;
}

interface StageMetrics {
  stageW: number;
  stageH: number;
  imgW: number;
  imgH: number;
  baseScale: number;
  scale: number;
  drawW: number;
  drawH: number;
  originX: number;
  originY: number;
}

type DragSession =
  | {
      mode: 'pinch';
      maxPointers: number;
      startDist: number;
      startZoom: number;
      normMid: { u: number; v: number };
    }
  | {
      mode: 'pan-or-tap' | 'pan' | 'drag-box' | 'drag-grip';
      maxPointers: number;
      pointerId: number;
      pointerType: string;
      startX: number;
      startY: number;
      lastX: number;
      lastY: number;
      grabOffsetX: number;
      grabOffsetY: number;
    };

interface ZoomModalData {
  title: string;
  imageUrl: string;
  width: number;
  height: number;
  box: { x: number; y: number; w: number; h: number };
  originalForm: string;
  translit: string;
  date: string;
  provenance?: string;
}

const HOWTO_STORAGE_KEY = 'unified_daily_run_howto_seen_v1';
const STREAK_STORAGE_KEY = 'unified_daily_run_streak_v2';
const MIN_ZOOM = 0.9;
const MAX_ZOOM = 4.5;
const ACT2_SCORE_TABLE = [0, 40, 110, 200] as const;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function hasSeenHowTo(): boolean {
  try {
    return window.localStorage.getItem(HOWTO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markHowToSeen(): void {
  try {
    window.localStorage.setItem(HOWTO_STORAGE_KEY, '1');
  } catch {
    // Ignore storage write errors
  }
}

function loadPersistedStreak(): { completedRuns: string[]; streak: number } {
  try {
    const raw = window.localStorage.getItem(STREAK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { completedRuns?: unknown; streak?: unknown };
      return {
        completedRuns: Array.isArray(parsed.completedRuns)
          ? parsed.completedRuns.filter((x): x is string => typeof x === 'string')
          : [],
        streak: typeof parsed.streak === 'number' && Number.isFinite(parsed.streak) ? parsed.streak : 0,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { completedRuns: [], streak: 0 };
}

function savePersistedStreak(completedRuns: string[], streak: number): void {
  try {
    window.localStorage.setItem(
      STREAK_STORAGE_KEY,
      JSON.stringify({ completedRuns, streak }),
    );
  } catch {
    // Ignore storage write errors
  }
}

function createDefaultHuntState(): HuntState {
  return {
    phase: 'play',
    userBox: null,
    hintUsed: false,
    result: null,
    elapsedMs: 0,
    whizSeen: false,
  };
}

function createDefaultRunState(run: UnifiedDailyRun, completedRuns: string[]): RunState {
  return {
    currentView: 'act1',
    act1: createDefaultHuntState(),
    act2: {
      mode: run.act2Mode || run.act2?.mode || 'modeB',
      selectedTileId: null,
      activeSlotId: null,
      placements: {},
      selectedIds: [],
      correctCount: 0,
      solved: false,
      score: 0,
    },
    act3: {
      pickedOptionId: null,
      isCorrect: false,
      solved: false,
      score: 0,
    },
    act4a: createDefaultHuntState(),
    act4b: createDefaultHuntState(),
    completed: completedRuns.includes(run.id),
  };
}

function computeRunScore(rs: RunState): number {
  const s1 = rs.act1.result ? rs.act1.result.totalPts : 0;
  const s2 = rs.act2.solved ? rs.act2.score : 0;
  const s3 = rs.act3.solved ? rs.act3.score : 0;
  const s4a = rs.act4a.result ? rs.act4a.result.totalPts : 0;
  const s4b = rs.act4b.result ? rs.act4b.result.totalPts : 0;
  return s1 + s2 + s3 + s4a + s4b;
}

function getRankTitle(score: number): string {
  if (score >= 900) return 'Master Paleographer';
  if (score >= 760) return 'Senior Archivist';
  if (score >= 580) return 'Scriptorium Scribe';
  if (score >= 350) return 'Manuscript Reader';
  return 'Apprentice Scribe';
}

function shortManuscript(title: string): string {
  if (!title) return '';
  if (title.includes('Isaiah')) return 'Great Isaiah Scroll (1QIsaᵃ)';
  if (title.includes('Leningrad')) return 'Leningrad Codex';
  if (title.includes('Papyrus 66') || title.includes('P66')) return 'Papyrus 66';
  if (title.includes('Bezae')) return 'Codex Bezae';
  if (title.includes('Papyrus 46') || title.includes('P46')) return 'Papyrus 46';
  if (title.includes('Sinaiticus')) return 'Codex Sinaiticus';
  return title;
}

function intersectionArea(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  return x2 <= x1 || y2 <= y1 ? 0 : (x2 - x1) * (y2 - y1);
}

function scoreHunt(
  item: UnifiedHuntItem,
  userBox: UserBox | null,
  elapsedMs: number,
  hintUsed: boolean,
  maxAcc: number,
  maxSpeed: number,
  isSkipped: boolean,
): HuntResult {
  const elapsedSec = Math.max(0, elapsedMs / 1000);
  if (isSkipped || !userBox) {
    return {
      status: 'skipped',
      tier: 'Revealed',
      accuracyPts: 0,
      speedPts: 0,
      totalPts: 0,
      maxAcc,
      maxSpeed,
      maxTotal: maxAcc + maxSpeed,
      hintUsed,
      elapsedSec,
      accPct: 0,
      speedPct: 0,
    };
  }

  const padW = (item.targetBoxSize.w - item.bbox.w) / 2;
  const padH = (item.targetBoxSize.h - item.bbox.h) / 2;
  const gPad = {
    x: item.bbox.x - padW,
    y: item.bbox.y - padH,
    w: item.targetBoxSize.w,
    h: item.targetBoxSize.h,
  };
  const uRect = {
    x: userBox.cx - userBox.w / 2,
    y: userBox.cy - userBox.h / 2,
    w: userBox.w,
    h: userBox.h,
  };

  const bboxArea = Math.max(1e-9, item.bbox.w * item.bbox.h);
  const coverage = intersectionArea(uRect, item.bbox) / bboxArea;
  const interPad = intersectionArea(uRect, gPad);
  const unionPad = uRect.w * uRect.h + gPad.w * gPad.h - interPad;
  const iou = unionPad > 0 ? interPad / unionPad : 0;

  const uCx = uRect.x + uRect.w / 2;
  const uCy = uRect.y + uRect.h / 2;
  const bCx = item.bbox.x + item.bbox.w / 2;
  const bCy = item.bbox.y + item.bbox.h / 2;
  const centerDist = Math.hypot(uCx - bCx, uCy - bCy);
  const wordDiag = Math.max(1e-6, Math.hypot(item.bbox.w, item.bbox.h));
  const distRatio = centerDist / wordDiag;

  let tier: HuntResult['tier'] = 'Off Target';
  let accRatio = 0;

  if (iou >= 0.62 || (coverage >= 0.8 && centerDist <= 0.18 * wordDiag)) {
    tier = 'Exact Hit';
    const s = clamp(
      Math.max((iou - 0.62) / 0.28, (coverage - 0.8) / 0.2, (0.18 - distRatio) / 0.18),
      0,
      1,
    );
    accRatio = 0.9 + 0.1 * s;
  } else if (iou >= 0.36 || coverage >= 0.52) {
    tier = 'Close';
    const s = clamp(Math.max((iou - 0.36) / 0.26, (coverage - 0.52) / 0.28), 0, 1);
    accRatio = 0.6 + 0.29 * s;
  } else if (iou >= 0.16 || coverage >= 0.24) {
    tier = 'Nearby';
    const s = clamp(Math.max((iou - 0.16) / 0.2, (coverage - 0.24) / 0.28), 0, 1);
    accRatio = 0.25 + 0.34 * s;
  } else {
    tier = 'Off Target';
    accRatio = clamp(0.24 * Math.max(iou / 0.16, Math.max(0, 1 - (distRatio - 1.0) / 2.2)), 0, 0.24);
  }

  if (hintUsed) {
    accRatio = Math.min(accRatio, 0.75);
  }

  const accuracyPts = Math.round(maxAcc * accRatio);
  const speedPts =
    accuracyPts === 0
      ? 0
      : elapsedSec >= 30
        ? 0
        : Math.round(maxSpeed * (1 - clamp((elapsedSec - 6) / 22, 0, 1)));

  return {
    status: accuracyPts > 0 ? 'scored' : 'miss',
    tier,
    accuracyPts,
    speedPts,
    totalPts: accuracyPts + speedPts,
    maxAcc,
    maxSpeed,
    maxTotal: maxAcc + maxSpeed,
    hintUsed,
    elapsedSec,
    accPct: Math.round((accuracyPts / Math.max(1, maxAcc)) * 100),
    speedPct: Math.round((speedPts / Math.max(1, maxSpeed)) * 100),
  };
}

function drawRoundedRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

function getGripRect(boxX: number, boxY: number, boxW: number, boxH: number) {
  const gripW = 26;
  const gripH = 12;
  return { x: boxX + boxW / 2 - gripW / 2, y: boxY + boxH + 4, w: gripW, h: gripH };
}

function renderHighlightedVerse(fullText: string, targetPhrase: string): React.ReactNode {
  if (!targetPhrase) return fullText;
  const idx = fullText.toLowerCase().indexOf(targetPhrase.toLowerCase());
  if (idx === -1) return fullText;
  return (
    <>
      {idx > 0 ? fullText.slice(0, idx) : null}
      <mark className="udr-verse-target-hl">{fullText.slice(idx, idx + targetPhrase.length)}</mark>
      {idx + targetPhrase.length < fullText.length
        ? fullText.slice(idx + targetPhrase.length)
        : null}
    </>
  );
}

function buildFlightPayload(
  fromBookId: string | null,
  fromItem: UnifiedHuntItem | null,
  toItem: UnifiedHuntItem,
  actBadge: string,
  run: UnifiedDailyRun,
): Omit<DailyFlightSpec, 'active'> {
  const fromJ = fromItem?.scrollJourney;
  const toJ = toItem.scrollJourney;
  return {
    flightKey: `${run.id}-${toItem.id}-${Date.now()}`,
    fromBookId,
    toBookId: toJ.bookId,
    actBadge,
    fromTitle: fromJ
      ? fromJ.chapterRef || fromJ.book
      : '66-Book Cosmos',
    fromSubtitle: fromJ
      ? `${fromJ.manuscriptShort}${fromJ.yearLabel ? ` (${fromJ.yearLabel})` : ''}`
      : `${run.word} · ${run.phonetic}`,
    toTitle: toJ.chapterRef || toItem.reference,
    toSubtitle: `${toJ.manuscriptShort || shortManuscript(toItem.manuscriptTitle)}${
      toJ.yearLabel ? ` (${toJ.yearLabel})` : ''
    }`,
    targetGloss: toItem.gloss,
  };
}

export const UnifiedDailyRunGame: React.FC<UnifiedDailyRunGameProps> = ({
  bundle,
  day,
  loading = false,
  error = null,
  challenge = null,
  flightActive,
  onStartFlight,
  onSkipFlight,
  onClose,
  onCompleteRun,
  onExploreConcordance,
  buildShareUrl,
}) => {
  const runs = useMemo<UnifiedDailyRun[]>(() => {
    if (bundle?.unifiedRuns && bundle.unifiedRuns.length >= 3) {
      return bundle.unifiedRuns;
    }
    return FALLBACK_UNIFIED_RUNS;
  }, [bundle]);

  const initialStreak = useMemo(() => loadPersistedStreak(), []);

  const [activeRunIdx, setActiveRunIdx] = useState<number>(() => {
    if (challenge?.game === 'daily-run' && typeof challenge.runNumber === 'number') {
      const idx = runs.findIndex((r) => r.runNumber === challenge.runNumber);
      if (idx >= 0) return idx;
    }
    return 0;
  });

  const [runStates, setRunStates] = useState<RunState[]>(() =>
    runs.map((r) => createDefaultRunState(r, initialStreak.completedRuns)),
  );
  const [streakCount, setStreakCount] = useState<number>(initialStreak.streak);
  const [completedRunIds, setCompletedRunIds] = useState<string[]>(initialStreak.completedRuns);

  const [helpOpen, setHelpOpen] = useState<boolean>(() => !hasSeenHowTo());
  const [shareOpen, setShareOpen] = useState<boolean>(false);
  const [zoomModal, setZoomModal] = useState<ZoomModalData | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);
  const [cueDismissed, setCueDismissed] = useState<boolean>(false);
  const [showPostPlaceCue, setShowPostPlaceCue] = useState<boolean>(false);
  const [noteExpanded, setNoteExpanded] = useState<boolean>(false);
  const [speakingTag, setSpeakingTag] = useState<string | null>(null);
  const [zoomUiState, setZoomUiState] = useState<{
    atDefault: boolean;
    canZoomOut: boolean;
    canZoomIn: boolean;
  }>({ atDefault: true, canZoomOut: false, canZoomIn: true });

  const currentRun = runs[activeRunIdx] ?? runs[0] ?? null;
  const currentRunState = runStates[activeRunIdx] ?? null;
  const currentScore = currentRunState ? computeRunScore(currentRunState) : 0;

  // Rolling header score & floating delta pill state
  const [displayedScore, setDisplayedScore] = useState<number>(currentScore);
  const [scoreDeltaPill, setScoreDeltaPill] = useState<{ amount: number; key: number } | null>(null);
  const displayedScoreRef = useRef<number>(currentScore);
  displayedScoreRef.current = displayedScore;
  const prevRunIdxForScoreRef = useRef<number>(activeRunIdx);
  const prevScoreRef = useRef<number>(currentScore);
  const scoreAnimRafRef = useRef<number | null>(null);
  const deltaPillTimerRef = useRef<number | null>(null);

  // Refs for canvas, camera, timers, focus & modals
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const helpCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const zoomCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const cameraRef = useRef<CameraState>({ zoom: 1, panX: 0, panY: 0 });
  const cameraAnimRef = useRef<number | null>(null);
  const activePointersRef = useRef<
    Map<number, { x: number; y: number; startX: number; startY: number; type: string }>
  >(new Map());
  const dragSessionRef = useRef<DragSession | null>(null);

  const lastTickMsRef = useRef<number>(performance.now());
  const revealEnteredMsRef = useRef<number>(0);
  const initialFlightFiredRef = useRef<boolean>(false);
  const prevFlightActiveRef = useRef<boolean>(flightActive);
  const prevBundleKeyRef = useRef<string>(`${bundle?.date ?? ''}:${day}`);

  const visibleHelpOpen = helpOpen && !flightActive;
  const anyModalOpen = visibleHelpOpen || shareOpen || Boolean(zoomModal);

  const huntMeta = useMemo(() => {
    if (!currentRun || !currentRunState) return null;
    const v = currentRunState.currentView;
    if (v === 'act1') {
      return {
        key: 'act1' as HuntViewKey,
        item: currentRun.hunts.anchor,
        hs: currentRunState.act1,
        maxAcc: 175,
        maxSpeed: 75,
        label: 'Act 1 · Anchor',
      };
    }
    if (v === 'act4a') {
      return {
        key: 'act4a' as HuntViewKey,
        item: currentRun.hunts.varA,
        hs: currentRunState.act4a,
        maxAcc: 140,
        maxSpeed: 60,
        label: 'Act 4A · Variation 1',
      };
    }
    if (v === 'act4b') {
      return {
        key: 'act4b' as HuntViewKey,
        item: currentRun.hunts.varB,
        hs: currentRunState.act4b,
        maxAcc: 140,
        maxSpeed: 60,
        label: 'Act 4B · Variation 2',
      };
    }
    return null;
  }, [currentRun, currentRunState]);

  const isHuntView = Boolean(huntMeta);

  const stateRef = useRef({
    activeRunIdx,
    currentRun,
    currentRunState,
    huntMeta,
    isHuntView,
    flightActive,
    anyModalOpen,
    cueDismissed,
  });
  stateRef.current = {
    activeRunIdx,
    currentRun,
    currentRunState,
    huntMeta,
    isHuntView,
    flightActive,
    anyModalOpen,
    cueDismissed,
  };

  // Re-initialize run states only if day/bundle changes meaningfully
  useEffect(() => {
    const nextKey = `${bundle?.date ?? ''}:${day}`;
    if (prevBundleKeyRef.current === nextKey) return;
    prevBundleKeyRef.current = nextKey;
    const persisted = loadPersistedStreak();
    setCompletedRunIds(persisted.completedRuns);
    setStreakCount(persisted.streak);
    setRunStates(runs.map((r) => createDefaultRunState(r, persisted.completedRuns)));
    let nextIdx = 0;
    if (challenge?.game === 'daily-run' && typeof challenge.runNumber === 'number') {
      const found = runs.findIndex((r) => r.runNumber === challenge.runNumber);
      if (found >= 0) nextIdx = found;
    }
    setActiveRunIdx(nextIdx);
    setNoteExpanded(false);
    setShowPostPlaceCue(false);
    cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
    lastTickMsRef.current = performance.now();
  }, [bundle?.date, challenge?.game, challenge?.runNumber, day, runs]);

  // Preload all hunt manuscript images & Act 2 anchor strips using assetUrl()
  useEffect(() => {
    let alive = true;
    runs.forEach((run) => {
      const urls: string[] = [
        run.hunts.anchor.imageUrl,
        run.hunts.varA.imageUrl,
        run.hunts.varB.imageUrl,
      ];
      if (run.hunts.anchor.stripCrop?.imageUrl) {
        urls.push(run.hunts.anchor.stripCrop.imageUrl);
      }
      if (run.act2.mode === 'modeC' && run.act2.anchor?.stripCrop?.imageUrl) {
        urls.push(run.act2.anchor.stripCrop.imageUrl);
      }
      urls.forEach((rawUrl) => {
        const resolved = assetUrl(rawUrl);
        if (!resolved || imageCacheRef.current.has(resolved)) return;
        const img = new Image();
        img.onload = () => {
          if (alive) renderStageRef.current();
        };
        img.src = resolved;
        imageCacheRef.current.set(resolved, img);
      });
    });
    return () => {
      alive = false;
    };
  }, [runs]);

  // Trigger optional snappy arrival 3D flight into Act 1 on initial open
  useEffect(() => {
    if (loading || error || initialFlightFiredRef.current || !currentRun || !currentRunState) return;
    initialFlightFiredRef.current = true;
    if (
      currentRunState.currentView === 'act1' &&
      currentRunState.act1.phase === 'play' &&
      !currentRunState.act1.whizSeen
    ) {
      setRunStates((prev) =>
        prev.map((rs, idx) =>
          idx === activeRunIdx
            ? { ...rs, act1: { ...rs.act1, whizSeen: true, elapsedMs: 0 } }
            : rs,
        ),
      );
      lastTickMsRef.current = performance.now();
      onStartFlight(
        buildFlightPayload(
          null,
          null,
          currentRun.hunts.anchor,
          'Act 1 · Anchor',
          currentRun,
        ),
      );
    }
  }, [activeRunIdx, currentRun, currentRunState, error, loading, onStartFlight]);

  // Cleanup speech & animation timers on unmount
  useEffect(() => {
    return () => {
      if (scoreAnimRafRef.current !== null) cancelAnimationFrame(scoreAnimRafRef.current);
      if (deltaPillTimerRef.current !== null) window.clearTimeout(deltaPillTimerRef.current);
      if (cameraAnimRef.current !== null) cancelAnimationFrame(cameraAnimRef.current);
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  // Rolling header score animation + floating +pts pill
  useEffect(() => {
    if (prevRunIdxForScoreRef.current !== activeRunIdx) {
      prevRunIdxForScoreRef.current = activeRunIdx;
      prevScoreRef.current = currentScore;
      if (scoreAnimRafRef.current !== null) {
        cancelAnimationFrame(scoreAnimRafRef.current);
        scoreAnimRafRef.current = null;
      }
      if (deltaPillTimerRef.current !== null) {
        window.clearTimeout(deltaPillTimerRef.current);
        deltaPillTimerRef.current = null;
      }
      setDisplayedScore(currentScore);
      setScoreDeltaPill(null);
      return;
    }

    const oldScore = prevScoreRef.current;
    if (currentScore === oldScore) return;
    prevScoreRef.current = currentScore;

    const delta = currentScore - oldScore;
    if (delta <= 0) {
      if (scoreAnimRafRef.current !== null) {
        cancelAnimationFrame(scoreAnimRafRef.current);
        scoreAnimRafRef.current = null;
      }
      setDisplayedScore(currentScore);
      setScoreDeltaPill(null);
      return;
    }

    if (deltaPillTimerRef.current !== null) {
      window.clearTimeout(deltaPillTimerRef.current);
    }
    setScoreDeltaPill({ amount: delta, key: Date.now() });
    deltaPillTimerRef.current = window.setTimeout(() => {
      setScoreDeltaPill(null);
      deltaPillTimerRef.current = null;
    }, 1750);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setDisplayedScore(currentScore);
      return;
    }

    if (scoreAnimRafRef.current !== null) {
      cancelAnimationFrame(scoreAnimRafRef.current);
    }

    const startVal = displayedScoreRef.current;
    const startTime = performance.now();
    const duration = 450;

    const step = (now: number) => {
      const t = clamp((now - startTime) / duration, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      setDisplayedScore(Math.round(startVal + (currentScore - startVal) * ease));
      if (t < 1) {
        scoreAnimRafRef.current = requestAnimationFrame(step);
      } else {
        scoreAnimRafRef.current = null;
        setDisplayedScore(currentScore);
      }
    };
    scoreAnimRafRef.current = requestAnimationFrame(step);
  }, [activeRunIdx, currentScore]);

  // Synchronize hunt timer (strictly paused while flightActive OR any modal is open)
  const syncTimer = useCallback((): number => {
    const now = performance.now();
    const s = stateRef.current;
    const hm = s.huntMeta;
    let updatedElapsed = hm ? hm.hs.elapsedMs : 0;
    if (hm && hm.hs.phase === 'play' && !s.flightActive && !s.anyModalOpen) {
      const delta = Math.max(0, now - lastTickMsRef.current);
      updatedElapsed = hm.hs.elapsedMs + delta;
      if (delta > 0) {
        const huntKey = hm.key;
        const targetRunIdx = s.activeRunIdx;
        setRunStates((prev) =>
          prev.map((rs, idx) =>
            idx === targetRunIdx && rs[huntKey].phase === 'play'
              ? { ...rs, [huntKey]: { ...rs[huntKey], elapsedMs: rs[huntKey].elapsedMs + delta } }
              : rs,
          ),
        );
      }
    }
    lastTickMsRef.current = now;
    return updatedElapsed;
  }, []);

  // CRITICAL TIMER RULE: Reset lastTickMs & elapsedMs = 0 the exact instant flightActive transitions true -> false
  useLayoutEffect(() => {
    const wasActive = prevFlightActiveRef.current;
    prevFlightActiveRef.current = flightActive;
    if (wasActive && !flightActive) {
      lastTickMsRef.current = performance.now();
      const s = stateRef.current;
      if (s.huntMeta && s.huntMeta.hs.phase === 'play') {
        const huntKey = s.huntMeta.key;
        const targetRunIdx = s.activeRunIdx;
        setRunStates((prev) =>
          prev.map((rs, idx) =>
            idx === targetRunIdx && rs[huntKey].phase === 'play'
              ? { ...rs, [huntKey]: { ...rs[huntKey], elapsedMs: 0 } }
              : rs,
          ),
        );
      }
      requestAnimationFrame(() => resizeCanvasRef.current());
    } else if (!wasActive && flightActive) {
      // Entering flight: ensure pending hunt elapsedMs stays 0
      lastTickMsRef.current = performance.now();
    }
  }, [flightActive]);

  // Pause timer when modals open, reset tick reference when modals close
  useEffect(() => {
    if (anyModalOpen) {
      syncTimer();
    } else {
      lastTickMsRef.current = performance.now();
    }
  }, [anyModalOpen, syncTimer]);

  // =========================================================================
  // CANVAS STAGE RENDERING & CAMERA GESTURES
  // =========================================================================

  const updateZoomButtons = useCallback(() => {
    const cam = cameraRef.current;
    const atDefault =
      Math.abs(cam.zoom - 1) < 0.015 && Math.abs(cam.panX) < 1.5 && Math.abs(cam.panY) < 1.5;
    setZoomUiState({
      atDefault,
      canZoomOut: cam.zoom > MIN_ZOOM + 0.005,
      canZoomIn: cam.zoom < MAX_ZOOM - 0.005,
    });
  }, []);

  const cancelCameraAnim = useCallback(() => {
    if (cameraAnimRef.current !== null) {
      cancelAnimationFrame(cameraAnimRef.current);
      cameraAnimRef.current = null;
    }
  }, []);

  const getStageMetrics = useCallback((): StageMetrics | null => {
    const canvas = stageCanvasRef.current;
    const hm = stateRef.current.huntMeta;
    if (!canvas || !hm) return null;
    const rect = canvas.getBoundingClientRect();
    const stageW = Math.max(1, rect.width);
    const stageH = Math.max(1, rect.height);
    const imgW = Math.max(1, hm.item.imageWidth || 760);
    const imgH = Math.max(1, hm.item.imageHeight || 580);
    const pad = 16;
    const baseScale = Math.min((stageW - pad) / imgW, (stageH - pad) / imgH);
    const cam = cameraRef.current;
    const scale = baseScale * cam.zoom;
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const originX = (stageW - drawW) / 2 + cam.panX;
    const originY = (stageH - drawH) / 2 + cam.panY;
    return { stageW, stageH, imgW, imgH, baseScale, scale, drawW, drawH, originX, originY };
  }, []);

  const clampCamera = useCallback((m: StageMetrics) => {
    const maxPanX = m.drawW * 0.5 + m.stageW * 0.35;
    const maxPanY = m.drawH * 0.5 + m.stageH * 0.35;
    cameraRef.current.panX = clamp(cameraRef.current.panX, -maxPanX, maxPanX);
    cameraRef.current.panY = clamp(cameraRef.current.panY, -maxPanY, maxPanY);
  }, []);

  const renderStage = useCallback(() => {
    const canvas = stageCanvasRef.current;
    const hm = stateRef.current.huntMeta;
    if (!canvas || !hm) return;
    const c = canvas.getContext('2d');
    const m = getStageMetrics();
    if (!c || !m) return;

    const { item, hs } = hm;

    c.fillStyle = '#D7C8AC';
    c.fillRect(0, 0, m.stageW, m.stageH);

    c.save();
    c.shadowColor = 'rgba(35, 27, 20, 0.24)';
    c.shadowBlur = 16;
    c.shadowOffsetY = 4;
    c.fillStyle = '#EDE2CB';
    c.fillRect(m.originX, m.originY, m.drawW, m.drawH);
    c.restore();

    const resolvedUrl = assetUrl(item.imageUrl);
    const img = imageCacheRef.current.get(resolvedUrl);
    if (img && img.complete && img.naturalWidth > 0) {
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, m.originX, m.originY, m.drawW, m.drawH);
    } else {
      c.fillStyle = '#5C4D3C';
      c.font = '600 13px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('Loading manuscript scan…', m.stageW / 2, m.stageH / 2);
    }

    c.strokeStyle = 'rgba(92, 77, 60, 0.35)';
    c.lineWidth = 1;
    c.strokeRect(m.originX, m.originY, m.drawW, m.drawH);

    // 1–2 line Hint spotlight mask
    if (hs.hintUsed && hs.phase === 'play' && item.hintBand) {
      const y1 = m.originY + clamp(item.hintBand.yMin, 0, 1) * m.drawH;
      const y2 = m.originY + clamp(item.hintBand.yMax, 0, 1) * m.drawH;
      c.save();
      c.fillStyle = 'rgba(35, 27, 20, 0.72)';
      if (y1 > m.originY) c.fillRect(m.originX, m.originY, m.drawW, y1 - m.originY);
      if (y2 < m.originY + m.drawH) c.fillRect(m.originX, y2, m.drawW, m.originY + m.drawH - y2);
      c.strokeStyle = 'rgba(182, 134, 44, 0.9)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(m.originX, y1);
      c.lineTo(m.originX + m.drawW, y1);
      c.moveTo(m.originX, y2);
      c.lineTo(m.originX + m.drawW, y2);
      c.stroke();
      c.restore();
    }

    let uRect: { x: number; y: number; w: number; h: number; cx: number; cy: number } | null = null;
    if (hs.userBox) {
      const x1 = m.originX + (hs.userBox.cx - hs.userBox.w / 2) * m.drawW;
      const y1 = m.originY + (hs.userBox.cy - hs.userBox.h / 2) * m.drawH;
      const x2 = m.originX + (hs.userBox.cx + hs.userBox.w / 2) * m.drawW;
      const y2 = m.originY + (hs.userBox.cy + hs.userBox.h / 2) * m.drawH;
      uRect = {
        x: x1,
        y: y1,
        w: x2 - x1,
        h: y2 - y1,
        cx: (x1 + x2) / 2,
        cy: (y1 + y2) / 2,
      };
    }

    let gRect: { x: number; y: number; w: number; h: number; cx: number; cy: number } | null = null;
    if (hs.phase === 'reveal') {
      const x1 = m.originX + item.bbox.x * m.drawW;
      const y1 = m.originY + item.bbox.y * m.drawH;
      const x2 = m.originX + (item.bbox.x + item.bbox.w) * m.drawW;
      const y2 = m.originY + (item.bbox.y + item.bbox.h) * m.drawH;
      gRect = {
        x: x1,
        y: y1,
        w: x2 - x1,
        h: y2 - y1,
        cx: (x1 + x2) / 2,
        cy: (y1 + y2) / 2,
      };
    }

    if (uRect && gRect && Math.hypot(uRect.cx - gRect.cx, uRect.cy - gRect.cy) > 12) {
      c.save();
      c.strokeStyle = 'rgba(35, 27, 20, 0.55)';
      c.lineWidth = 1.6;
      c.setLineDash([4, 4]);
      c.beginPath();
      c.moveTo(uRect.cx, uRect.cy);
      c.lineTo(gRect.cx, gRect.cy);
      c.stroke();
      c.restore();
    }

    if (uRect) {
      c.save();
      c.fillStyle = hs.phase === 'reveal' ? 'rgba(182, 134, 44, 0.14)' : 'rgba(182, 134, 44, 0.2)';
      c.strokeStyle = '#B6862C';
      c.lineWidth = 2.5;
      if (hs.phase === 'reveal') c.setLineDash([6, 4]);
      drawRoundedRectPath(c, uRect.x, uRect.y, uRect.w, uRect.h, 5);
      c.fill();
      c.stroke();
      c.restore();

      if (hs.phase === 'play') {
        const grip = getGripRect(uRect.x, uRect.y, uRect.w, uRect.h);
        c.save();
        c.shadowColor = 'rgba(35, 27, 20, 0.25)';
        c.shadowBlur = 4;
        c.shadowOffsetY = 1;
        c.fillStyle = '#B6862C';
        drawRoundedRectPath(c, grip.x, grip.y, grip.w, grip.h, 6);
        c.fill();
        c.restore();

        c.save();
        c.strokeStyle = '#FCF9F2';
        c.lineWidth = 1.5;
        c.lineCap = 'round';
        const midY = grip.y + grip.h / 2;
        c.beginPath();
        c.moveTo(grip.x + 8, midY - 1.5);
        c.lineTo(grip.x + grip.w - 8, midY - 1.5);
        c.moveTo(grip.x + 8, midY + 1.5);
        c.lineTo(grip.x + grip.w - 8, midY + 1.5);
        c.stroke();
        c.restore();
      }
    }

    if (gRect) {
      c.save();
      c.fillStyle = 'rgba(63, 106, 71, 0.22)';
      c.strokeStyle = '#3F6A47';
      c.lineWidth = 2.6;
      drawRoundedRectPath(c, gRect.x, gRect.y, gRect.w, gRect.h, 5);
      c.fill();
      c.stroke();
      c.restore();

      const label = `✓ ${item.targetOriginal || item.targetDisplay}`;
      c.save();
      c.font = '700 11.5px system-ui, -apple-system, sans-serif';
      const textW = c.measureText(label).width;
      const pillW = Math.ceil(textW + 18);
      const pillH = 22;
      const pillX = clamp(gRect.cx - pillW / 2, 8, Math.max(8, m.stageW - pillW - 8));
      let pillY = gRect.y - pillH - 6;
      if (pillY < 48) pillY = gRect.y + gRect.h + 6;
      pillY = clamp(pillY, 8, Math.max(8, m.stageH - 54 - pillH));

      c.shadowColor = 'rgba(35, 27, 20, 0.22)';
      c.shadowBlur = 6;
      c.shadowOffsetY = 2;
      c.fillStyle = '#3F6A47';
      drawRoundedRectPath(c, pillX, pillY, pillW, pillH, 999);
      c.fill();
      c.restore();

      c.save();
      c.fillStyle = '#FCF9F2';
      c.font = '700 11.5px system-ui, -apple-system, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
      c.restore();
    }
  }, [getStageMetrics]);

  const renderStageRef = useRef(renderStage);
  renderStageRef.current = renderStage;

  const resizeCanvas = useCallback(() => {
    const container = stageContainerRef.current;
    const canvas = stageCanvasRef.current;
    if (!container || !canvas || !stateRef.current.isHuntView) return;
    const c = canvas.getContext('2d');
    if (!c) return;
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderStageRef.current();
  }, []);

  const resizeCanvasRef = useRef(resizeCanvas);
  resizeCanvasRef.current = resizeCanvas;

  useEffect(() => {
    if (isHuntView) {
      renderStage();
    }
  }, [
    isHuntView,
    huntMeta?.key,
    huntMeta?.item.id,
    huntMeta?.hs.phase,
    huntMeta?.hs.hintUsed,
    huntMeta?.hs.userBox,
    renderStage,
  ]);

  useEffect(() => {
    if (!isHuntView || loading || error) return;
    const container = stageContainerRef.current;
    if (!container) return;
    resizeCanvas();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(container);
    }
    const onResize = () => resizeCanvas();
    window.addEventListener('resize', onResize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [isHuntView, loading, error, huntMeta?.item.id, resizeCanvas]);

  const animateCameraTo = useCallback(
    (targetZoom: number, targetPanX: number, targetPanY: number, durationMs = 260) => {
      cancelCameraAnim();
      const startZoom = cameraRef.current.zoom;
      const startPanX = cameraRef.current.panX;
      const startPanY = cameraRef.current.panY;
      const startTime = performance.now();

      const step = (now: number) => {
        const t = clamp((now - startTime) / durationMs, 0, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        cameraRef.current.zoom = startZoom + (targetZoom - startZoom) * ease;
        cameraRef.current.panX = startPanX + (targetPanX - startPanX) * ease;
        cameraRef.current.panY = startPanY + (targetPanY - startPanY) * ease;
        updateZoomButtons();
        renderStageRef.current();
        if (t < 1) {
          cameraAnimRef.current = requestAnimationFrame(step);
        } else {
          cameraAnimRef.current = null;
        }
      };
      cameraAnimRef.current = requestAnimationFrame(step);
    },
    [cancelCameraAnim, updateZoomButtons],
  );

  const setZoomAnchored = useCallback(
    (newZoom: number, anchorX: number, anchorY: number) => {
      cancelCameraAnim();
      const mBefore = getStageMetrics();
      if (!mBefore) return;
      const u = (anchorX - mBefore.originX) / mBefore.drawW;
      const v = (anchorY - mBefore.originY) / mBefore.drawH;
      cameraRef.current.zoom = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
      const mAfter = getStageMetrics();
      if (!mAfter) return;
      const newScreenX = mAfter.originX + u * mAfter.drawW;
      const newScreenY = mAfter.originY + v * mAfter.drawH;
      cameraRef.current.panX += anchorX - newScreenX;
      cameraRef.current.panY += anchorY - newScreenY;
      clampCamera(mAfter);
      updateZoomButtons();
      renderStageRef.current();
    },
    [cancelCameraAnim, clampCamera, getStageMetrics, updateZoomButtons],
  );

  const autoFrameReveal = useCallback(
    (item: UnifiedHuntItem, placedBox: UserBox | null) => {
      const m = getStageMetrics();
      if (!m) return;
      const gt = item.bbox;
      const tlX = m.originX + gt.x * m.drawW;
      const tlY = m.originY + gt.y * m.drawH;
      const brX = m.originX + (gt.x + gt.w) * m.drawW;
      const brY = m.originY + (gt.y + gt.h) * m.drawH;

      const outOfView =
        tlX < 24 || brX > m.stageW - 24 || tlY < 52 || brY > m.stageH - 60;
      if (!outOfView && cameraRef.current.zoom >= 1.08) return;

      const targetZoom = clamp(Math.max(cameraRef.current.zoom, 1.3), 0.9, 2.2);
      const targetScale = m.baseScale * targetZoom;
      const drawW = m.imgW * targetScale;
      const drawH = m.imgH * targetScale;

      let focusU = gt.x + gt.w / 2;
      let focusV = gt.y + gt.h / 2;
      if (placedBox) {
        if (Math.abs(placedBox.cx - focusU) < 0.35 && Math.abs(placedBox.cy - focusV) < 0.35) {
          focusU = focusU * 0.65 + placedBox.cx * 0.35;
          focusV = focusV * 0.65 + placedBox.cy * 0.35;
        }
      }

      const baseOriginX = (m.stageW - drawW) / 2;
      const baseOriginY = (m.stageH - drawH) / 2;
      const panX = m.stageW * 0.5 - (baseOriginX + focusU * drawW);
      const panY = m.stageH * 0.46 - (baseOriginY + focusV * drawH);
      const maxPanX = drawW * 0.5 + m.stageW * 0.35;
      const maxPanY = drawH * 0.5 + m.stageH * 0.35;
      animateCameraTo(
        targetZoom,
        clamp(panX, -maxPanX, maxPanX),
        clamp(panY, -maxPanY, maxPanY),
        260,
      );
    },
    [animateCameraTo, getStageMetrics],
  );

  // Pointer gesture handlers
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const hm = stateRef.current.huntMeta;
      if (!hm) return;
      e.preventDefault();
      cancelCameraAnim();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      activePointersRef.current.set(e.pointerId, {
        x: pt.x,
        y: pt.y,
        startX: pt.x,
        startY: pt.y,
        type: e.pointerType,
      });

      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const m = getStageMetrics();
        if (!m) return;
        dragSessionRef.current = {
          mode: 'pinch',
          maxPointers: 2,
          startDist: Math.max(10, dist),
          startZoom: cameraRef.current.zoom,
          normMid: {
            u: (midX - m.originX) / m.drawW,
            v: (midY - m.originY) / m.drawH,
          },
        };
        return;
      }

      if (activePointersRef.current.size === 1) {
        const m = getStageMetrics();
        let mode: 'pan-or-tap' | 'drag-box' | 'drag-grip' = 'pan-or-tap';
        let grabOffsetX = 0;
        let grabOffsetY = 0;

        if (hm.hs.phase === 'play' && hm.hs.userBox && m) {
          const ub = hm.hs.userBox;
          const bx = m.originX + (ub.cx - ub.w / 2) * m.drawW;
          const by = m.originY + (ub.cy - ub.h / 2) * m.drawH;
          const bw = ub.w * m.drawW;
          const bh = ub.h * m.drawH;
          const grip = getGripRect(bx, by, bw, bh);

          if (
            pt.x >= grip.x - 10 &&
            pt.x <= grip.x + grip.w + 10 &&
            pt.y >= grip.y - 4 &&
            pt.y <= grip.y + grip.h + 10
          ) {
            mode = 'drag-grip';
          } else if (
            pt.x >= bx - 6 &&
            pt.x <= bx + bw + 6 &&
            pt.y >= by - 6 &&
            pt.y <= by + bh + 6
          ) {
            mode = 'drag-box';
          }

          if (mode === 'drag-grip' || mode === 'drag-box') {
            const centerX = m.originX + ub.cx * m.drawW;
            const centerY = m.originY + ub.cy * m.drawH;
            grabOffsetX = centerX - pt.x;
            grabOffsetY = centerY - pt.y;
          }
        }

        dragSessionRef.current = {
          mode,
          maxPointers: 1,
          pointerId: e.pointerId,
          pointerType: e.pointerType,
          startX: pt.x,
          startY: pt.y,
          lastX: pt.x,
          lastY: pt.y,
          grabOffsetX,
          grabOffsetY,
        };
      }
    },
    [cancelCameraAnim, getStageMetrics],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rec = activePointersRef.current.get(e.pointerId);
      if (!rec) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      rec.x = pt.x;
      rec.y = pt.y;

      const session = dragSessionRef.current;
      const hm = stateRef.current.huntMeta;
      if (!session || !hm) return;

      if (session.mode === 'pinch' && activePointersRef.current.size >= 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        cameraRef.current.zoom = clamp(
          session.startZoom * (dist / session.startDist),
          MIN_ZOOM,
          MAX_ZOOM,
        );
        const mAfter = getStageMetrics();
        if (!mAfter) return;
        cameraRef.current.panX += midX - (mAfter.originX + session.normMid.u * mAfter.drawW);
        cameraRef.current.panY += midY - (mAfter.originY + session.normMid.v * mAfter.drawH);
        clampCamera(mAfter);
        updateZoomButtons();
        renderStageRef.current();
        return;
      }

      if (session.mode === 'pinch' || session.pointerId !== e.pointerId) return;
      const moveDist = Math.hypot(pt.x - session.startX, pt.y - session.startY);
      const m = getStageMetrics();
      if (!m) return;

      if ((session.mode === 'drag-box' || session.mode === 'drag-grip') && hm.hs.userBox) {
        if (moveDist > 4 && !stateRef.current.cueDismissed) {
          setCueDismissed(true);
          setShowPostPlaceCue(false);
        }
        const touchLift =
          session.mode === 'drag-box' && session.pointerType === 'touch' && moveDist > 2
            ? -18 * clamp((moveDist - 2) / 10, 0, 1)
            : 0;
        const u = (pt.x + session.grabOffsetX - m.originX) / m.drawW;
        const v = (pt.y + session.grabOffsetY + touchLift - m.originY) / m.drawH;
        const w = hm.hs.userBox.w;
        const h = hm.hs.userBox.h;
        const nextBox: UserBox = {
          cx: clamp(u, w / 2, 1 - w / 2),
          cy: clamp(v, h / 2, 1 - h / 2),
          w,
          h,
        };
        const targetRunIdx = stateRef.current.activeRunIdx;
        const huntKey = hm.key;
        setRunStates((prev) =>
          prev.map((rs, idx) =>
            idx === targetRunIdx
              ? { ...rs, [huntKey]: { ...rs[huntKey], userBox: nextBox } }
              : rs,
          ),
        );
        return;
      }

      if (session.mode === 'pan-or-tap' && moveDist >= 6) {
        session.mode = 'pan';
        if (!stateRef.current.cueDismissed) {
          setCueDismissed(true);
          setShowPostPlaceCue(false);
        }
      }

      if (session.mode === 'pan') {
        cameraRef.current.panX += pt.x - session.lastX;
        cameraRef.current.panY += pt.y - session.lastY;
        session.lastX = pt.x;
        session.lastY = pt.y;
        clampCamera(m);
        updateZoomButtons();
        renderStageRef.current();
      }
    },
    [clampCamera, getStageMetrics, updateZoomButtons],
  );

  const finishPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>, isCancel: boolean) => {
      if (!activePointersRef.current.has(e.pointerId)) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      activePointersRef.current.delete(e.pointerId);

      const session = dragSessionRef.current;
      const hm = stateRef.current.huntMeta;
      if (
        !isCancel &&
        hm &&
        session &&
        session.mode === 'pan-or-tap' &&
        session.maxPointers === 1 &&
        session.pointerId === e.pointerId &&
        hm.hs.phase === 'play'
      ) {
        if (Math.hypot(pt.x - session.startX, pt.y - session.startY) < 6) {
          const m = getStageMetrics();
          if (
            m &&
            pt.x >= m.originX - 24 &&
            pt.x <= m.originX + m.drawW + 24 &&
            pt.y >= m.originY - 24 &&
            pt.y <= m.originY + m.drawH + 24
          ) {
            const u = (pt.x - m.originX) / m.drawW;
            const v = (pt.y - m.originY) / m.drawH;
            const w = hm.item.targetBoxSize.w;
            const h = hm.item.targetBoxSize.h;
            const nextBox: UserBox = {
              cx: clamp(u, w / 2, 1 - w / 2),
              cy: clamp(v, h / 2, 1 - h / 2),
              w,
              h,
            };
            void hapticSelection();
            const targetRunIdx = stateRef.current.activeRunIdx;
            const huntKey = hm.key;
            setRunStates((prev) =>
              prev.map((rs, idx) =>
                idx === targetRunIdx
                  ? { ...rs, [huntKey]: { ...rs[huntKey], userBox: nextBox } }
                  : rs,
              ),
            );
            if (!stateRef.current.cueDismissed && targetRunIdx === 0 && huntKey === 'act1') {
              setShowPostPlaceCue(true);
            }
          }
        }
      }

      if (activePointersRef.current.size === 0) {
        dragSessionRef.current = null;
      }
    },
    [getStageMetrics],
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      if (!stateRef.current.isHuntView) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      setZoomAnchored(cameraRef.current.zoom * Math.exp(-e.deltaY * 0.0018), pt.x, pt.y);
    },
    [setZoomAnchored],
  );

  // =========================================================================
  // GAME ACTIONS & NAVIGATION
  // =========================================================================

  const speakWord = useCallback((text: string, lang: string, tag: string) => {
    void hapticLight();
    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = (lang || '').toLowerCase().includes('hebrew') ? 'he-IL' : 'el-GR';
      u.rate = 0.85;
      setSpeakingTag(tag);
      u.onend = () => setSpeakingTag((prev) => (prev === tag ? null : prev));
      u.onerror = () => setSpeakingTag((prev) => (prev === tag ? null : prev));
      window.speechSynthesis.speak(u);
    } catch {
      setSpeakingTag(null);
    }
  }, []);

  const navigateView = useCallback(
    (viewName: RunViewId) => {
      syncTimer();
      cancelCameraAnim();
      cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
      setRunStates((prev) =>
        prev.map((rs, idx) => (idx === activeRunIdx ? { ...rs, currentView: viewName } : rs)),
      );
      lastTickMsRef.current = performance.now();
      setNoteExpanded(false);
      setShowPostPlaceCue(false);
      updateZoomButtons();
      if (scrollWorkspaceRef.current) {
        scrollWorkspaceRef.current.scrollTop = 0;
      }
    },
    [activeRunIdx, cancelCameraAnim, syncTimer, updateZoomButtons],
  );

  const switchRun = useCallback(
    (idx: number) => {
      if (idx === activeRunIdx || idx < 0 || idx >= runs.length) return;
      void hapticSelection();
      syncTimer();
      cancelCameraAnim();
      cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
      setActiveRunIdx(idx);
      lastTickMsRef.current = performance.now();
      setNoteExpanded(false);
      setShowPostPlaceCue(false);
      updateZoomButtons();
      if (scrollWorkspaceRef.current) {
        scrollWorkspaceRef.current.scrollTop = 0;
      }
    },
    [activeRunIdx, cancelCameraAnim, runs.length, syncTimer, updateZoomButtons],
  );

  const handleActivateHint = useCallback(() => {
    if (!huntMeta || huntMeta.hs.phase !== 'play' || huntMeta.hs.hintUsed) return;
    void hapticSelection();
    const huntKey = huntMeta.key;
    setRunStates((prev) =>
      prev.map((rs, idx) =>
        idx === activeRunIdx
          ? { ...rs, [huntKey]: { ...rs[huntKey], hintUsed: true } }
          : rs,
      ),
    );
    if (huntMeta.item.hintBand) {
      const m = getStageMetrics();
      if (!m) return;
      const targetZoom = clamp((m.stageW - 20) / (m.imgW * m.baseScale), 1.05, 1.45);
      const targetScale = m.baseScale * targetZoom;
      const drawW = m.imgW * targetScale;
      const drawH = m.imgH * targetScale;
      const baseOriginX = (m.stageW - drawW) / 2;
      const baseOriginY = (m.stageH - drawH) / 2;
      const focusU = 0.5;
      const focusV = (huntMeta.item.hintBand.yMin + huntMeta.item.hintBand.yMax) / 2;
      const panX = m.stageW * 0.5 - (baseOriginX + focusU * drawW);
      const panY = m.stageH * 0.48 - (baseOriginY + focusV * drawH);
      const maxPanX = drawW * 0.5 + m.stageW * 0.35;
      const maxPanY = drawH * 0.5 + m.stageH * 0.35;
      animateCameraTo(
        targetZoom,
        clamp(panX, -maxPanX, maxPanX),
        clamp(panY, -maxPanY, maxPanY),
        260,
      );
    }
  }, [activeRunIdx, animateCameraTo, getStageMetrics, huntMeta]);

  const handleHuntLockIn = useCallback(
    (isSkipped: boolean) => {
      if (!huntMeta || huntMeta.hs.phase !== 'play' || !currentRun || !currentRunState) return;
      if (!isSkipped && !huntMeta.hs.userBox) return;

      void hapticMedium();
      const latestElapsedMs = syncTimer();
      const res = scoreHunt(
        huntMeta.item,
        huntMeta.hs.userBox,
        latestElapsedMs,
        huntMeta.hs.hintUsed,
        huntMeta.maxAcc,
        huntMeta.maxSpeed,
        isSkipped,
      );

      revealEnteredMsRef.current = performance.now();
      setNoteExpanded(false);
      setShowPostPlaceCue(false);

      const huntKey = huntMeta.key;
      const nextRunState: RunState = {
        ...currentRunState,
        [huntKey]: {
          ...currentRunState[huntKey],
          elapsedMs: latestElapsedMs,
          result: res,
          phase: 'reveal',
        },
        completed: huntKey === 'act4b' ? true : currentRunState.completed,
      };

      setRunStates((prev) =>
        prev.map((rs, idx) => (idx === activeRunIdx ? nextRunState : rs)),
      );

      if (huntKey === 'act4b') {
        const alreadyCompleted = completedRunIds.includes(currentRun.id);
        const nextCompletedIds = alreadyCompleted
          ? completedRunIds
          : [...completedRunIds, currentRun.id];
        const nextStreak = alreadyCompleted ? streakCount : streakCount + 1;
        if (!alreadyCompleted) {
          setCompletedRunIds(nextCompletedIds);
          setStreakCount(nextStreak);
          savePersistedStreak(nextCompletedIds, nextStreak);
        }
        const totalScore = computeRunScore(nextRunState);
        onCompleteRun?.({
          day,
          runId: currentRun.id,
          runNumber: currentRun.runNumber,
          score: totalScore,
          streak: nextStreak,
          completedRunIds: nextCompletedIds,
        });
      }

      autoFrameReveal(huntMeta.item, huntMeta.hs.userBox);
    },
    [
      activeRunIdx,
      autoFrameReveal,
      completedRunIds,
      currentRun,
      currentRunState,
      day,
      huntMeta,
      onCompleteRun,
      streakCount,
      syncTimer,
    ],
  );

  const handleStartAct4Flight = useCallback(
    (targetView: 'act4a' | 'act4b', fromItem: UnifiedHuntItem, toItem: UnifiedHuntItem) => {
      if (!currentRun) return;
      cancelCameraAnim();
      cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
      setNoteExpanded(false);
      setShowPostPlaceCue(false);
      updateZoomButtons();
      lastTickMsRef.current = performance.now();

      setRunStates((prev) =>
        prev.map((rs, idx) =>
          idx === activeRunIdx
            ? {
                ...rs,
                currentView: targetView,
                [targetView]: { ...rs[targetView], whizSeen: true, elapsedMs: 0 },
              }
            : rs,
        ),
      );

      onStartFlight(
        buildFlightPayload(
          fromItem.scrollJourney.bookId,
          fromItem,
          toItem,
          targetView === 'act4a' ? 'Act 4A · Variation 1' : 'Act 4B · Variation 2',
          currentRun,
        ),
      );
    },
    [activeRunIdx, cancelCameraAnim, currentRun, onStartFlight, updateZoomButtons],
  );

  const handlePrimaryCtaClick = useCallback(() => {
    if (flightActive || !currentRun || !currentRunState) return;
    const v = currentRunState.currentView;

    if (v === 'act1' || v === 'act4a' || v === 'act4b') {
      if (!huntMeta) return;
      if (huntMeta.hs.phase === 'play') {
        handleHuntLockIn(false);
        return;
      }
      if (performance.now() - revealEnteredMsRef.current < 350) return;
      void hapticLight();
      if (v === 'act1') {
        navigateView('act2');
      } else if (v === 'act4a') {
        if (!currentRunState.act4b.whizSeen) {
          handleStartAct4Flight('act4b', currentRun.hunts.varA, currentRun.hunts.varB);
        } else {
          navigateView('act4b');
        }
      } else {
        navigateView('summary');
      }
      return;
    }

    if (v === 'act2') {
      const st = currentRunState.act2;
      if (!st.solved) {
        if (currentRun.act2.mode === 'modeC') {
          if (st.selectedIds.length < 3) return;
          void hapticMedium();
          const candMap = new Map(currentRun.act2.candidates.map((c) => [c.id, c]));
          const correctCount = st.selectedIds.filter((id) => candMap.get(id)?.isSibling).length;
          const score = ACT2_SCORE_TABLE[correctCount] ?? 0;
          revealEnteredMsRef.current = performance.now();
          setRunStates((prev) =>
            prev.map((rs, idx) =>
              idx === activeRunIdx
                ? {
                    ...rs,
                    act2: { ...rs.act2, correctCount, score, solved: true },
                  }
                : rs,
            ),
          );
        } else {
          const slots = currentRun.act2.slots;
          if (!slots.every((sl) => Boolean(st.placements[sl.id]))) return;
          void hapticMedium();
          const correctCount = slots.filter((sl) => st.placements[sl.id] === sl.correctTileId).length;
          const score = ACT2_SCORE_TABLE[correctCount] ?? 0;
          revealEnteredMsRef.current = performance.now();
          setRunStates((prev) =>
            prev.map((rs, idx) =>
              idx === activeRunIdx
                ? {
                    ...rs,
                    act2: {
                      ...rs.act2,
                      correctCount,
                      score,
                      solved: true,
                      selectedTileId: null,
                      activeSlotId: null,
                    },
                  }
                : rs,
            ),
          );
        }
      } else {
        if (performance.now() - revealEnteredMsRef.current < 350) return;
        void hapticLight();
        navigateView('act3');
      }
      return;
    }

    if (v === 'act3') {
      if (!currentRunState.act3.solved) return;
      if (performance.now() - revealEnteredMsRef.current < 350) return;
      void hapticLight();
      if (!currentRunState.act4a.whizSeen) {
        handleStartAct4Flight('act4a', currentRun.hunts.anchor, currentRun.hunts.varA);
      } else {
        navigateView('act4a');
      }
    }
  }, [
    activeRunIdx,
    currentRun,
    currentRunState,
    flightActive,
    handleHuntLockIn,
    handleStartAct4Flight,
    huntMeta,
    navigateView,
  ]);

  // Mode B interactions (6 tiles, 3 slots, zero instant decoy rejection)
  const handleModeBTileClick = useCallback(
    (tileId: string) => {
      if (!currentRunState || currentRunState.act2.solved) return;
      void hapticSelection();
      setRunStates((prev) =>
        prev.map((rs, idx) => {
          if (idx !== activeRunIdx) return rs;
          const st = rs.act2;
          const nextPlacements = { ...st.placements };
          if (st.activeSlotId) {
            for (const k of Object.keys(nextPlacements)) {
              if (nextPlacements[k] === tileId) delete nextPlacements[k];
            }
            nextPlacements[st.activeSlotId] = tileId;
            return {
              ...rs,
              act2: {
                ...st,
                placements: nextPlacements,
                activeSlotId: null,
                selectedTileId: null,
              },
            };
          }
          let wasPlaced = false;
          for (const k of Object.keys(nextPlacements)) {
            if (nextPlacements[k] === tileId) {
              delete nextPlacements[k];
              wasPlaced = true;
            }
          }
          const nextSelected = wasPlaced
            ? tileId
            : st.selectedTileId === tileId
              ? null
              : tileId;
          return {
            ...rs,
            act2: {
              ...st,
              placements: nextPlacements,
              selectedTileId: nextSelected,
            },
          };
        }),
      );
    },
    [activeRunIdx, currentRunState],
  );

  const handleModeBSlotClick = useCallback(
    (slotId: string) => {
      if (!currentRunState || currentRunState.act2.solved) return;
      void hapticSelection();
      setRunStates((prev) =>
        prev.map((rs, idx) => {
          if (idx !== activeRunIdx) return rs;
          const st = rs.act2;
          const nextPlacements = { ...st.placements };
          if (st.selectedTileId) {
            for (const k of Object.keys(nextPlacements)) {
              if (nextPlacements[k] === st.selectedTileId) delete nextPlacements[k];
            }
            nextPlacements[slotId] = st.selectedTileId;
            return {
              ...rs,
              act2: {
                ...st,
                placements: nextPlacements,
                selectedTileId: null,
                activeSlotId: null,
              },
            };
          }
          if (nextPlacements[slotId]) {
            delete nextPlacements[slotId];
            return {
              ...rs,
              act2: { ...st, placements: nextPlacements, activeSlotId: null },
            };
          }
          return {
            ...rs,
            act2: {
              ...st,
              activeSlotId: st.activeSlotId === slotId ? null : slotId,
            },
          };
        }),
      );
    },
    [activeRunIdx, currentRunState],
  );

  // Mode C interactions (6 cards, pick 3, zero instant rejection)
  const handleModeCCandidateClick = useCallback(
    (candId: string) => {
      if (!currentRunState || currentRunState.act2.solved) return;
      void hapticSelection();
      setRunStates((prev) =>
        prev.map((rs, idx) => {
          if (idx !== activeRunIdx) return rs;
          const st = rs.act2;
          const exists = st.selectedIds.includes(candId);
          const nextIds = exists
            ? st.selectedIds.filter((id) => id !== candId)
            : st.selectedIds.length < 3
              ? [...st.selectedIds, candId]
              : st.selectedIds;
          return { ...rs, act2: { ...st, selectedIds: nextIds } };
        }),
      );
    },
    [activeRunIdx, currentRunState],
  );

  const handleModeCUnselect = useCallback(
    (candId: string) => {
      if (!currentRunState || currentRunState.act2.solved) return;
      void hapticSelection();
      setRunStates((prev) =>
        prev.map((rs, idx) =>
          idx === activeRunIdx
            ? {
                ...rs,
                act2: {
                  ...rs.act2,
                  selectedIds: rs.act2.selectedIds.filter((id) => id !== candId),
                },
              }
            : rs,
        ),
      );
    },
    [activeRunIdx, currentRunState],
  );

  // Act 3 1-guess option pick
  const handleAct3Pick = useCallback(
    (optionId: string, isCorrect: boolean) => {
      if (!currentRunState || currentRunState.act3.solved) return;
      void hapticMedium();
      revealEnteredMsRef.current = performance.now();
      setRunStates((prev) =>
        prev.map((rs, idx) =>
          idx === activeRunIdx
            ? {
                ...rs,
                act3: {
                  pickedOptionId: optionId,
                  isCorrect,
                  solved: true,
                  score: isCorrect ? 150 : 0,
                },
              }
            : rs,
        ),
      );
    },
    [activeRunIdx, currentRunState],
  );

  const handleReplayRun = useCallback(() => {
    if (!currentRun) return;
    void hapticLight();
    cancelCameraAnim();
    cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
    setRunStates((prev) =>
      prev.map((rs, idx) =>
        idx === activeRunIdx ? createDefaultRunState(currentRun, completedRunIds) : rs,
      ),
    );
    lastTickMsRef.current = performance.now();
    setNoteExpanded(false);
    setShowPostPlaceCue(false);
    updateZoomButtons();
  }, [activeRunIdx, cancelCameraAnim, completedRunIds, currentRun, updateZoomButtons]);

  // Modals: Escape & focus management
  const dismissHelp = useCallback(() => {
    markHowToSeen();
    setHelpOpen(false);
  }, []);

  useEffect(() => {
    if (!visibleHelpOpen) return;
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => helpCloseBtnRef.current?.focus(), 10);
    return () => {
      window.clearTimeout(t);
      if (
        lastFocusedRef.current &&
        typeof lastFocusedRef.current.focus === 'function' &&
        document.contains(lastFocusedRef.current)
      ) {
        lastFocusedRef.current.focus();
        lastFocusedRef.current = null;
      }
    };
  }, [visibleHelpOpen]);

  useEffect(() => {
    if (!zoomModal) return;
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => zoomCloseBtnRef.current?.focus(), 10);
    return () => {
      window.clearTimeout(t);
      if (
        lastFocusedRef.current &&
        typeof lastFocusedRef.current.focus === 'function' &&
        document.contains(lastFocusedRef.current)
      ) {
        lastFocusedRef.current.focus();
        lastFocusedRef.current = null;
      }
    };
  }, [zoomModal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (shareOpen) return; // DailyShareModal handles its own Escape
      if (zoomModal) {
        e.preventDefault();
        e.stopPropagation();
        void hapticLight();
        setZoomModal(null);
        return;
      }
      if (visibleHelpOpen) {
        e.preventDefault();
        e.stopPropagation();
        void hapticLight();
        dismissHelp();
        return;
      }
      if (flightActive) {
        e.preventDefault();
        e.stopPropagation();
        onSkipFlight();
        return;
      }
      if (isHuntView && noteExpanded) {
        e.preventDefault();
        e.stopPropagation();
        setNoteExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    dismissHelp,
    flightActive,
    isHuntView,
    noteExpanded,
    onSkipFlight,
    shareOpen,
    visibleHelpOpen,
    zoomModal,
  ]);

  // Share payload & challenge URL
  const challengeUrl = useMemo(() => {
    if (!currentRun) {
      return buildShareUrl({ game: 'daily-run', day });
    }
    return buildShareUrl({
      game: 'daily-run',
      day,
      runNumber: currentRun.runNumber,
      challengeScore: currentScore,
      challengeStreak: streakCount,
    });
  }, [buildShareUrl, currentRun, currentScore, day, streakCount]);

  const sharePayload: UnifiedDailyRunSharePayload | null = useMemo(() => {
    if (!currentRun || !currentRunState) return null;
    const s1 = currentRunState.act1.result ? currentRunState.act1.result.totalPts : 0;
    const s2 = currentRunState.act2.solved ? currentRunState.act2.score : 0;
    const s3 = currentRunState.act3.solved ? currentRunState.act3.score : 0;
    const s4a = currentRunState.act4a.result ? currentRunState.act4a.result.totalPts : 0;
    const s4b = currentRunState.act4b.result ? currentRunState.act4b.result.totalPts : 0;
    return {
      game: 'daily-run',
      day,
      runNumber: currentRun.runNumber,
      title: currentRun.title,
      word: currentRun.word,
      phonetic: currentRun.phonetic,
      language: currentRun.language,
      strongs: currentRun.strongs,
      rootSkeleton: currentRun.rootSkeleton,
      act2Mode: currentRun.act2Mode,
      rootLabel: currentRun.act3.rootLabel,
      totalScore: currentScore,
      rankTitle: getRankTitle(currentScore),
      streakCount,
      act1Score: s1,
      act2Score: s2,
      act3Score: s3,
      act4aScore: s4a,
      act4bScore: s4b,
      anchorRef: currentRun.hunts.anchor.reference,
      anchorManuscript: currentRun.hunts.anchor.manuscriptTitle,
      varARef: currentRun.hunts.varA.reference,
      varAManuscript: currentRun.hunts.varA.manuscriptTitle,
      varBRef: currentRun.hunts.varB.reference,
      varBManuscript: currentRun.hunts.varB.manuscriptTitle,
    };
  }, [currentRun, currentRunState, currentScore, day, streakCount]);

  // Derived header progress
  const actDots = useMemo(() => {
    if (!currentRunState) return [];
    const act1Done = Boolean(currentRunState.act1.result);
    const act2Done = Boolean(currentRunState.act2.solved);
    const act3Done = Boolean(currentRunState.act3.solved);
    const act4Done = Boolean(currentRunState.act4a.result && currentRunState.act4b.result);
    const curActNum =
      currentRunState.currentView === 'act1'
        ? 1
        : currentRunState.currentView === 'act2'
          ? 2
          : currentRunState.currentView === 'act3'
            ? 3
            : currentRunState.currentView === 'act4a' || currentRunState.currentView === 'act4b'
              ? 4
              : 5;

    return [
      {
        num: 1,
        view: 'act1' as RunViewId,
        done: act1Done,
        unlocked: true,
        isCurrent: curActNum === 1,
        label: 'Act 1: Anchor Scroll Hunt',
      },
      {
        num: 2,
        view: 'act2' as RunViewId,
        done: act2Done,
        unlocked: act1Done,
        isCurrent: curActNum === 2,
        label: 'Act 2: Meanings & Root Family',
      },
      {
        num: 3,
        view: 'act3' as RunViewId,
        done: act3Done,
        unlocked: act2Done,
        isCurrent: curActNum === 3,
        label: 'Act 3: Guess Common Imagery',
      },
      {
        num: 4,
        view: 'act4a' as RunViewId,
        done: act4Done,
        unlocked: act3Done,
        isCurrent: curActNum === 4,
        label: 'Act 4: Hunt Variations',
      },
    ];
  }, [currentRunState]);

  const howToText = useMemo(() => {
    if (!currentRun || !currentRunState) return '';
    const v = currentRunState.currentView;
    if (v === 'act1') {
      return 'Tap the real ancient scroll to box the highlighted Hebrew or Greek word below.';
    }
    if (v === 'act4a' || v === 'act4b') {
      return 'Now hunt this variation of the same root word in its original manuscript scroll.';
    }
    if (v === 'act2') {
      return (
        currentRun.act2.howToPlay ||
        (currentRun.act2.mode === 'modeC'
          ? 'Select 3 of the 6 camouflaged words sharing this root skeleton, then tap Graft 3 Roots.'
          : 'Slot 3 of the 6 English meanings into the matching blanked verses, then tap Check Matches.')
      );
    }
    if (v === 'act3') {
      return (
        currentRun.act3.howToPlay ||
        'Guess the single physical image behind all these meanings in 1 tap.'
      );
    }
    return '';
  }, [currentRun, currentRunState]);

  // Action bar state computation (keeps #primary-cta at 0.0px geometry shift)
  const actionBarState = useMemo(() => {
    if (!currentRun || !currentRunState) {
      return {
        visible: false,
        showEscape: false,
        tierCls: '',
        readoutMain: '',
        readoutSub: '',
        ctaText: 'Lock In',
        ctaGreen: false,
        ctaDisabled: true,
      };
    }

    const v = currentRunState.currentView;
    if (v === 'summary') {
      return {
        visible: false,
        showEscape: false,
        tierCls: '',
        readoutMain: '',
        readoutSub: '',
        ctaText: '',
        ctaGreen: false,
        ctaDisabled: true,
      };
    }

    if ((v === 'act1' || v === 'act4a' || v === 'act4b') && huntMeta) {
      const hs = huntMeta.hs;
      if (hs.phase === 'play') {
        return {
          visible: true,
          showEscape: true,
          tierCls: '',
          readoutMain: '',
          readoutSub: '',
          ctaText: 'Lock In',
          ctaGreen: false,
          ctaDisabled: !hs.userBox,
        };
      }
      const res = hs.result;
      const tierCls =
        !res || res.status === 'skipped'
          ? 'tier-miss'
          : res.tier === 'Exact Hit'
            ? 'tier-exact'
            : res.tier === 'Close' || res.tier === 'Nearby'
              ? 'tier-close'
              : 'tier-miss';
      const readoutMain =
        !res || res.status === 'skipped'
          ? 'Revealed · 0 pts'
          : `${res.tier} · +${res.totalPts} pts`;
      const readoutSub =
        !res || res.status === 'skipped'
          ? 'Scroll marked damaged / skipped'
          : res.hintUsed
            ? `${res.accuracyPts}/${res.maxAcc} + ${res.speedPts}/${res.maxSpeed} · Hint (-25% cap)`
            : `Acc ${res.accuracyPts}/${res.maxAcc} · Speed ${res.speedPts}/${res.maxSpeed}`;
      const ctaText =
        v === 'act1'
          ? currentRun.act2.mode === 'modeC'
            ? 'Act 2: Root Tree →'
            : 'Act 2: Meanings →'
          : v === 'act4a'
            ? 'Next Variation →'
            : 'View Summary →';
      return {
        visible: true,
        showEscape: false,
        tierCls,
        readoutMain,
        readoutSub,
        ctaText,
        ctaGreen: true,
        ctaDisabled: false,
      };
    }

    if (v === 'act2') {
      const st = currentRunState.act2;
      if (currentRun.act2.mode === 'modeC') {
        const skel =
          (currentRun.act2.skeletonLetters || []).join(' - ') || currentRun.rootSkeleton;
        if (!st.solved) {
          return {
            visible: true,
            showEscape: false,
            tierCls: st.selectedIds.length === 3 ? 'tier-close' : 'tier-exact',
            readoutMain: `${st.selectedIds.length} / 3 Selected`,
            readoutSub: `1 submission · Root ${skel}`,
            ctaText: 'Graft 3 Roots',
            ctaGreen: false,
            ctaDisabled: st.selectedIds.length < 3,
          };
        }
        return {
          visible: true,
          showEscape: false,
          tierCls: st.correctCount === 3 ? 'tier-exact' : st.correctCount > 0 ? 'tier-close' : 'tier-miss',
          readoutMain: `${st.correctCount}/3 · +${st.score} pts`,
          readoutSub:
            st.correctCount === 3
              ? 'Pure root family grafted'
              : `${3 - st.correctCount} false friend${3 - st.correctCount === 1 ? '' : 's'} picked`,
          ctaText: 'Act 3: Imagery →',
          ctaGreen: true,
          ctaDisabled: false,
        };
      }
      const placedCount = currentRun.act2.slots.filter((sl) => Boolean(st.placements[sl.id])).length;
      if (!st.solved) {
        return {
          visible: true,
          showEscape: false,
          tierCls: placedCount === 3 ? 'tier-close' : 'tier-exact',
          readoutMain: `${placedCount} / 3 Slotted`,
          readoutSub: '1 submission · tap placed to swap',
          ctaText: `Check Matches (${placedCount}/3)`,
          ctaGreen: false,
          ctaDisabled: placedCount < 3,
        };
      }
      return {
        visible: true,
        showEscape: false,
        tierCls: st.correctCount === 3 ? 'tier-exact' : st.correctCount > 0 ? 'tier-close' : 'tier-miss',
        readoutMain: `${st.correctCount}/3 · +${st.score} pts`,
        readoutSub:
          st.correctCount === 3
            ? 'All 3 contexts matched'
            : `${3 - st.correctCount} missed slot${3 - st.correctCount === 1 ? '' : 's'}`,
        ctaText: 'Act 3: Imagery →',
        ctaGreen: true,
        ctaDisabled: false,
      };
    }

    // Act 3
    const st3 = currentRunState.act3;
    if (!st3.solved) {
      return {
        visible: true,
        showEscape: false,
        tierCls: 'tier-close',
        readoutMain: '1-Guess Challenge',
        readoutSub: 'Worth +150 pts',
        ctaText: 'Pick an image ↑',
        ctaGreen: false,
        ctaDisabled: true,
      };
    }
    const rawLabel = currentRun.act3.rootLabel || 'Imagery unlocked';
    const shortSub =
      rawLabel.length > 27 ? `${rawLabel.split('&')[0].trim()} · unlocked` : rawLabel;
    return {
      visible: true,
      showEscape: false,
      tierCls: st3.isCorrect ? 'tier-exact' : 'tier-miss',
      readoutMain: st3.isCorrect ? 'Spot-On · +150 pts' : 'Revealed · +0 pts',
      readoutSub: shortSub,
      ctaText: 'Act 4: Variations →',
      ctaGreen: true,
      ctaDisabled: false,
    };
  }, [currentRun, currentRunState, huntMeta]);

  const openStripZoomModal = useCallback(
    (strip: UnifiedStripCrop, meta: { manuscript: string; date: string; ref: string; originalForm: string; translit: string; provenance?: string }) => {
      void hapticLight();
      setZoomModal({
        title: `${meta.manuscript} · ${meta.ref}`,
        imageUrl: assetUrl(strip.imageUrl),
        width: strip.width || 560,
        height: strip.height || 190,
        box: strip.box || { x: 0.4, y: 0.35, w: 0.15, h: 0.25 },
        originalForm: meta.originalForm,
        translit: meta.translit,
        date: meta.date,
        provenance: meta.provenance,
      });
    },
    [],
  );

  const openHuntZoomModal = useCallback((item: UnifiedHuntItem) => {
    void hapticLight();
    setZoomModal({
      title: `${item.manuscriptTitle} · ${item.reference}`,
      imageUrl: assetUrl(item.imageUrl),
      width: item.imageWidth || 760,
      height: item.imageHeight || 580,
      box: item.bbox || { x: 0.4, y: 0.35, w: 0.15, h: 0.25 },
      originalForm: item.targetOriginal || item.targetDisplay,
      translit: item.transliteration,
      date: item.dateLabel,
      provenance: item.provenance,
    });
  }, []);

  const showChallengeBanner =
    Boolean(challenge) &&
    (challenge?.challengeScore !== undefined || challenge?.challengeStreak !== undefined) &&
    !bannerDismissed;

  const isCurrentRtl = Boolean(
    currentRun &&
      (currentRun.dir === 'rtl' ||
        (huntMeta && /[\u0590-\u05FF]/.test(huntMeta.item.targetDisplay))),
  );
  const dirCls = currentRun?.dir === 'rtl' ? 'script-rtl' : 'script-ltr';

  return (
    <section
      className={`dg-shell dg-shell--unified${flightActive ? ' is-flight-active' : ''}`}
      style={flightActive ? { opacity: 0, pointerEvents: 'none' } : undefined}
      aria-label="Unified Daily Scroll Run"
      data-testid="unified-daily-run-game"
      data-flight-active={flightActive ? 'true' : 'false'}
      data-timer-paused={flightActive || anyModalOpen ? 'true' : 'false'}
    >
      {/* Slim 52px Archival Header */}
      <header className="udr-header">
        <button
          type="button"
          className="dg-back-btn udr-back-btn"
          onClick={() => {
            void hapticLight();
            onClose();
          }}
          aria-label="Back to Home"
          data-testid="udr-back-btn"
        >
          <ChevronLeft size={15} />
          <span className="udr-back-label">Back</span>
        </button>

        <div className="udr-run-switcher" role="group" aria-label="Daily Run switcher">
          {runs.map((r, idx) => {
            const rs = runStates[idx];
            const isAct = idx === activeRunIdx;
            const isDone = Boolean(rs?.act4b.result);
            return (
              <button
                key={r.id}
                type="button"
                className={`udr-run-pill${isAct ? ' is-active' : ''}${isDone ? ' is-done' : ''}`}
                aria-pressed={isAct}
                title={`Run ${r.runNumber}: ${r.word} (${r.phonetic})`}
                onClick={() => switchRun(idx)}
                data-testid={`udr-run-pill-${r.runNumber}`}
              >
                <span className="udr-run-dot" aria-hidden="true" />
                <span>Run {r.runNumber}</span>
              </button>
            );
          })}
        </div>

        <div className="udr-act-progress" role="group" aria-label="4-Act progress">
          {actDots.map((a, i) => (
            <React.Fragment key={a.num}>
              {i > 0 && (
                <span
                  className={`udr-act-connector${actDots[i - 1]?.done ? ' is-done' : ''}`}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                className={`udr-act-dot${a.isCurrent ? ' is-current' : ''}${a.done ? ' is-done' : ''}`}
                title={a.label}
                aria-label={a.label}
                disabled={!a.unlocked && !a.done && !a.isCurrent}
                onClick={() => {
                  if (a.unlocked || a.done) {
                    void hapticLight();
                    navigateView(a.view);
                  }
                }}
                data-testid={`udr-act-dot-${a.num}`}
              >
                {a.num}
              </button>
            </React.Fragment>
          ))}
        </div>

        <div className="udr-header-right">
          <div className="udr-header-score-wrap">
            <span className="udr-header-score" data-testid="udr-header-score">
              {displayedScore.toLocaleString()}
              <span className="udr-header-score-denom">/1k</span>
            </span>
            {scoreDeltaPill && (
              <span
                key={scoreDeltaPill.key}
                className="udr-score-delta-pill"
                data-testid="score-delta-pill"
                aria-live="polite"
              >
                +{scoreDeltaPill.amount}
              </span>
            )}
          </div>

          <span
            className={`udr-streak-badge${streakCount > 0 ? ' is-lit' : ''}`}
            title="Completed runs streak"
            data-testid="udr-streak-badge"
          >
            🔥 {streakCount}
          </span>

          <button
            type="button"
            className="udr-help-btn"
            onClick={() => {
              void hapticLight();
              syncTimer();
              setHelpOpen(true);
            }}
            aria-label="How to play"
            data-testid="udr-help-btn"
          >
            ?
          </button>
        </div>
      </header>

      {/* Optional Friend Challenge Banner */}
      {showChallengeBanner && challenge && (
        <div className="dg-challenge-banner" data-testid="udr-challenge-banner">
          <span className="dg-challenge-banner-text">
            <Sparkles size={13} style={{ flexShrink: 0 }} />
            <span>
              Friend challenge
              {challenge.runNumber ? ` (Run ${challenge.runNumber})` : ''}:{' '}
              {challenge.challengeScore !== undefined && (
                <strong>{challenge.challengeScore.toLocaleString()} / 1,000</strong>
              )}
              {challenge.challengeScore !== undefined && challenge.challengeStreak !== undefined && ' · '}
              {challenge.challengeStreak !== undefined && (
                <strong>🔥 {challenge.challengeStreak} Streak</strong>
              )}
              {' — can you beat it?'}
            </span>
          </span>
          <button
            type="button"
            className="dg-challenge-banner-close"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss challenge banner"
            data-testid="udr-challenge-banner-close"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Loading / Error states */}
      {loading && (
        <div className="dg-loading-state">
          <div className="dg-spinner" />
          <p style={{ margin: 0, fontSize: 14, color: '#5c4d3c' }}>
            Unrolling today&apos;s manuscripts…
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="dg-loading-state">
          <p style={{ margin: 0, fontSize: 14, color: '#8f4023' }}>{error}</p>
          <button type="button" className="udr-btn-secondary" onClick={onClose}>
            Return Home
          </button>
        </div>
      )}

      {/* Main Viewport */}
      {!loading && !error && currentRun && currentRunState && (
        <div className="udr-main-viewport">
          {howToText && (
            <div className="udr-how-to-bar" data-testid="udr-how-to-bar">
              <span className="udr-how-to-tag">How to play</span>
              <span>{howToText}</span>
            </div>
          )}

          {/* ACTS 1 & 4: INTERACTIVE SCROLL HUNT */}
          {isHuntView && huntMeta && (
            <section className="udr-hunt-view" aria-label="Ancient manuscript scroll hunt">
              <div className="udr-prompt-strip" data-testid="udr-prompt-strip">
                <div className="udr-prompt-meta-row">
                  <span className="udr-prompt-ref">
                    {huntMeta.item.reference} · {shortManuscript(huntMeta.item.manuscriptTitle)} (
                    {huntMeta.item.dateLabel})
                  </span>
                  <span className="udr-prompt-act-tag">{huntMeta.label}</span>
                </div>
                <p className="udr-verse-en">
                  {renderHighlightedVerse(
                    huntMeta.item.fullVerseEn,
                    huntMeta.item.highlightTargetEn,
                  )}
                </p>
                <div className="udr-target-word-row">
                  <div className="udr-target-word-left">
                    <span
                      className={`udr-target-display ${isCurrentRtl ? 'script-rtl' : 'script-ltr'}`}
                      dir={isCurrentRtl ? 'rtl' : 'ltr'}
                    >
                      {huntMeta.item.targetDisplay}
                    </span>
                    <span className="udr-target-phonetic-group">
                      <span className="udr-target-translit">{huntMeta.item.transliteration}</span>
                      <span aria-hidden="true">·</span>
                      <span>&ldquo;{huntMeta.item.gloss}&rdquo;</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`udr-listen-btn${speakingTag === 'hunt' ? ' is-speaking' : ''}`}
                    onClick={() =>
                      speakWord(
                        currentRun.speechText || currentRun.phonetic,
                        currentRun.language,
                        'hunt',
                      )
                    }
                    aria-label="Pronounce ancient word"
                    data-testid="udr-hunt-listen-btn"
                  >
                    <Volume2 size={13} aria-hidden="true" />
                    <span>Listen</span>
                  </button>
                </div>
              </div>

              <div ref={stageContainerRef} className="udr-stage-container">
                <canvas
                  ref={stageCanvasRef}
                  className="udr-stage-canvas"
                  data-testid="udr-stage-canvas"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={(e) => finishPointer(e, false)}
                  onPointerCancel={(e) => finishPointer(e, true)}
                  onWheel={handleWheel}
                />

                {showPostPlaceCue && !cueDismissed && huntMeta.hs.phase === 'play' && (
                  <div className="udr-gesture-cue" role="status">
                    <span>Drag box or gold grip to refine · Drag outside or pinch to zoom</span>
                    <button
                      type="button"
                      className="udr-gesture-cue-close"
                      onClick={() => {
                        setCueDismissed(true);
                        setShowPostPlaceCue(false);
                      }}
                      aria-label="Dismiss gesture tip"
                    >
                      ×
                    </button>
                  </div>
                )}

                <div className="udr-stage-top-right">
                  <button
                    type="button"
                    id="hint-btn"
                    className="udr-hint-btn"
                    aria-pressed={huntMeta.hs.hintUsed}
                    disabled={huntMeta.hs.hintUsed || huntMeta.hs.phase !== 'play'}
                    onClick={handleActivateHint}
                    aria-label="Spotlight 1 to 2 lines"
                    data-testid="udr-hint-btn"
                  >
                    {huntMeta.hs.hintUsed ? 'Hint · 1–2 lines' : 'Hint'}
                  </button>

                  <div className="udr-zoom-pill" role="group" aria-label="Manuscript zoom controls">
                    <button
                      type="button"
                      disabled={!zoomUiState.canZoomOut}
                      onClick={() => {
                        const m = getStageMetrics();
                        if (m)
                          setZoomAnchored(
                            cameraRef.current.zoom * 0.78,
                            m.stageW / 2,
                            m.stageH / 2,
                          );
                      }}
                      aria-label="Zoom out"
                    >
                      −
                    </button>
                    <span className="udr-zoom-divider" aria-hidden="true" />
                    <button
                      type="button"
                      className="udr-zoom-reset-btn"
                      disabled={zoomUiState.atDefault}
                      onClick={() => animateCameraTo(1, 0, 0, 200)}
                    >
                      Reset
                    </button>
                    <span className="udr-zoom-divider" aria-hidden="true" />
                    <button
                      type="button"
                      disabled={!zoomUiState.canZoomIn}
                      onClick={() => {
                        const m = getStageMetrics();
                        if (m)
                          setZoomAnchored(
                            cameraRef.current.zoom * 1.3,
                            m.stageW / 2,
                            m.stageH / 2,
                          );
                      }}
                      aria-label="Zoom in"
                    >
                      +
                    </button>
                  </div>
                </div>

                {huntMeta.hs.phase === 'play' && !huntMeta.hs.userBox && (
                  <div className="udr-tap-hint-pill">Tap scroll to place your target box</div>
                )}

                {huntMeta.hs.phase === 'reveal' && huntMeta.item.scholarlyNote && (
                  <div className="udr-reveal-note-wrap">
                    <div className="udr-reveal-note-card">
                      <button
                        type="button"
                        className="udr-reveal-note-toggle"
                        aria-expanded={noteExpanded}
                        onClick={() => setNoteExpanded((p) => !p)}
                      >
                        <span className="udr-reveal-note-preview">
                          Archival note · {shortManuscript(huntMeta.item.manuscriptTitle)} (
                          {huntMeta.item.dateLabel})
                        </span>
                        <span className="udr-reveal-note-caret">
                          {noteExpanded ? 'Hide ▴' : 'Note ▾'}
                        </span>
                      </button>
                      {noteExpanded && (
                        <div className="udr-reveal-note-body">{huntMeta.item.scholarlyNote}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Gamified 70/30 Performance Breakdown Strip on EVERY Hunt Reveal */}
              {huntMeta.hs.phase === 'reveal' && huntMeta.hs.result && (
                <div
                  className="udr-hunt-score-meters"
                  data-testid="hunt-score-meters"
                  aria-live="polite"
                >
                  <div className="udr-meters-top-row">
                    <div className="udr-meters-badges">
                      <span
                        className={`udr-tier-pill ${
                          huntMeta.hs.result.status === 'skipped'
                            ? 'is-miss'
                            : huntMeta.hs.result.tier === 'Exact Hit'
                              ? 'is-exact'
                              : huntMeta.hs.result.tier === 'Close' ||
                                  huntMeta.hs.result.tier === 'Nearby'
                                ? 'is-close'
                                : 'is-miss'
                        }`}
                      >
                        {huntMeta.hs.result.tier}
                      </span>
                      {huntMeta.hs.result.hintUsed && (
                        <span className="udr-hint-cap-tag">Hint -25% cap</span>
                      )}
                    </div>
                    <span className="udr-meters-pts-pill">
                      +{huntMeta.hs.result.totalPts} / {huntMeta.hs.result.maxTotal} pts
                    </span>
                  </div>

                  <div className="udr-meters-grid">
                    <div className="udr-meter-cell">
                      <div className="udr-meter-label-row">
                        <span className="udr-meter-label">Accuracy (70%)</span>
                        <span className="udr-meter-val">
                          {huntMeta.hs.result.accuracyPts}/{huntMeta.hs.result.maxAcc} ·{' '}
                          {huntMeta.hs.result.accPct}%
                        </span>
                      </div>
                      <div className="udr-meter-track">
                        <div
                          className={`udr-meter-fill ${
                            huntMeta.hs.result.accPct >= 80
                              ? 'is-green'
                              : huntMeta.hs.result.accPct >= 40
                                ? 'is-gold'
                                : 'is-terracotta'
                          }`}
                          style={{ width: `${huntMeta.hs.result.accPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="udr-meter-cell">
                      <div className="udr-meter-label-row">
                        <span className="udr-meter-label">Speed (30%)</span>
                        <span className="udr-meter-val">
                          {huntMeta.hs.result.speedPts}/{huntMeta.hs.result.maxSpeed} ·{' '}
                          {huntMeta.hs.result.elapsedSec.toFixed(1)}s
                        </span>
                      </div>
                      <div className="udr-meter-track">
                        <div
                          className="udr-meter-fill is-gold"
                          style={{ width: `${huntMeta.hs.result.speedPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="udr-run-progress-row">
                    <span className="udr-run-progress-label">Run Progress</span>
                    <div className="udr-run-progress-track">
                      <div
                        className="udr-run-progress-fill"
                        style={{ width: `${clamp((currentScore / 1000) * 100, 0, 100)}%` }}
                      />
                    </div>
                    <span className="udr-run-progress-val">
                      {currentScore.toLocaleString()} / 1,000
                    </span>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ACTS 2, 3 & SUMMARY: SCROLLABLE ARCHIVAL WORKSPACE */}
          {!isHuntView && (
            <section
              ref={scrollWorkspaceRef}
              className="udr-scroll-workspace"
              aria-label="Daily run stage workspace"
            >
              <div className="udr-workspace-inner">
                {/* ACT 2: MODE C (6-CARD ROOT TREE) */}
                {currentRunState.currentView === 'act2' &&
                  currentRun.act2.mode === 'modeC' && (
                    <Act2ModeCView
                      run={currentRun}
                      act2={currentRun.act2}
                      st={currentRunState.act2}
                      currentScore={currentScore}
                      dirCls={dirCls}
                      speakingTag={speakingTag}
                      onSpeak={(txt, lang, tag) => speakWord(txt, lang, tag)}
                      onToggleCandidate={handleModeCCandidateClick}
                      onUnselectSlot={handleModeCUnselect}
                      onZoomStrip={openStripZoomModal}
                    />
                  )}

                {/* ACT 2: MODE B (6-TILE CONTEXT MATCH) */}
                {currentRunState.currentView === 'act2' &&
                  currentRun.act2.mode === 'modeB' && (
                    <Act2ModeBView
                      run={currentRun}
                      act2={currentRun.act2}
                      st={currentRunState.act2}
                      currentScore={currentScore}
                      dirCls={dirCls}
                      speakingTag={speakingTag}
                      onSpeak={(txt, lang, tag) => speakWord(txt, lang, tag)}
                      onTileClick={handleModeBTileClick}
                      onSlotClick={handleModeBSlotClick}
                    />
                  )}

                {/* ACT 3: COMMON IMAGERY */}
                {currentRunState.currentView === 'act3' && (
                  <Act3View
                    run={currentRun}
                    st={currentRunState.act3}
                    currentScore={currentScore}
                    dirCls={dirCls}
                    onPick={handleAct3Pick}
                  />
                )}

                {/* ACT 5: SUMMARY */}
                {currentRunState.currentView === 'summary' && (
                  <SummaryView
                    run={currentRun}
                    rs={currentRunState}
                    runs={runs}
                    activeRunIdx={activeRunIdx}
                    totalScore={currentScore}
                    streakCount={streakCount}
                    dirCls={dirCls}
                    onZoomHunt={openHuntZoomModal}
                    onExploreConcordance={() => {
                      void hapticLight();
                      onExploreConcordance({
                        englishWord:
                          currentRun.concordance?.englishQuery || currentRun.hunts.anchor.gloss,
                        originalWord: currentRun.word,
                        transliteration: currentRun.phonetic,
                        gloss: currentRun.hunts.anchor.gloss,
                        strongs: currentRun.strongs,
                        sourceVerseRef: 'From Daily Scroll Run',
                      });
                    }}
                    onOpenShare={() => {
                      void hapticLight();
                      setShareOpen(true);
                    }}
                    onNextRun={() => {
                      const nextIdx = activeRunIdx < runs.length - 1 ? activeRunIdx + 1 : 0;
                      switchRun(nextIdx);
                    }}
                    onReplayRun={handleReplayRun}
                  />
                )}
              </div>
            </section>
          )}

          {/* PERSISTENT FOOTER ACTION BAR (0.0px Geometry Shift on #primary-cta) */}
          {actionBarState.visible && (
            <footer id="action-bar" className="udr-action-bar">
              <div className="udr-action-left-slot">
                {actionBarState.showEscape ? (
                  <button
                    type="button"
                    className="udr-btn-escape"
                    onClick={() => handleHuntLockIn(true)}
                    data-testid="udr-skip-btn"
                  >
                    Can&apos;t find / Damaged
                  </button>
                ) : (
                  <div
                    className={`udr-status-readout ${actionBarState.tierCls}`}
                    aria-live="polite"
                    data-testid="udr-reveal-readout"
                  >
                    <span className="udr-readout-main">{actionBarState.readoutMain}</span>
                    <span className="udr-readout-sub">{actionBarState.readoutSub}</span>
                  </div>
                )}
              </div>

              <div className="udr-action-right-slot">
                <button
                  type="button"
                  id="primary-cta"
                  className={`udr-btn-primary${actionBarState.ctaGreen ? ' is-green' : ''}`}
                  disabled={actionBarState.ctaDisabled}
                  onClick={handlePrimaryCtaClick}
                  data-testid="udr-primary-cta"
                >
                  {actionBarState.ctaText}
                </button>
              </div>
            </footer>
          )}
        </div>
      )}

      {/* First-Visit Interactive Orientation / ? Help Modal (Portaled to document.body) */}
      {visibleHelpOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="dg-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="udr-help-modal-title"
            data-testid="udr-help-modal"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                void hapticLight();
                dismissHelp();
              }
            }}
          >
            <div className="dg-modal-panel" onClick={(e) => e.stopPropagation()}>
              <div className="dg-modal-header">
                <h2 className="dg-modal-title" id="udr-help-modal-title">
                  How to Play the Daily Scroll Run
                </h2>
                <button
                  ref={helpCloseBtnRef}
                  type="button"
                  className="dg-modal-close"
                  onClick={() => {
                    void hapticLight();
                    dismissHelp();
                  }}
                  aria-label="Close help"
                  data-testid="udr-help-close"
                >
                  <X size={17} />
                </button>
              </div>

              <ul className="dg-help-list">
                <li>
                  <strong>Act 1 · Anchor Hunt (250 pts):</strong> Spot the highlighted word on the
                  zoomed-out manuscript scroll (<code>175</code> accuracy + <code>75</code> speed;
                  full speed &le; 6s, tapers 6s–28s). Using <strong>Hint</strong> spotlights 1–2
                  lines and caps accuracy at 75% (<strong>-25% cap</strong>).
                </li>
                <li>
                  <strong>Act 2 · Root Tree or Context Match (200 pts):</strong> Pick 3 of 6
                  camouflaged root siblings (<strong>Mode C</strong>) or slot 3 of 6 English meanings
                  into fresh verses (<strong>Mode B</strong>). Single submission:{' '}
                  <code>200</code> (3/3), <code>110</code> (2/3), <code>40</code> (1/3),{' '}
                  <code>0</code> (0/3).
                </li>
                <li>
                  <strong>Act 3 · Common Imagery (150 pts):</strong> Pick the single physical image
                  behind the word in 1 guess.
                </li>
                <li>
                  <strong>Act 4 · Hunt Fresh Variations (400 pts):</strong> Fly through the 3D
                  cosmic scrolls to 2 never-before-seen manuscripts (<code>140</code> accuracy +{' '}
                  <code>60</code> speed each; timer stays paused until the scroll opens). Use{' '}
                  <strong>Can&apos;t find / Damaged</strong> if needed.
                </li>
              </ul>

              <button
                type="button"
                className="dg-modal-btn-primary is-green"
                onClick={() => {
                  void hapticLight();
                  dismissHelp();
                }}
                data-testid="udr-help-start-btn"
              >
                Start Scroll Run
              </button>
            </div>
          </div>,
          document.body,
        )}

      {/* Tap-to-Zoom Manuscript Witness Modal (Portaled to document.body) */}
      {zoomModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="dg-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="udr-zoom-modal-title"
            data-testid="udr-zoom-modal"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                void hapticLight();
                setZoomModal(null);
              }
            }}
          >
            <div className="dg-modal-panel" onClick={(e) => e.stopPropagation()}>
              <div className="dg-modal-header">
                <h2 className="dg-modal-title" id="udr-zoom-modal-title">
                  {zoomModal.title}
                </h2>
                <button
                  ref={zoomCloseBtnRef}
                  type="button"
                  className="dg-modal-close"
                  onClick={() => {
                    void hapticLight();
                    setZoomModal(null);
                  }}
                  aria-label="Close zoom view"
                  data-testid="udr-zoom-close"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="udr-scroll-frame" style={{ cursor: 'default' }}>
                <img
                  src={zoomModal.imageUrl}
                  width={zoomModal.width}
                  height={zoomModal.height}
                  alt={zoomModal.title}
                />
                <span
                  className="udr-scroll-box is-green"
                  style={{
                    left: `${(zoomModal.box.x * 100).toFixed(2)}%`,
                    top: `${(zoomModal.box.y * 100).toFixed(2)}%`,
                    width: `${(zoomModal.box.w * 100).toFixed(2)}%`,
                    height: `${(zoomModal.box.h * 100).toFixed(2)}%`,
                  }}
                />
              </div>

              <div className="udr-provenance-line">
                <span className="udr-form-chip">
                  {zoomModal.originalForm} ({zoomModal.translit})
                </span>
                <span>{zoomModal.date}</span>
              </div>

              {zoomModal.provenance && (
                <p style={{ margin: 0, fontSize: 12.5, color: '#5c4d3c', lineHeight: 1.4 }}>
                  {zoomModal.provenance}
                </p>
              )}
            </div>
          </div>,
          document.body,
        )}

      {/* Share & Friend Challenge Modal */}
      <DailyShareModal
        isOpen={shareOpen}
        payload={sharePayload}
        challengeUrl={challengeUrl}
        onClose={() => setShareOpen(false)}
      />
    </section>
  );
};

// ===========================================================================
// SUB-VIEWS: ACT 2 MODE C, ACT 2 MODE B, ACT 3, SUMMARY
// ===========================================================================

interface StepScoreBannerProps {
  stepLabel: string;
  subLabel: string;
  points: number;
  maxPoints: number;
  currentScore: number;
}

const StepScoreBanner: React.FC<StepScoreBannerProps> = ({
  stepLabel,
  subLabel,
  points,
  maxPoints,
  currentScore,
}) => {
  const pct = maxPoints > 0 ? Math.round((points / maxPoints) * 100) : 0;
  const toneCls = pct >= 80 ? 'is-exact' : points > 0 ? 'is-close' : 'is-miss';
  return (
    <div
      className={`udr-step-score-banner ${toneCls}`}
      data-testid="step-score-banner"
      aria-live="polite"
    >
      <div className="udr-step-banner-top">
        <div className="udr-step-banner-meta">
          <span className="udr-step-banner-eyebrow">{stepLabel}</span>
          <span className="udr-step-banner-sub">{subLabel}</span>
        </div>
        <div className="udr-step-banner-pts">
          +{points} <span className="udr-step-banner-max">/ {maxPoints} pts</span>
        </div>
      </div>

      <div className="udr-run-progress-row">
        <span className="udr-run-progress-label">Run Progress</span>
        <div className="udr-run-progress-track">
          <div
            className="udr-run-progress-fill"
            style={{ width: `${clamp((currentScore / 1000) * 100, 0, 100)}%` }}
          />
        </div>
        <span className="udr-run-progress-val">{currentScore.toLocaleString()} / 1,000</span>
      </div>
    </div>
  );
};

interface Act2ModeCViewProps {
  run: UnifiedDailyRun;
  act2: UnifiedAct2ModeC;
  st: Act2State;
  currentScore: number;
  dirCls: string;
  speakingTag: string | null;
  onSpeak: (text: string, lang: string, tag: string) => void;
  onToggleCandidate: (candId: string) => void;
  onUnselectSlot: (candId: string) => void;
  onZoomStrip: (
    strip: UnifiedStripCrop,
    meta: {
      manuscript: string;
      date: string;
      ref: string;
      originalForm: string;
      translit: string;
    },
  ) => void;
}

const Act2ModeCView: React.FC<Act2ModeCViewProps> = ({
  run,
  act2,
  st,
  currentScore,
  dirCls,
  speakingTag,
  onSpeak,
  onToggleCandidate,
  onUnselectSlot,
  onZoomStrip,
}) => {
  const candMap = useMemo(
    () => new Map(act2.candidates.map((c) => [c.id, c])),
    [act2.candidates],
  );
  const anchorStrip = act2.anchor?.stripCrop || run.hunts.anchor.stripCrop;
  const skelText = (act2.skeletonLetters || []).join(' - ') || run.rootSkeleton;

  const branchStrokeColor = (idx: number): string => {
    const cid = st.selectedIds[idx];
    if (!cid) return '#C4B08A';
    if (!st.solved) return '#B6862C';
    const cand = candMap.get(cid);
    return cand?.isSibling ? '#3F6A47' : '#B85232';
  };

  return (
    <>
      <section className="udr-card udr-tree-root-card">
        <div className="udr-meta-eyebrow">
          <span>Act 2 · Root Family Tree · {run.strongs}</span>
          <button
            type="button"
            className={`udr-listen-btn${speakingTag === 'act2-c' ? ' is-speaking' : ''}`}
            onClick={() => onSpeak(run.speechText || run.phonetic, run.language, 'act2-c')}
          >
            <Volume2 size={13} aria-hidden="true" />
            <span>{run.phonetic}</span>
          </button>
        </div>

        {anchorStrip && (
          <button
            type="button"
            className="udr-scroll-frame"
            title="Tap to inspect manuscript close-up"
            onClick={() =>
              onZoomStrip(anchorStrip, {
                manuscript: act2.anchor?.manuscript || run.hunts.anchor.manuscriptTitle,
                date: act2.anchor?.date || run.hunts.anchor.dateLabel,
                ref: act2.anchor?.ref || run.hunts.anchor.reference,
                originalForm: act2.anchor?.originalForm || run.hunts.anchor.targetOriginal,
                translit: act2.anchor?.translit || run.phonetic,
              })
            }
            data-testid="udr-act2-anchor-zoom-btn"
          >
            <img
              src={assetUrl(anchorStrip.imageUrl)}
              width={anchorStrip.width || 560}
              height={anchorStrip.height || 190}
              alt={run.hunts.anchor.manuscriptTitle || 'Manuscript strip'}
            />
            <span
              className="udr-scroll-box is-green"
              style={{
                left: `${((anchorStrip.box?.x ?? 0.4) * 100).toFixed(2)}%`,
                top: `${((anchorStrip.box?.y ?? 0.35) * 100).toFixed(2)}%`,
                width: `${((anchorStrip.box?.w ?? 0.15) * 100).toFixed(2)}%`,
                height: `${((anchorStrip.box?.h ?? 0.25) * 100).toFixed(2)}%`,
              }}
            />
            <span className="udr-scroll-zoom-hint">Zoom</span>
          </button>
        )}

        <div className="udr-provenance-line">
          <span className="udr-form-chip">
            <span className={dirCls} style={{ fontSize: 17 }}>
              {run.word}
            </span>{' '}
            · Skeleton {skelText}
          </span>
          <span style={{ fontSize: 11.5 }}>
            &ldquo;{run.hunts.anchor.gloss}&rdquo; ({run.hunts.anchor.reference})
          </span>
        </div>

        {/* 1 stem at top anchor branching downward into 3 graft slots */}
        <svg
          className="udr-tree-connector-svg"
          viewBox="0 0 340 34"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M170 2 V14"
            fill="none"
            stroke="#3F6A47"
            strokeWidth="2.4"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M170 14 C170 24, 56 18, 56 32"
            fill="none"
            stroke={branchStrokeColor(0)}
            strokeWidth={st.selectedIds.length >= 1 ? 2.4 : 1.8}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M170 14 V32"
            fill="none"
            stroke={branchStrokeColor(1)}
            strokeWidth={st.selectedIds.length >= 2 ? 2.4 : 1.8}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M170 14 C170 24, 284 18, 284 32"
            fill="none"
            stroke={branchStrokeColor(2)}
            strokeWidth={st.selectedIds.length >= 3 ? 2.4 : 1.8}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        <div className="udr-tree-branch-slots">
          {[0, 1, 2].map((slotIdx) => {
            const cid = st.selectedIds[slotIdx];
            const cand = cid ? candMap.get(cid) : undefined;
            const slotCls = !cand
              ? ''
              : !st.solved
                ? 'is-selected-slot'
                : cand.isSibling
                  ? 'is-filled'
                  : 'is-trap-slot';
            const canUnselect = Boolean(cand && !st.solved);
            return (
              <div
                key={slotIdx}
                className={`udr-branch-slot-pill ${slotCls}`}
                role={canUnselect ? 'button' : undefined}
                tabIndex={canUnselect ? 0 : undefined}
                title={canUnselect ? 'Tap to remove' : undefined}
                onClick={() => {
                  if (cand && !st.solved) onUnselectSlot(cand.id);
                }}
                onKeyDown={(e) => {
                  if (cand && !st.solved && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onUnselectSlot(cand.id);
                  }
                }}
              >
                {cand ? (
                  <>
                    <span className={`udr-branch-slot-script ${dirCls}`}>{cand.script}</span>
                    <span className="udr-branch-slot-gloss">{cand.gloss}</span>
                  </>
                ) : (
                  <span>Branch {slotIdx + 1}</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="udr-candidate-grid" data-testid="udr-modec-grid">
        {act2.candidates.map((cand) => {
          const isSelected = st.selectedIds.includes(cand.id);
          const showLens = st.solved;
          let cls = '';
          let badgeText = '';
          let badgeCls = '';

          if (!st.solved) {
            if (isSelected) {
              cls = 'is-selected';
              badgeText = 'Selected';
              badgeCls = 'is-selected-badge';
            }
          } else if (cand.isSibling && isSelected) {
            cls = 'is-grafted';
            badgeText = '✓ Grafted';
            badgeCls = 'is-green';
          } else if (cand.isSibling && !isSelected) {
            cls = 'is-missed-sibling';
            badgeText = 'Missed Sibling';
            badgeCls = 'is-gold';
          } else if (!cand.isSibling && isSelected) {
            cls = 'is-false-friend';
            badgeText = '✕ Trap';
            badgeCls = 'is-terracotta';
          } else {
            cls = 'is-false-avoided';
            badgeText = '✕ False friend';
            badgeCls = 'is-terracotta-muted';
          }

          const segments =
            cand.segments && cand.segments.length > 0
              ? cand.segments
              : [{ text: cand.script, role: cand.isSibling ? ('root' as const) : ('affix' as const) }];

          return (
            <button
              key={cand.id}
              type="button"
              className={`udr-candidate-card ${cls}`}
              disabled={st.solved}
              onClick={() => onToggleCandidate(cand.id)}
              data-testid={`udr-cand-${cand.id}`}
            >
              <div className="udr-candidate-top-row">
                <div className={`udr-candidate-script ${dirCls}${showLens ? ' show-lens' : ''}`}>
                  {segments.map((seg, sIdx) => {
                    const role = seg.role || (seg.isRoot ? 'root' : 'affix');
                    const segCls =
                      role === 'root'
                        ? 'seg-root'
                        : role === 'shared'
                          ? 'seg-shared'
                          : role === 'mismatch'
                            ? 'seg-mismatch'
                            : 'seg-affix';
                    return (
                      <span key={sIdx} className={segCls}>
                        {seg.text}
                      </span>
                    );
                  })}
                </div>
                {badgeText && (
                  <span className={`udr-candidate-badge ${badgeCls}`}>{badgeText}</span>
                )}
              </div>
              <div className="udr-candidate-translit">{cand.translit}</div>
              <div className="udr-candidate-gloss">{cand.gloss}</div>
              {st.solved && cand.why && <div className="udr-candidate-why">{cand.why}</div>}
            </button>
          );
        })}
      </section>

      {st.solved && (
        <>
          <StepScoreBanner
            stepLabel="Act 2 · Root Family Tree"
            subLabel={`${st.correctCount} / 3 True Root Siblings`}
            points={st.score}
            maxPoints={200}
            currentScore={currentScore}
          />
          <div className="udr-insight-box" aria-live="polite">
            <span className="udr-insight-label">
              {st.correctCount === 3 ? '✓' : '•'} Root Skeleton {skelText} · {act2.rootLabel || ''}
            </span>
            <div>{act2.revealInsight}</div>
          </div>
        </>
      )}
    </>
  );
};

interface Act2ModeBViewProps {
  run: UnifiedDailyRun;
  act2: UnifiedAct2ModeB;
  st: Act2State;
  currentScore: number;
  dirCls: string;
  speakingTag: string | null;
  onSpeak: (text: string, lang: string, tag: string) => void;
  onTileClick: (tileId: string) => void;
  onSlotClick: (slotId: string) => void;
}

const Act2ModeBView: React.FC<Act2ModeBViewProps> = ({
  run,
  act2,
  st,
  currentScore,
  dirCls,
  speakingTag,
  onSpeak,
  onTileClick,
  onSlotClick,
}) => {
  const tileMap = useMemo(() => new Map(act2.tiles.map((t) => [t.id, t])), [act2.tiles]);
  const usedTileIds = useMemo(
    () => new Set(Object.values(st.placements).filter(Boolean)),
    [st.placements],
  );
  const decoyExplainItems = useMemo(
    () => act2.tiles.filter((t) => t.isDecoy && t.decoyExplain),
    [act2.tiles],
  );

  return (
    <>
      <section className="udr-card">
        <div className="udr-meta-eyebrow">
          <span>
            Act 2 · {act2.title || 'Context Sense Match'} · {run.strongs}
          </span>
          <button
            type="button"
            className={`udr-listen-btn${speakingTag === 'act2-b' ? ' is-speaking' : ''}`}
            onClick={() => onSpeak(run.speechText || run.phonetic, run.language, 'act2-b')}
          >
            <Volume2 size={13} aria-hidden="true" />
            <span>Listen</span>
          </button>
        </div>
        <div className="udr-word-anchor-row">
          <div>
            <span className={`udr-anchor-word-big ${dirCls}`}>{run.word}</span>
            <span className="udr-anchor-phonetic">{run.phonetic}</span>
          </div>
          <span className="udr-form-chip">Root {run.rootSkeleton || ''}</span>
        </div>
      </section>

      <section className="udr-tile-bank-card">
        <div className="udr-tile-bank-label">
          <span>
            {act2.tiles.length} Meaning Tiles (3 Fit · {act2.tiles.length - 3} Decoys)
          </span>
          <span>
            {st.solved
              ? `${st.correctCount} / 3 Matched`
              : st.selectedTileId
                ? 'Tap a _____ blank ↓'
                : st.activeSlotId
                  ? 'Tap a tile above ↑'
                  : 'Tap tile ↔ tap blank'}
          </span>
        </div>
        <div className="udr-tile-grid" data-testid="udr-modeb-tiles">
          {act2.tiles.map((t) => {
            const isSel = st.selectedTileId === t.id && !st.solved;
            const isUsed = usedTileIds.has(t.id) && !st.solved;
            const isDecoyDone = st.solved && t.isDecoy;
            const isCorrectUsed =
              st.solved &&
              !t.isDecoy &&
              act2.slots.some((sl) => sl.correctTileId === t.id && st.placements[sl.id] === t.id);
            const cls = isSel
              ? 'is-selected'
              : isDecoyDone
                ? 'is-decoy-revealed'
                : isCorrectUsed
                  ? 'is-correct-tile'
                  : isUsed
                    ? 'is-used'
                    : '';
            return (
              <button
                key={t.id}
                type="button"
                className={`udr-meaning-tile ${cls}`}
                disabled={st.solved}
                onClick={() => onTileClick(t.id)}
                data-testid={`udr-tile-${t.id}`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="udr-match-slots-list" data-testid="udr-modeb-slots">
        {act2.slots.map((sl) => {
          const placedId = st.placements[sl.id];
          const placedTile = placedId ? tileMap.get(placedId) : undefined;
          const correctTile = tileMap.get(sl.correctTileId);
          const isSlotRight = st.solved && placedId === sl.correctTileId;
          const isSlotWrong = st.solved && placedId !== sl.correctTileId;
          const isActiveSlot = st.activeSlotId === sl.id && !st.solved;

          const cardCls = isSlotRight
            ? 'is-correct'
            : isSlotWrong
              ? 'is-wrong'
              : isActiveSlot
                ? 'is-active-slot'
                : st.selectedTileId && !st.solved
                  ? 'is-target-ready'
                  : '';
          const chipCls = isSlotRight
            ? 'is-correct-chip'
            : isSlotWrong
              ? 'is-wrong-chip'
              : isActiveSlot
                ? 'is-active-target'
                : placedTile
                  ? 'is-filled'
                  : '';
          const blankLabel = st.solved
            ? `${isSlotRight ? '✓ ' : '✕ '}${placedTile ? placedTile.label : '_____'}`
            : placedTile
              ? placedTile.label
              : '_____';

          return (
            <article key={sl.id} className={`udr-match-slot-card ${cardCls}`}>
              <div className="udr-meta-eyebrow" style={{ marginBottom: 0 }}>
                <span>
                  {sl.manuscript || 'New Testament Witness'}
                  {sl.date ? ` · ${sl.date}` : ''}
                </span>
                <span>{sl.ref}</span>
              </div>
              <div className="udr-provenance-line">
                <span className="udr-form-chip">
                  <span className={dirCls} style={{ fontSize: 15 }}>
                    {sl.originalForm}
                  </span>{' '}
                  · {sl.translit}
                </span>
                {sl.morphHint && (
                  <span style={{ fontSize: 11, color: '#7b6b58' }}>{sl.morphHint}</span>
                )}
              </div>
              <p className="udr-verse-blank-line">
                &ldquo;{sl.textBefore}
                <button
                  type="button"
                  className={`udr-blank-slot-btn ${chipCls}`}
                  disabled={st.solved}
                  onClick={() => onSlotClick(sl.id)}
                  aria-label={
                    placedTile
                      ? `Filled with ${placedTile.label}. Tap to unslot.`
                      : `Blank verse slot for ${sl.ref}`
                  }
                  data-testid={`udr-slot-${sl.id}`}
                >
                  {blankLabel}
                </button>
                {isSlotWrong && correctTile && (
                  <span className="udr-slot-correction">✓ {correctTile.label}</span>
                )}
                {sl.textAfter}&rdquo;
              </p>
            </article>
          );
        })}
      </section>

      {st.solved && (
        <>
          <StepScoreBanner
            stepLabel="Act 2 · Context Sense Match"
            subLabel={`${st.correctCount} / 3 Verses Matched`}
            points={st.score}
            maxPoints={200}
            currentScore={currentScore}
          />
          <div className="udr-insight-box" aria-live="polite">
            <span className="udr-insight-label">
              {st.correctCount === 3 ? '✓' : '•'} Context Sense Connection
            </span>
            <div>{act2.revealInsight}</div>
            {decoyExplainItems.length > 0 && (
              <ul className="udr-decoy-explain-list">
                {decoyExplainItems.map((t) => (
                  <li key={t.id}>
                    <strong>&ldquo;{t.label}&rdquo;:</strong> {t.decoyExplain}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </>
  );
};

interface Act3ViewProps {
  run: UnifiedDailyRun;
  st: Act3State;
  currentScore: number;
  dirCls: string;
  onPick: (optionId: string, isCorrect: boolean) => void;
}

const Act3View: React.FC<Act3ViewProps> = ({ run, st, currentScore, dirCls, onPick }) => {
  const a3 = run.act3;
  const recapItems = useMemo(() => {
    if (a3.recapChips && a3.recapChips.length > 0) return a3.recapChips;
    if (run.act2.mode === 'modeC') {
      return run.act2.candidates
        .filter((c) => c.isSibling)
        .map((c) => `${c.script} (${c.gloss})`);
    }
    const tileMap = new Map(run.act2.tiles.map((t) => [t.id, t]));
    return run.act2.slots.map(
      (sl) => `${sl.ref} · "${tileMap.get(sl.correctTileId)?.label || ''}"`,
    );
  }, [a3.recapChips, run.act2]);

  return (
    <>
      <section className="udr-card">
        <div className="udr-meta-eyebrow">
          <span>Act 3 · Common Physical Imagery · {run.strongs}</span>
          <span className="udr-form-chip">
            <span className={dirCls} style={{ fontSize: 14 }}>
              {run.word}
            </span>{' '}
            · {run.phonetic}
          </span>
        </div>
        <div className="udr-recap-strip" style={{ marginBottom: 8 }}>
          {recapItems.map((txt, i) => (
            <span key={i} className="udr-recap-chip">
              {txt}
            </span>
          ))}
        </div>
        <h2 className="udr-act3-prompt">{a3.prompt}</h2>
      </section>

      <section className="udr-imagery-options" data-testid="udr-act3-options">
        {a3.options.map((opt) => {
          let cls = '';
          let tagText = '';
          let tagCls = '';
          if (st.solved) {
            if (opt.isCorrect) {
              cls = 'is-correct';
              tagText = '✓ Common Image';
              tagCls = 'is-green';
            } else if (st.pickedOptionId === opt.id) {
              cls = 'is-wrong';
              tagText = '✕ Not this one';
              tagCls = 'is-terracotta';
            } else {
              cls = 'is-muted';
            }
          }
          return (
            <button
              key={opt.id}
              type="button"
              className={`udr-imagery-btn ${cls}`}
              disabled={st.solved}
              onClick={() => onPick(opt.id, opt.isCorrect)}
              data-testid={`udr-act3-opt-${opt.id}`}
            >
              <span>{opt.label}</span>
              {tagText && <span className={`udr-imagery-tag ${tagCls}`}>{tagText}</span>}
            </button>
          );
        })}
      </section>

      {st.solved && (
        <>
          <StepScoreBanner
            stepLabel="Act 3 · Common Physical Imagery"
            subLabel={st.isCorrect ? 'Spot-On · 1-Guess Bonus' : 'Imagery Unlocked'}
            points={st.score}
            maxPoints={150}
            currentScore={currentScore}
          />
          <div className="udr-insight-box" aria-live="polite">
            <span className="udr-insight-label">Lexicon Insight · {a3.rootLabel || ''}</span>
            <div>{a3.insight}</div>
          </div>
        </>
      )}
    </>
  );
};

interface SummaryViewProps {
  run: UnifiedDailyRun;
  rs: RunState;
  runs: UnifiedDailyRun[];
  activeRunIdx: number;
  totalScore: number;
  streakCount: number;
  dirCls: string;
  onZoomHunt: (item: UnifiedHuntItem) => void;
  onExploreConcordance: () => void;
  onOpenShare: () => void;
  onNextRun: () => void;
  onReplayRun: () => void;
}

const SummaryView: React.FC<SummaryViewProps> = ({
  run,
  rs,
  runs,
  activeRunIdx,
  totalScore,
  streakCount,
  dirCls,
  onZoomHunt,
  onExploreConcordance,
  onOpenShare,
  onNextRun,
  onReplayRun,
}) => {
  const s1 = rs.act1.result ? rs.act1.result.totalPts : 0;
  const s2 = rs.act2.solved ? rs.act2.score : 0;
  const s3 = rs.act3.solved ? rs.act3.score : 0;
  const s4a = rs.act4a.result ? rs.act4a.result.totalPts : 0;
  const s4b = rs.act4b.result ? rs.act4b.result.totalPts : 0;

  const scrolls = [
    { tag: 'Anchor', item: run.hunts.anchor },
    { tag: 'Var 4A', item: run.hunts.varA },
    { tag: 'Var 4B', item: run.hunts.varB },
  ];

  const rows = [
    {
      pip: '1',
      title: 'Act 1 · Anchor Scroll Hunt',
      sub: `${run.hunts.anchor.reference} (${run.hunts.anchor.targetDisplay})`,
      pts: s1,
      max: 250,
    },
    {
      pip: '2',
      title: run.act2Mode === 'modeC' ? 'Act 2 · Root Family Tree' : 'Act 2 · Context Sense Match',
      sub: run.act2Mode === 'modeC' ? `Root ${run.rootSkeleton}` : '3 fresh NT contexts',
      pts: s2,
      max: 200,
    },
    {
      pip: '3',
      title: 'Act 3 · Common Imagery',
      sub: run.act3.rootLabel || 'Physical root image',
      pts: s3,
      max: 150,
    },
    {
      pip: '4A',
      title: 'Act 4A · Variation Hunt 1',
      sub: `${run.hunts.varA.reference} ("${run.hunts.varA.gloss}")`,
      pts: s4a,
      max: 200,
    },
    {
      pip: '4B',
      title: 'Act 4B · Variation Hunt 2',
      sub: `${run.hunts.varB.reference} ("${run.hunts.varB.gloss}")`,
      pts: s4b,
      max: 200,
    },
  ];

  const nextRunIdx = activeRunIdx < runs.length - 1 ? activeRunIdx + 1 : 0;
  const nextBtnLabel =
    activeRunIdx < runs.length - 1
      ? `Next: Run ${runs[nextRunIdx]?.runNumber ?? 1} →`
      : 'Play Run 1 →';
  const totalUses = run.concordance?.totalOccurrences || run.totalOccurrences || 0;

  return (
    <div className="udr-summary-wrap" data-testid="udr-summary-view">
      <section className="udr-hero-score-block">
        <div className="udr-hero-eyebrow">
          Run {run.runNumber} Complete ·{' '}
          <span className={dirCls} style={{ fontSize: 13 }}>
            {run.word}
          </span>{' '}
          ({run.phonetic})
        </div>
        <div className="udr-hero-score">
          {totalScore.toLocaleString()} <span className="udr-denom">/ 1,000</span>
        </div>
        <div className="udr-hero-meta-row">
          <span className="udr-hero-rank">{getRankTitle(totalScore)}</span>
          <span className="udr-streak-badge is-lit">🔥 {streakCount} Run Streak</span>
        </div>
        <div className="udr-run-progress-row" style={{ marginTop: 10 }}>
          <span className="udr-run-progress-label">Accuracy 70% · Speed 30%</span>
          <div className="udr-run-progress-track">
            <div
              className="udr-run-progress-fill"
              style={{ width: `${clamp((totalScore / 1000) * 100, 0, 100)}%` }}
            />
          </div>
        </div>
      </section>

      <section>
        <h2 className="udr-section-heading">All 3 Original Scrolls</h2>
        <div className="udr-summary-scrolls-grid">
          {scrolls.map((s) => {
            const it = s.item;
            const box = it.bbox || { x: 0.4, y: 0.35, w: 0.15, h: 0.25 };
            return (
              <button
                key={it.id}
                type="button"
                className="udr-summary-scroll-card"
                onClick={() => onZoomHunt(it)}
                title={`Tap to inspect ${it.reference}`}
                data-testid={`udr-summary-scroll-${s.tag.toLowerCase().replace(/\s+/g, '-')}`}
              >
                <div style={{ position: 'relative', width: '100%', background: '#E2D3B5', lineHeight: 0 }}>
                  <img
                    src={assetUrl(it.imageUrl)}
                    width={it.imageWidth || 760}
                    height={it.imageHeight || 580}
                    style={{ display: 'block', width: '100%', height: 'auto' }}
                    alt={`${it.manuscriptTitle} ${it.reference}`}
                  />
                  <span
                    className="udr-scroll-box is-green"
                    style={{
                      left: `${(box.x * 100).toFixed(2)}%`,
                      top: `${(box.y * 100).toFixed(2)}%`,
                      width: `${(box.w * 100).toFixed(2)}%`,
                      height: `${(box.h * 100).toFixed(2)}%`,
                    }}
                  />
                </div>
                <div className="udr-summary-scroll-caption">
                  <span className="udr-summary-scroll-ref">
                    {s.tag} · {it.reference}
                  </span>
                  <span className="udr-summary-scroll-gloss">&ldquo;{it.gloss}&rdquo;</span>
                  <span className="udr-summary-scroll-ms">{shortManuscript(it.manuscriptTitle)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="udr-section-heading">4-Act Score Breakdown</h2>
        <div className="udr-breakdown-list">
          {rows.map((r) => {
            const pct = r.pts / r.max;
            const pipCls = pct >= 0.8 ? '' : pct > 0 ? 'is-warn' : 'is-miss';
            return (
              <div key={r.pip} className="udr-breakdown-row">
                <div className="udr-breakdown-left">
                  <span className={`udr-breakdown-pip ${pipCls}`}>{r.pip}</span>
                  <div className="udr-breakdown-info">
                    <div className="udr-breakdown-title">{r.title}</div>
                    <div className="udr-breakdown-sub">{r.sub}</div>
                  </div>
                </div>
                <div className="udr-breakdown-pts">
                  {r.pts} / {r.max}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <button
        type="button"
        className="udr-concordance-launch-btn"
        onClick={onExploreConcordance}
        data-testid="udr-open-concordance-btn"
      >
        <span>
          📖 Explore {run.word} in Concordance ({totalUses} uses)
        </span>
        <span aria-hidden="true">→</span>
      </button>

      <div className="udr-summary-actions">
        <button
          type="button"
          className="udr-btn-secondary"
          onClick={onOpenShare}
          data-testid="udr-open-share-btn"
        >
          <Share2 size={14} />
          <span>Share Daily Run</span>
        </button>
        <button
          type="button"
          className="udr-btn-primary is-green"
          onClick={onNextRun}
          data-testid="udr-play-next-run-btn"
        >
          {nextBtnLabel}
        </button>
      </div>

      <div style={{ textAlign: 'center' }}>
        <button
          type="button"
          className="udr-btn-secondary"
          style={{ height: 36, fontSize: 12, padding: '0 14px' }}
          onClick={onReplayRun}
          data-testid="udr-replay-run-btn"
        >
          ↺ Replay Run {run.runNumber}
        </button>
      </div>
    </div>
  );
};

export default UnifiedDailyRunGame;
