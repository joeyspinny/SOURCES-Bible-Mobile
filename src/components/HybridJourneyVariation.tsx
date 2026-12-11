import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Volume2, X } from 'lucide-react';
import type {
  DailyFlightSpec,
  DailyPuzzleBundle,
  UnifiedAct2ModeC,
  UnifiedDailyRun,
  UnifiedHuntItem,
  UnifiedStripCrop,
} from '../types/dailyGames';
import type { WordSearchQuery } from '../types/mobile';
import { assetUrl } from '../utils/assetUrl';
import { FALLBACK_UNIFIED_RUNS } from '../utils/dailyGamesApi';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';

export interface HybridJourneyVariationProps {
  bundle: DailyPuzzleBundle | null;
  flightActive: boolean;
  replayCueNonce: number;
  allModesDone: boolean;
  onStartFlight: (spec: Omit<DailyFlightSpec, 'active'>) => void;
  onCompleteMode: (meta: { score: number; elapsedSec: number }) => void;
  onExploreConcordance: (query: WordSearchQuery) => void;
  onNextMode: () => void;
  onGoToVote: () => void;
}

type JourneyViewId = 'landing' | 'act1' | 'act2' | 'act3' | 'act4a' | 'act4b' | 'summary';
type HuntKey = 'act1' | 'act4a' | 'act4b';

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
  flightSeen: boolean;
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

const MIN_ZOOM = 0.9;
const MAX_ZOOM = 4.5;
const ACT2_SCORE_TABLE = [0, 40, 110, 200] as const;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function createHuntState(): HuntState {
  return {
    phase: 'play',
    userBox: null,
    hintUsed: false,
    result: null,
    elapsedMs: 0,
    flightSeen: false,
  };
}

function shortManuscript(title: string): string {
  if (!title) return '';
  if (title.includes('Isaiah')) return '1QIsaᵃ';
  if (title.includes('Leningrad')) return 'Leningrad Codex';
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

  if (hintUsed) accRatio = Math.min(accRatio, 0.75);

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

export const HybridJourneyVariation: React.FC<HybridJourneyVariationProps> = ({
  bundle,
  flightActive,
  replayCueNonce,
  allModesDone,
  onStartFlight,
  onCompleteMode,
  onExploreConcordance,
  onNextMode,
  onGoToVote,
}) => {
  const run = useMemo<UnifiedDailyRun>(() => {
    return bundle?.unifiedRuns?.[0] ?? FALLBACK_UNIFIED_RUNS[0];
  }, [bundle]);

  const [view, setView] = useState<JourneyViewId>('landing');
  const [act1, setAct1] = useState<HuntState>(createHuntState);
  const [act4a, setAct4a] = useState<HuntState>(createHuntState);
  const [act4b, setAct4b] = useState<HuntState>(createHuntState);
  const [act2Selected, setAct2Selected] = useState<string[]>([]);
  const [act2Solved, setAct2Solved] = useState<boolean>(false);
  const [act2CorrectCount, setAct2CorrectCount] = useState<number>(0);
  const [act2Score, setAct2Score] = useState<number>(0);
  const [act3PickedId, setAct3PickedId] = useState<string | null>(null);
  const [act3IsCorrect, setAct3IsCorrect] = useState<boolean>(false);
  const [act3Solved, setAct3Solved] = useState<boolean>(false);
  const [act3Score, setAct3Score] = useState<number>(0);

  const [act1CueVisible, setAct1CueVisible] = useState<boolean>(true);
  const [act2ShimmerActive, setAct2ShimmerActive] = useState<boolean>(true);
  const [noteExpanded, setNoteExpanded] = useState<boolean>(false);
  const [speakingTag, setSpeakingTag] = useState<string | null>(null);
  const [zoomModal, setZoomModal] = useState<ZoomModalData | null>(null);
  const [zoomUiState, setZoomUiState] = useState({
    atDefault: true,
    canZoomOut: false,
    canZoomIn: true,
  });

  const currentScore =
    (act1.result?.totalPts ?? 0) +
    (act2Solved ? act2Score : 0) +
    (act3Solved ? act3Score : 0) +
    (act4a.result?.totalPts ?? 0) +
    (act4b.result?.totalPts ?? 0);

  const [displayedScore, setDisplayedScore] = useState<number>(0);
  const [scoreDeltaPill, setScoreDeltaPill] = useState<{ amount: number; key: number } | null>(null);
  const displayedScoreRef = useRef<number>(0);
  displayedScoreRef.current = displayedScore;
  const prevScoreRef = useRef<number>(0);
  const scoreAnimRafRef = useRef<number | null>(null);
  const deltaPillTimerRef = useRef<number | null>(null);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const cameraRef = useRef<CameraState>({ zoom: 1, panX: 0, panY: 0 });
  const cameraAnimRef = useRef<number | null>(null);
  const activePointersRef = useRef<
    Map<number, { x: number; y: number; startX: number; startY: number; type: string }>
  >(new Map());
  const dragSessionRef = useRef<DragSession | null>(null);

  const lastTickMsRef = useRef<number>(performance.now());
  const revealEnteredMsRef = useRef<number>(0);
  const prevFlightActiveRef = useRef<boolean>(flightActive);
  const prevReplayNonceRef = useRef<number>(replayCueNonce);

  const huntMeta = useMemo(() => {
    if (view === 'act1') {
      return {
        key: 'act1' as HuntKey,
        item: run.hunts.anchor,
        hs: act1,
        maxAcc: 175,
        maxSpeed: 75,
        label: 'Act 1 · Anchor Scroll',
      };
    }
    if (view === 'act4a') {
      return {
        key: 'act4a' as HuntKey,
        item: run.hunts.varA,
        hs: act4a,
        maxAcc: 140,
        maxSpeed: 60,
        label: 'Act 4A · Scroll 2',
      };
    }
    if (view === 'act4b') {
      return {
        key: 'act4b' as HuntKey,
        item: run.hunts.varB,
        hs: act4b,
        maxAcc: 140,
        maxSpeed: 60,
        label: 'Act 4B · Scroll 3',
      };
    }
    return null;
  }, [act1, act4a, act4b, run.hunts.anchor, run.hunts.varA, run.hunts.varB, view]);

  const isHuntView = Boolean(huntMeta);
  const timerPaused =
    flightActive ||
    Boolean(zoomModal) ||
    !huntMeta ||
    huntMeta.hs.phase !== 'play' ||
    (view === 'act1' && act1CueVisible);

  const stateRef = useRef({
    view,
    huntMeta,
    isHuntView,
    timerPaused,
    act1CueVisible,
  });
  stateRef.current = {
    view,
    huntMeta,
    isHuntView,
    timerPaused,
    act1CueVisible,
  };

  // Preload hunt & strip images
  useEffect(() => {
    let alive = true;
    const urls = [
      run.hunts.anchor.imageUrl,
      run.hunts.varA.imageUrl,
      run.hunts.varB.imageUrl,
      run.hunts.anchor.stripCrop?.imageUrl,
      run.act2.mode === 'modeC' ? run.act2.anchor?.stripCrop?.imageUrl : undefined,
    ].filter((u): u is string => Boolean(u));

    urls.forEach((raw) => {
      const resolved = assetUrl(raw);
      if (!resolved || imageCacheRef.current.has(resolved)) return;
      const img = new Image();
      img.onload = () => {
        if (alive) renderStageRef.current();
      };
      img.src = resolved;
      imageCacheRef.current.set(resolved, img);
    });
    return () => {
      alive = false;
    };
  }, [run]);

  // Replay cue when `?` pressed in Playtest Hub
  useEffect(() => {
    if (prevReplayNonceRef.current === replayCueNonce) return;
    prevReplayNonceRef.current = replayCueNonce;
    if (view === 'act1' && act1.phase === 'play') {
      setAct1CueVisible(true);
    } else if (view === 'act2') {
      setAct2ShimmerActive(false);
      requestAnimationFrame(() => setAct2ShimmerActive(true));
    } else if ((view === 'act4a' || view === 'act4b') && huntMeta?.hs.phase === 'play') {
      setAct1CueVisible(true);
    }
  }, [act1.phase, huntMeta?.hs.phase, replayCueNonce, view]);

  // Auto-fade Act 2 shimmer pulse after a couple cycles while keeping subtle gold border clean
  useEffect(() => {
    if (view !== 'act2' || !act2ShimmerActive || act2Solved) return;
    const t = window.setTimeout(() => setAct2ShimmerActive(false), 3800);
    return () => window.clearTimeout(t);
  }, [act2ShimmerActive, act2Solved, view]);

  // Rolling score counter animation
  useEffect(() => {
    const oldScore = prevScoreRef.current;
    if (currentScore === oldScore) return;
    prevScoreRef.current = currentScore;
    const delta = currentScore - oldScore;
    if (delta <= 0) {
      setDisplayedScore(currentScore);
      return;
    }
    if (deltaPillTimerRef.current !== null) window.clearTimeout(deltaPillTimerRef.current);
    setScoreDeltaPill({ amount: delta, key: Date.now() });
    deltaPillTimerRef.current = window.setTimeout(() => {
      setScoreDeltaPill(null);
      deltaPillTimerRef.current = null;
    }, 1700);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setDisplayedScore(currentScore);
      return;
    }
    if (scoreAnimRafRef.current !== null) cancelAnimationFrame(scoreAnimRafRef.current);
    const startVal = displayedScoreRef.current;
    const startTime = performance.now();
    const step = (now: number) => {
      const t = clamp((now - startTime) / 450, 0, 1);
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
  }, [currentScore]);

  useEffect(() => {
    return () => {
      if (scoreAnimRafRef.current !== null) cancelAnimationFrame(scoreAnimRafRef.current);
      if (deltaPillTimerRef.current !== null) window.clearTimeout(deltaPillTimerRef.current);
      if (cameraAnimRef.current !== null) cancelAnimationFrame(cameraAnimRef.current);
      try {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  const updateHuntState = useCallback(
    (key: HuntKey, updater: (prev: HuntState) => HuntState) => {
      if (key === 'act1') setAct1(updater);
      else if (key === 'act4a') setAct4a(updater);
      else setAct4b(updater);
    },
    [],
  );

  const syncTimer = useCallback((): number => {
    const now = performance.now();
    const s = stateRef.current;
    const hm = s.huntMeta;
    let updated = hm ? hm.hs.elapsedMs : 0;
    if (hm && !s.timerPaused) {
      const delta = Math.max(0, now - lastTickMsRef.current);
      updated = hm.hs.elapsedMs + delta;
      if (delta > 0) {
        updateHuntState(hm.key, (prev) =>
          prev.phase === 'play' ? { ...prev, elapsedMs: prev.elapsedMs + delta } : prev,
        );
      }
    }
    lastTickMsRef.current = now;
    return updated;
  }, [updateHuntState]);

  // CRITICAL TIMER RULE: Reset elapsedMs = 0 on arrival after 3D flight
  useLayoutEffect(() => {
    const wasActive = prevFlightActiveRef.current;
    prevFlightActiveRef.current = flightActive;
    if (wasActive && !flightActive) {
      lastTickMsRef.current = performance.now();
      const s = stateRef.current;
      if (s.huntMeta && s.huntMeta.hs.phase === 'play') {
        updateHuntState(s.huntMeta.key, (prev) =>
          prev.phase === 'play' ? { ...prev, elapsedMs: 0 } : prev,
        );
      }
      requestAnimationFrame(() => resizeCanvasRef.current());
    } else if (!wasActive && flightActive) {
      lastTickMsRef.current = performance.now();
    }
  }, [flightActive, updateHuntState]);

  useEffect(() => {
    if (timerPaused) {
      lastTickMsRef.current = performance.now();
    } else {
      lastTickMsRef.current = performance.now();
    }
  }, [timerPaused]);

  // Escape key closes zoomModal or collapses note
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (zoomModal) {
        e.preventDefault();
        e.stopPropagation();
        void hapticLight();
        setZoomModal(null);
        return;
      }
      if (noteExpanded) {
        e.preventDefault();
        e.stopPropagation();
        setNoteExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [noteExpanded, zoomModal]);

  // Canvas helpers
  const updateZoomButtons = useCallback(() => {
    const cam = cameraRef.current;
    setZoomUiState({
      atDefault:
        Math.abs(cam.zoom - 1) < 0.015 && Math.abs(cam.panX) < 1.5 && Math.abs(cam.panY) < 1.5,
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
    if (isHuntView) renderStage();
  }, [isHuntView, huntMeta?.key, huntMeta?.item.id, huntMeta?.hs.phase, huntMeta?.hs.hintUsed, huntMeta?.hs.userBox, renderStage]);

  useEffect(() => {
    if (!isHuntView) return;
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
  }, [isHuntView, huntMeta?.item.id, resizeCanvas]);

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
      cameraRef.current.panX += anchorX - (mAfter.originX + u * mAfter.drawW);
      cameraRef.current.panY += anchorY - (mAfter.originY + v * mAfter.drawH);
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
      if (placedBox && Math.abs(placedBox.cx - focusU) < 0.35 && Math.abs(placedBox.cy - focusV) < 0.35) {
        focusU = focusU * 0.65 + placedBox.cx * 0.35;
        focusV = focusV * 0.65 + placedBox.cy * 0.35;
      }
      const baseOriginX = (m.stageW - drawW) / 2;
      const baseOriginY = (m.stageH - drawH) / 2;
      const panX = m.stageW * 0.5 - (baseOriginX + focusU * drawW);
      const panY = m.stageH * 0.46 - (baseOriginY + focusV * drawH);
      const maxPanX = drawW * 0.5 + m.stageW * 0.35;
      const maxPanY = drawH * 0.5 + m.stageH * 0.35;
      animateCameraTo(targetZoom, clamp(panX, -maxPanX, maxPanX), clamp(panY, -maxPanY, maxPanY), 260);
    },
    [animateCameraTo, getStageMetrics],
  );

  // Pointer handlers
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const hm = stateRef.current.huntMeta;
      if (!hm) return;
      if (stateRef.current.act1CueVisible) {
        setAct1CueVisible(false);
        lastTickMsRef.current = performance.now();
      }
      e.preventDefault();
      cancelCameraAnim();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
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
          normMid: { u: (midX - m.originX) / m.drawW, v: (midY - m.originY) / m.drawH },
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
          } else if (pt.x >= bx - 6 && pt.x <= bx + bw + 6 && pt.y >= by - 6 && pt.y <= by + bh + 6) {
            mode = 'drag-box';
          }
          if (mode !== 'pan-or-tap') {
            grabOffsetX = m.originX + ub.cx * m.drawW - pt.x;
            grabOffsetY = m.originY + ub.cy * m.drawH - pt.y;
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
        cameraRef.current.zoom = clamp(session.startZoom * (dist / session.startDist), MIN_ZOOM, MAX_ZOOM);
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
        const touchLift =
          session.mode === 'drag-box' && session.pointerType === 'touch' && moveDist > 2
            ? -18 * clamp((moveDist - 2) / 10, 0, 1)
            : 0;
        const u = (pt.x + session.grabOffsetX - m.originX) / m.drawW;
        const v = (pt.y + session.grabOffsetY + touchLift - m.originY) / m.drawH;
        const w = hm.hs.userBox.w;
        const h = hm.hs.userBox.h;
        updateHuntState(hm.key, (prev) => ({
          ...prev,
          userBox: {
            cx: clamp(u, w / 2, 1 - w / 2),
            cy: clamp(v, h / 2, 1 - h / 2),
            w,
            h,
          },
        }));
        return;
      }

      if (session.mode === 'pan-or-tap' && moveDist >= 6) {
        session.mode = 'pan';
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
    [clampCamera, getStageMetrics, updateHuntState, updateZoomButtons],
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
            void hapticSelection();
            updateHuntState(hm.key, (prev) => ({
              ...prev,
              userBox: {
                cx: clamp(u, w / 2, 1 - w / 2),
                cy: clamp(v, h / 2, 1 - h / 2),
                w,
                h,
              },
            }));
          }
        }
      }

      if (activePointersRef.current.size === 0) {
        dragSessionRef.current = null;
      }
    },
    [getStageMetrics, updateHuntState],
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      if (!stateRef.current.isHuntView) return;
      const rect = e.currentTarget.getBoundingClientRect();
      setZoomAnchored(
        cameraRef.current.zoom * Math.exp(-e.deltaY * 0.0018),
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
    },
    [setZoomAnchored],
  );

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
    (nextView: JourneyViewId) => {
      syncTimer();
      cancelCameraAnim();
      cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
      setView(nextView);
      lastTickMsRef.current = performance.now();
      setNoteExpanded(false);
      updateZoomButtons();
      if (scrollWorkspaceRef.current) scrollWorkspaceRef.current.scrollTop = 0;
    },
    [cancelCameraAnim, syncTimer, updateZoomButtons],
  );

  const handleActivateHint = useCallback(() => {
    if (!huntMeta || huntMeta.hs.phase !== 'play' || huntMeta.hs.hintUsed) return;
    if (act1CueVisible) setAct1CueVisible(false);
    void hapticSelection();
    updateHuntState(huntMeta.key, (prev) => ({ ...prev, hintUsed: true }));
    if (huntMeta.item.hintBand) {
      const m = getStageMetrics();
      if (!m) return;
      const targetZoom = clamp((m.stageW - 20) / (m.imgW * m.baseScale), 1.05, 1.45);
      const targetScale = m.baseScale * targetZoom;
      const drawW = m.imgW * targetScale;
      const drawH = m.imgH * targetScale;
      const baseOriginX = (m.stageW - drawW) / 2;
      const baseOriginY = (m.stageH - drawH) / 2;
      const focusV = (huntMeta.item.hintBand.yMin + huntMeta.item.hintBand.yMax) / 2;
      const panX = m.stageW * 0.5 - (baseOriginX + 0.5 * drawW);
      const panY = m.stageH * 0.48 - (baseOriginY + focusV * drawH);
      const maxPanX = drawW * 0.5 + m.stageW * 0.35;
      const maxPanY = drawH * 0.5 + m.stageH * 0.35;
      animateCameraTo(targetZoom, clamp(panX, -maxPanX, maxPanX), clamp(panY, -maxPanY, maxPanY), 260);
    }
  }, [act1CueVisible, animateCameraTo, getStageMetrics, huntMeta, updateHuntState]);

  const handleHuntLockIn = useCallback(
    (isSkipped: boolean) => {
      if (!huntMeta || huntMeta.hs.phase !== 'play') return;
      if (!isSkipped && !huntMeta.hs.userBox) return;
      if (act1CueVisible) setAct1CueVisible(false);
      void hapticMedium();
      const latestMs = syncTimer();
      const res = scoreHunt(
        huntMeta.item,
        huntMeta.hs.userBox,
        latestMs,
        huntMeta.hs.hintUsed,
        huntMeta.maxAcc,
        huntMeta.maxSpeed,
        isSkipped,
      );
      revealEnteredMsRef.current = performance.now();
      setNoteExpanded(false);
      updateHuntState(huntMeta.key, (prev) => ({
        ...prev,
        elapsedMs: latestMs,
        result: res,
        phase: 'reveal',
      }));

      if (huntMeta.key === 'act4b') {
        const finalScore =
          (act1.result?.totalPts ?? 0) +
          (act2Solved ? act2Score : 0) +
          (act3Solved ? act3Score : 0) +
          (act4a.result?.totalPts ?? 0) +
          res.totalPts;
        const totalElapsed =
          (act1.result?.elapsedSec ?? 0) + (act4a.result?.elapsedSec ?? 0) + res.elapsedSec;
        onCompleteMode({
          score: finalScore,
          elapsedSec: Number(totalElapsed.toFixed(1)),
        });
      }

      autoFrameReveal(huntMeta.item, huntMeta.hs.userBox);
    },
    [
      act1.result?.elapsedSec,
      act1.result?.totalPts,
      act1CueVisible,
      act2Score,
      act2Solved,
      act3Score,
      act3Solved,
      act4a.result?.elapsedSec,
      act4a.result?.totalPts,
      autoFrameReveal,
      huntMeta,
      onCompleteMode,
      syncTimer,
      updateHuntState,
    ],
  );

  const launchFlightToAct4 = useCallback(
    (target: 'act4a' | 'act4b', fromItem: UnifiedHuntItem, toItem: UnifiedHuntItem) => {
      cancelCameraAnim();
      cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
      setNoteExpanded(false);
      setAct1CueVisible(false);
      updateZoomButtons();
      lastTickMsRef.current = performance.now();
      setView(target);
      updateHuntState(target, (prev) => ({ ...prev, flightSeen: true, elapsedMs: 0 }));

      onStartFlight({
        flightKey: `hjv-${run.id}-${toItem.id}-${Date.now()}`,
        fromBookId: fromItem.scrollJourney.bookId,
        toBookId: toItem.scrollJourney.bookId,
        actBadge: target === 'act4a' ? 'Act 4A · Scroll 2' : 'Act 4B · Scroll 3',
        fromTitle: fromItem.scrollJourney.chapterRef,
        fromSubtitle: `${fromItem.scrollJourney.manuscriptShort} (${fromItem.scrollJourney.yearLabel})`,
        toTitle: toItem.scrollJourney.chapterRef,
        toSubtitle: `${toItem.scrollJourney.manuscriptShort} (${toItem.scrollJourney.yearLabel})`,
        targetGloss: toItem.gloss,
      });
    },
    [cancelCameraAnim, onStartFlight, run.id, updateHuntState, updateZoomButtons],
  );

  const handlePrimaryCta = useCallback(() => {
    if (flightActive) return;

    if (view === 'act1' || view === 'act4a' || view === 'act4b') {
      if (!huntMeta) return;
      if (huntMeta.hs.phase === 'play') {
        handleHuntLockIn(false);
        return;
      }
      if (performance.now() - revealEnteredMsRef.current < 350) return;
      void hapticLight();
      if (view === 'act1') {
        setAct2ShimmerActive(true);
        navigateView('act2');
      } else if (view === 'act4a') {
        if (!act4b.flightSeen) {
          launchFlightToAct4('act4b', run.hunts.varA, run.hunts.varB);
        } else {
          navigateView('act4b');
        }
      } else {
        navigateView('summary');
      }
      return;
    }

    if (view === 'act2' && run.act2.mode === 'modeC') {
      if (!act2Solved) {
        if (act2Selected.length < 3) return;
        void hapticMedium();
        const candMap = new Map(run.act2.candidates.map((c) => [c.id, c]));
        const correct = act2Selected.filter((id) => candMap.get(id)?.isSibling).length;
        revealEnteredMsRef.current = performance.now();
        setAct2CorrectCount(correct);
        setAct2Score(ACT2_SCORE_TABLE[correct] ?? 0);
        setAct2Solved(true);
        setAct2ShimmerActive(false);
      } else {
        if (performance.now() - revealEnteredMsRef.current < 350) return;
        void hapticLight();
        navigateView('act3');
      }
      return;
    }

    if (view === 'act3') {
      if (!act3Solved) return;
      if (performance.now() - revealEnteredMsRef.current < 350) return;
      void hapticLight();
      if (!act4a.flightSeen) {
        launchFlightToAct4('act4a', run.hunts.anchor, run.hunts.varA);
      } else {
        navigateView('act4a');
      }
    }
  }, [
    act2Selected,
    act2Solved,
    act3Solved,
    act4a.flightSeen,
    act4b.flightSeen,
    flightActive,
    handleHuntLockIn,
    huntMeta,
    launchFlightToAct4,
    navigateView,
    run.act2,
    run.hunts.anchor,
    run.hunts.varA,
    run.hunts.varB,
    view,
  ]);

  const handleToggleCandidate = useCallback(
    (candId: string) => {
      if (act2Solved) return;
      void hapticSelection();
      setAct2Selected((prev) =>
        prev.includes(candId)
          ? prev.filter((id) => id !== candId)
          : prev.length < 3
            ? [...prev, candId]
            : prev,
      );
    },
    [act2Solved],
  );

  const handlePickAct3 = useCallback(
    (optId: string, isCorrect: boolean) => {
      if (act3Solved) return;
      void hapticMedium();
      revealEnteredMsRef.current = performance.now();
      setAct3PickedId(optId);
      setAct3IsCorrect(isCorrect);
      setAct3Score(isCorrect ? 150 : 0);
      setAct3Solved(true);
    },
    [act3Solved],
  );

  const openStripZoom = useCallback(
    (
      strip: UnifiedStripCrop,
      meta: { manuscript: string; date: string; ref: string; originalForm: string; translit: string },
    ) => {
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
      });
    },
    [],
  );

  const openHuntZoom = useCallback((item: UnifiedHuntItem) => {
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

  // =========================================================================
  // LANDING SCREEN (Simple Framing — ONE Action Per Page)
  // =========================================================================
  if (view === 'landing') {
    return (
      <div className="pt-mode-body hjv-landing" data-testid="hjv-landing">
        <div className="hjv-landing-card">
          <div className="hjv-vitrine-frame">
            <img
              src={assetUrl('/data/daily-puzzles/assets/unified/r1_h1.webp')}
              width={760}
              height={580}
              alt="Great Isaiah Scroll (1QIsaᵃ, c. 125 BCE)"
              className="hjv-vitrine-img"
            />
            <span className="hjv-vitrine-badge">1QIsaᵃ · c. 125 BCE</span>
          </div>

          <h2 className="hjv-landing-title">Read Scripture in its oldest ink.</h2>
          <p className="hjv-landing-copy">
            Spot a Hebrew word written 2,100 years ago, uncover its hidden root family, and travel
            across ancient scrolls to find it again.
          </p>

          <button
            type="button"
            className="pt-primary-btn"
            onClick={() => {
              void hapticSelection();
              setAct1CueVisible(true);
              navigateView('act1');
            }}
            data-testid="hjv-begin-btn"
          >
            Begin Journey →
          </button>
        </div>
      </div>
    );
  }

  const actNumber =
    view === 'act1' ? 1 : view === 'act2' ? 2 : view === 'act3' ? 3 : view === 'summary' ? 4 : 4;

  // Action bar configuration for Acts 1, 2, 3, 4A, 4B
  let actionVisible = view !== 'summary';
  let showEscape = false;
  let tierCls = '';
  let readoutMain = '';
  let readoutSub = '';
  let ctaText = 'Lock In';
  let ctaGreen = false;
  let ctaDisabled = true;

  if (huntMeta) {
    const hs = huntMeta.hs;
    if (hs.phase === 'play') {
      showEscape = true;
      ctaText = 'Lock In';
      ctaDisabled = !hs.userBox;
    } else {
      const r = hs.result;
      tierCls =
        !r || r.status === 'skipped'
          ? 'tier-miss'
          : r.tier === 'Exact Hit'
            ? 'tier-exact'
            : r.tier === 'Close' || r.tier === 'Nearby'
              ? 'tier-close'
              : 'tier-miss';
      readoutMain =
        !r || r.status === 'skipped' ? 'Revealed · 0 pts' : `${r.tier} · +${r.totalPts} pts`;
      readoutSub = !r
        ? ''
        : `Acc ${r.accuracyPts}/${r.maxAcc} · Spd ${r.speedPts}/${r.maxSpeed}`;
      ctaText =
        view === 'act1'
          ? 'Act 2: Root Tree →'
          : view === 'act4a'
            ? 'Next Scroll →'
            : 'Finish Journey →';
      ctaGreen = true;
      ctaDisabled = false;
    }
  } else if (view === 'act2') {
    if (!act2Solved) {
      tierCls = act2Selected.length === 3 ? 'tier-close' : 'tier-exact';
      readoutMain = `${act2Selected.length} / 3 Selected`;
      readoutSub = `Root ${run.rootSkeleton}`;
      ctaText = 'Graft 3 Roots';
      ctaDisabled = act2Selected.length < 3;
    } else {
      tierCls =
        act2CorrectCount === 3 ? 'tier-exact' : act2CorrectCount > 0 ? 'tier-close' : 'tier-miss';
      readoutMain = `${act2CorrectCount}/3 · +${act2Score} pts`;
      readoutSub = act2CorrectCount === 3 ? 'Root family grafted' : `${3 - act2CorrectCount} missed`;
      ctaText = 'Act 3: Imagery →';
      ctaGreen = true;
      ctaDisabled = false;
    }
  } else if (view === 'act3') {
    if (!act3Solved) {
      tierCls = 'tier-close';
      readoutMain = '1-Guess Challenge';
      readoutSub = 'Worth +150 pts';
      ctaText = 'Pick an image ↑';
      ctaDisabled = true;
    } else {
      tierCls = act3IsCorrect ? 'tier-exact' : 'tier-miss';
      readoutMain = act3IsCorrect ? 'Spot-On · +150 pts' : 'Revealed · +0 pts';
      readoutSub = run.act3.rootLabel || 'Imagery unlocked';
      ctaText = 'Act 4: Travel Scrolls →';
      ctaGreen = true;
      ctaDisabled = false;
    }
  }

  const act2Data = run.act2 as UnifiedAct2ModeC;
  const candMap = new Map(act2Data.candidates.map((c) => [c.id, c]));
  const balancedCandidates = (() => {
    const cands = act2Data.candidates;
    const siblings = cands.filter((c) => c.isSibling);
    const others = cands.filter((c) => !c.isSibling);
    if (siblings.length === 3 && others.length === 3) {
      return [siblings[0], others[0], others[1], siblings[1], siblings[2], others[2]];
    }
    return cands;
  })();

  return (
    <div
      className="pt-mode-body hjv-play-layout"
      data-testid="hybrid-journey-variation"
      data-timer-paused={timerPaused ? 'true' : 'false'}
    >
      {/* Slim Sub-bar */}
      <div className="pt-subbar">
        <span className="pt-subbar-step" data-testid="hjv-act-label" dir="ltr">
          Act {actNumber} / 4 · <bdi dir="rtl">{run.word}</bdi>
        </span>
        <div className="pt-subbar-dots" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
            <span
              key={n}
              className={`pt-subbar-dot${actNumber === n ? ' is-active' : ''}${
                (n === 1 && act1.result) ||
                (n === 2 && act2Solved) ||
                (n === 3 && act3Solved) ||
                (n === 4 && act4a.result && act4b.result)
                  ? ' is-done'
                  : ''
              }`}
            />
          ))}
        </div>
        <div className="pt-subbar-score-wrap">
          <span className="pt-subbar-score" data-testid="hjv-score">
            {displayedScore.toLocaleString()}
            <span className="pt-subbar-denom">/1k</span>
          </span>
          {scoreDeltaPill && (
            <span key={scoreDeltaPill.key} className="pt-delta-pill">
              +{scoreDeltaPill.amount}
            </span>
          )}
        </div>
      </div>

      {/* ACTS 1, 4A, 4B: SCROLL HUNT */}
      {isHuntView && huntMeta && (
        <section className="udr-hunt-view hjv-hunt-view">
          <div className="udr-prompt-strip">
            <div className="udr-prompt-meta-row">
              <span className="udr-prompt-ref">
                {huntMeta.item.reference} · {shortManuscript(huntMeta.item.manuscriptTitle)} (
                {huntMeta.item.dateLabel})
              </span>
              <span className="udr-prompt-act-tag">{huntMeta.label}</span>
            </div>
            <p className="udr-verse-en">
              {renderHighlightedVerse(huntMeta.item.fullVerseEn, huntMeta.item.highlightTargetEn)}
            </p>
            <div className="udr-target-word-row">
              <div className="udr-target-word-left">
                <span className="udr-target-display script-rtl" dir="rtl">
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
                className={`udr-listen-btn${speakingTag === 'hjv-hunt' ? ' is-speaking' : ''}`}
                onClick={() => speakWord(run.speechText || run.phonetic, run.language, 'hjv-hunt')}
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
              data-testid="hjv-stage-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => finishPointer(e, false)}
              onPointerCancel={(e) => finishPointer(e, true)}
              onWheel={handleWheel}
            />

            <div className="udr-stage-top-right">
              <button
                type="button"
                className="udr-hint-btn"
                aria-pressed={huntMeta.hs.hintUsed}
                disabled={huntMeta.hs.hintUsed || huntMeta.hs.phase !== 'play'}
                onClick={handleActivateHint}
                data-testid="hjv-hint-btn"
              >
                {huntMeta.hs.hintUsed ? 'Hint · 1–2 lines' : 'Hint'}
              </button>
              <div className="udr-zoom-pill" role="group" aria-label="Zoom controls">
                <button
                  type="button"
                  disabled={!zoomUiState.canZoomOut}
                  onClick={() => {
                    const m = getStageMetrics();
                    if (m) setZoomAnchored(cameraRef.current.zoom * 0.78, m.stageW / 2, m.stageH / 2);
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
                    if (m) setZoomAnchored(cameraRef.current.zoom * 1.3, m.stageW / 2, m.stageH / 2);
                  }}
                  aria-label="Zoom in"
                >
                  +
                </button>
              </div>
            </div>

            {/* Animated Ghost Ring Cue on Act 1 (vanishes on first touch) */}
            {huntMeta.hs.phase === 'play' && act1CueVisible && !huntMeta.hs.userBox && (
              <div
                className="hjv-act1-cue"
                data-testid="hjv-act1-cue"
                aria-hidden="true"
              >
                <div className="hjv-ghost-ring" />
                <div className="hjv-cue-pill">Tap to place · Drag to align</div>
              </div>
            )}

            {huntMeta.hs.phase === 'play' && !act1CueVisible && !huntMeta.hs.userBox && (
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
                    <span className="udr-reveal-note-caret">{noteExpanded ? 'Hide ▴' : 'Note ▾'}</span>
                  </button>
                  {noteExpanded && <div className="udr-reveal-note-body">{huntMeta.item.scholarlyNote}</div>}
                </div>
              </div>
            )}
          </div>

          {huntMeta.hs.phase === 'reveal' && huntMeta.hs.result && (
            <div className="udr-hunt-score-meters" data-testid="hjv-hunt-meters">
              <div className="udr-meters-top-row">
                <div className="udr-meters-badges">
                  <span
                    className={`udr-tier-pill ${
                      huntMeta.hs.result.status === 'skipped'
                        ? 'is-miss'
                        : huntMeta.hs.result.tier === 'Exact Hit'
                          ? 'is-exact'
                          : huntMeta.hs.result.tier === 'Close' || huntMeta.hs.result.tier === 'Nearby'
                            ? 'is-close'
                            : 'is-miss'
                    }`}
                  >
                    {huntMeta.hs.result.tier}
                  </span>
                  {huntMeta.hs.result.hintUsed && <span className="udr-hint-cap-tag">Hint -25% cap</span>}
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
            </div>
          )}
        </section>
      )}

      {/* ACT 2, ACT 3, SUMMARY */}
      {!isHuntView && (
        <section ref={scrollWorkspaceRef} className="udr-scroll-workspace">
          <div className="udr-workspace-inner">
            {/* ACT 2: HARD 6-CARD ROOT TREE */}
            {view === 'act2' && act2Data.mode === 'modeC' && (
              <>
                <div className="hjv-act-cue-bar" data-testid="hjv-act2-cue">
                  Spot these 3 letters ({(act2Data.skeletonLetters || []).join(' · ')}) hidden inside
                  3 words below
                </div>

                <section className="udr-card udr-tree-root-card">
                  <div className="udr-meta-eyebrow">
                    <span>Act 2 · Root Family Tree · {run.strongs}</span>
                    <button
                      type="button"
                      className={`udr-listen-btn${speakingTag === 'hjv-act2' ? ' is-speaking' : ''}`}
                      onClick={() => speakWord(run.speechText || run.phonetic, run.language, 'hjv-act2')}
                    >
                      <Volume2 size={13} aria-hidden="true" />
                      <span>{run.phonetic}</span>
                    </button>
                  </div>

                  {act2Data.anchor?.stripCrop && (
                    <button
                      type="button"
                      className="udr-scroll-frame"
                      onClick={() =>
                        openStripZoom(act2Data.anchor.stripCrop, {
                          manuscript: act2Data.anchor.manuscript,
                          date: act2Data.anchor.date,
                          ref: act2Data.anchor.ref,
                          originalForm: act2Data.anchor.originalForm,
                          translit: act2Data.anchor.translit,
                        })
                      }
                    >
                      <img
                        src={assetUrl(act2Data.anchor.stripCrop.imageUrl)}
                        width={act2Data.anchor.stripCrop.width || 560}
                        height={act2Data.anchor.stripCrop.height || 190}
                        alt={act2Data.anchor.manuscript}
                      />
                      <span
                        className="udr-scroll-box is-green"
                        style={{
                          left: `${(act2Data.anchor.stripCrop.box.x * 100).toFixed(2)}%`,
                          top: `${(act2Data.anchor.stripCrop.box.y * 100).toFixed(2)}%`,
                          width: `${(act2Data.anchor.stripCrop.box.w * 100).toFixed(2)}%`,
                          height: `${(act2Data.anchor.stripCrop.box.h * 100).toFixed(2)}%`,
                        }}
                      />
                      <span className="udr-scroll-zoom-hint">Zoom</span>
                    </button>
                  )}

                  <div className="udr-provenance-line">
                    <span className={`udr-form-chip ${act2ShimmerActive ? 'is-shimmering' : ''}`}>
                      <span className="script-rtl" style={{ fontSize: 17 }}>
                        {run.word}
                      </span>{' '}
                      · Skeleton{' '}
                      <span className={act2ShimmerActive ? 'hjv-skel-shimmer' : ''}>
                        {(act2Data.skeletonLetters || []).join(' · ')}
                      </span>
                    </span>
                    <span style={{ fontSize: 11.5 }}>
                      &ldquo;{run.hunts.anchor.gloss}&rdquo; ({run.hunts.anchor.reference})
                    </span>
                  </div>

                  <svg
                    className={`udr-tree-connector-svg${act2ShimmerActive ? ' is-shimmering' : ''}`}
                    viewBox="0 0 340 34"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M170 2 V14"
                      fill="none"
                      stroke={act2ShimmerActive ? '#C49438' : '#3F6A47'}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d="M170 14 C170 24, 56 18, 56 32"
                      fill="none"
                      stroke={
                        act2ShimmerActive
                          ? '#D8A642'
                          : !act2Selected[0]
                            ? '#C4B08A'
                            : !act2Solved
                              ? '#B6862C'
                              : candMap.get(act2Selected[0])?.isSibling
                                ? '#3F6A47'
                                : '#B85232'
                      }
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d="M170 14 V32"
                      fill="none"
                      stroke={
                        act2ShimmerActive
                          ? '#D8A642'
                          : !act2Selected[1]
                            ? '#C4B08A'
                            : !act2Solved
                              ? '#B6862C'
                              : candMap.get(act2Selected[1])?.isSibling
                                ? '#3F6A47'
                                : '#B85232'
                      }
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d="M170 14 C170 24, 284 18, 284 32"
                      fill="none"
                      stroke={
                        act2ShimmerActive
                          ? '#D8A642'
                          : !act2Selected[2]
                            ? '#C4B08A'
                            : !act2Solved
                              ? '#B6862C'
                              : candMap.get(act2Selected[2])?.isSibling
                                ? '#3F6A47'
                                : '#B85232'
                      }
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>

                  <div className="udr-tree-branch-slots">
                    {[0, 1, 2].map((slotIdx) => {
                      const cid = act2Selected[slotIdx];
                      const cand = cid ? candMap.get(cid) : undefined;
                      const slotCls = !cand
                        ? act2ShimmerActive
                          ? 'is-shimmer-slot'
                          : ''
                        : !act2Solved
                          ? 'is-selected-slot'
                          : cand.isSibling
                            ? 'is-filled'
                            : 'is-trap-slot';
                      return (
                        <div
                          key={slotIdx}
                          className={`udr-branch-slot-pill ${slotCls}`}
                          onClick={() => {
                            if (cand && !act2Solved) {
                              void hapticSelection();
                              setAct2Selected((p) => p.filter((id) => id !== cand.id));
                            }
                          }}
                        >
                          {cand ? (
                            <>
                              <span className="udr-branch-slot-script script-rtl">{cand.script}</span>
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

                <section className="udr-candidate-grid" data-testid="hjv-act2-grid">
                  {balancedCandidates.map((cand) => {
                    const isSelected = act2Selected.includes(cand.id);
                    let cls = '';
                    let badgeText = '';
                    let badgeCls = '';
                    if (!act2Solved) {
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
                        disabled={act2Solved}
                        onClick={() => handleToggleCandidate(cand.id)}
                        data-testid={`hjv-cand-${cand.id}`}
                      >
                        <div className="udr-candidate-top-row">
                          <div
                            className={`udr-candidate-script script-rtl${act2Solved ? ' show-lens' : ''}`}
                          >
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
                        {act2Solved && cand.why && <div className="udr-candidate-why">{cand.why}</div>}
                      </button>
                    );
                  })}
                </section>

                {act2Solved && (
                  <div className="udr-insight-box" aria-live="polite">
                    <span className="udr-insight-label">
                      {act2CorrectCount === 3 ? '✓' : '•'} Root Skeleton {run.rootSkeleton}
                    </span>
                    <div>{act2Data.revealInsight}</div>
                  </div>
                )}
              </>
            )}

            {/* ACT 3: COMMON PHYSICAL IMAGERY */}
            {view === 'act3' && (
              <>
                <section className="udr-card">
                  <div className="udr-meta-eyebrow">
                    <span>Act 3 · Common Physical Imagery · {run.strongs}</span>
                    <span className="udr-form-chip">
                      <span className="script-rtl" style={{ fontSize: 14 }}>
                        {run.word}
                      </span>{' '}
                      · {run.phonetic}
                    </span>
                  </div>
                  <div className="udr-recap-strip" style={{ marginBottom: 8 }}>
                    {(run.act3.recapChips ?? []).map((txt, i) => (
                      <span key={i} className="udr-recap-chip">
                        {txt}
                      </span>
                    ))}
                  </div>
                  <h2 className="udr-act3-prompt">{run.act3.prompt}</h2>
                </section>

                <section className="udr-imagery-options" data-testid="hjv-act3-options">
                  {run.act3.options.map((opt) => {
                    let cls = '';
                    let tagText = '';
                    let tagCls = '';
                    if (act3Solved) {
                      if (opt.isCorrect) {
                        cls = 'is-correct';
                        tagText = '✓ Common Image';
                        tagCls = 'is-green';
                      } else if (act3PickedId === opt.id) {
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
                        disabled={act3Solved}
                        onClick={() => handlePickAct3(opt.id, opt.isCorrect)}
                        data-testid={`hjv-act3-opt-${opt.id}`}
                      >
                        <span>{opt.label}</span>
                        {tagText && <span className={`udr-imagery-tag ${tagCls}`}>{tagText}</span>}
                      </button>
                    );
                  })}
                </section>

                {act3Solved && (
                  <div className="udr-insight-box" aria-live="polite">
                    <span className="udr-insight-label">Lexicon Insight · {run.act3.rootLabel}</span>
                    <div>{run.act3.insight}</div>
                  </div>
                )}
              </>
            )}

            {/* FINALE SUMMARY */}
            {view === 'summary' && (
              <div className="udr-summary-wrap" data-testid="hjv-summary-view">
                <section className="udr-hero-score-block">
                  <div className="udr-hero-eyebrow">
                    Mode 2 Complete ·{' '}
                    <span className="script-rtl" style={{ fontSize: 13 }}>
                      {run.word}
                    </span>{' '}
                    ({run.phonetic})
                  </div>
                  <div className="udr-hero-score" data-testid="hjv-final-score">
                    {currentScore.toLocaleString()} <span className="udr-denom">/ 1,000</span>
                  </div>
                  <div className="udr-hero-sub" style={{ fontSize: 12, color: '#6b5c4a' }}>
                    4-Act Journey Complete · 3 Original Scrolls Verified
                  </div>
                </section>

                <section>
                  <h2 className="udr-section-heading">3-Scroll Proof</h2>
                  <div className="udr-summary-scrolls-grid">
                    {[
                      { tag: 'Anchor', item: run.hunts.anchor },
                      { tag: 'Var 4A', item: run.hunts.varA },
                      { tag: 'Var 4B', item: run.hunts.varB },
                    ].map((s) => (
                      <button
                        key={s.item.id}
                        type="button"
                        className="udr-summary-scroll-card"
                        onClick={() => openHuntZoom(s.item)}
                      >
                        <div style={{ position: 'relative', width: '100%', background: '#E2D3B5', lineHeight: 0 }}>
                          <img
                            src={assetUrl(s.item.imageUrl)}
                            width={s.item.imageWidth || 760}
                            height={s.item.imageHeight || 580}
                            style={{ display: 'block', width: '100%', height: 'auto' }}
                            alt={`${s.item.manuscriptTitle} ${s.item.reference}`}
                          />
                          <span
                            className="udr-scroll-box is-green"
                            style={{
                              left: `${(s.item.bbox.x * 100).toFixed(2)}%`,
                              top: `${(s.item.bbox.y * 100).toFixed(2)}%`,
                              width: `${(s.item.bbox.w * 100).toFixed(2)}%`,
                              height: `${(s.item.bbox.h * 100).toFixed(2)}%`,
                            }}
                          />
                        </div>
                        <div className="udr-summary-scroll-caption">
                          <span className="udr-summary-scroll-ref">
                            {s.tag} · {s.item.reference}
                          </span>
                          <span className="udr-summary-scroll-gloss">&ldquo;{s.item.gloss}&rdquo;</span>
                          <span className="udr-summary-scroll-ms">
                            {shortManuscript(s.item.manuscriptTitle)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                <button
                  type="button"
                  className="udr-concordance-launch-btn"
                  onClick={() => {
                    void hapticLight();
                    onExploreConcordance({
                      englishWord: run.concordance?.englishQuery || run.hunts.anchor.gloss,
                      originalWord: run.word,
                      transliteration: run.phonetic,
                      gloss: run.hunts.anchor.gloss,
                      strongs: run.strongs,
                      sourceVerseRef: 'From Daily Scroll Lab',
                    });
                  }}
                  data-testid="hjv-concordance-btn"
                >
                  <span>
                    Explore {run.word} in Concordance ({run.totalOccurrences} uses)
                  </span>
                  <span aria-hidden="true">→</span>
                </button>

                <button
                  type="button"
                  className="pt-primary-btn is-green"
                  onClick={() => {
                    void hapticLight();
                    if (allModesDone) onGoToVote();
                    else onNextMode();
                  }}
                  data-testid="hjv-next-mode-cta"
                >
                  {allModesDone ? 'Cast Your Vote →' : 'Try Mode 3: Witness →'}
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Persistent 0.0px-Shift Action Bar */}
      {actionVisible && (
        <footer className="udr-action-bar">
          <div className="udr-action-left-slot">
            {showEscape ? (
              <button
                type="button"
                className="udr-btn-escape"
                onClick={() => handleHuntLockIn(true)}
                data-testid="hjv-skip-btn"
              >
                Can&apos;t find / Damaged
              </button>
            ) : (
              <div className={`udr-status-readout ${tierCls}`} aria-live="polite">
                <span className="udr-readout-main">{readoutMain}</span>
                <span className="udr-readout-sub">{readoutSub}</span>
              </div>
            )}
          </div>
          <div className="udr-action-right-slot">
            <button
              type="button"
              className={`udr-btn-primary${ctaGreen ? ' is-green' : ''}`}
              disabled={ctaDisabled}
              onClick={handlePrimaryCta}
              data-testid="hjv-primary-cta"
            >
              {ctaText}
            </button>
          </div>
        </footer>
      )}

      {/* Zoom Modal (document.body portal) */}
      {zoomModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="dg-modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                void hapticLight();
                setZoomModal(null);
              }
            }}
          >
            <div className="dg-modal-panel" onClick={(e) => e.stopPropagation()}>
              <div className="dg-modal-header">
                <h2 className="dg-modal-title">{zoomModal.title}</h2>
                <button
                  type="button"
                  className="dg-modal-close"
                  onClick={() => {
                    void hapticLight();
                    setZoomModal(null);
                  }}
                  aria-label="Close zoom view"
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
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
