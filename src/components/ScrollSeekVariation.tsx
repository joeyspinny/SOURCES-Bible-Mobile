import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DailyFlightSpec, NormalizedBox } from '../types/dailyGames';
import { assetUrl } from '../utils/assetUrl';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';

export interface ScrollSeekVariationProps {
  flightActive: boolean;
  replayCueNonce: number;
  allModesDone: boolean;
  onStartFlight: (spec: Omit<DailyFlightSpec, 'active'>) => void;
  onCompleteMode: (meta: { score: number; elapsedSec: number }) => void;
  onNextMode: () => void;
  onGoToVote: () => void;
}

interface SeekScrollItem {
  id: string;
  order: number;
  bookId: string;
  chapterRef: string;
  manuscriptTitle: string;
  manuscriptShort: string;
  dateLabel: string;
  reference: string;
  language: 'Hebrew' | 'Greek';
  fullVerseEn: string;
  highlightTargetEn: string;
  targetOriginal: string;
  targetDisplay: string;
  transliteration: string;
  gloss: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  bbox: NormalizedBox;
  targetBoxSize: { w: number; h: number };
  hintBand: { yMin: number; yMax: number };
  scholarlyNote: string;
  maxAcc: number;
  maxSpeed: number;
}

interface UserBox {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

interface SeekRoundResult {
  itemId: string;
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

const CUE_STORAGE_KEY = 'sources_ssv_cue_seen_v1';
const MIN_ZOOM = 0.9;
const MAX_ZOOM = 4.5;

const SEEK_PUZZLE_ITEMS: SeekScrollItem[] = [
  {
    id: 'ssv-isa53-nirpa',
    order: 1,
    bookId: 'isaiah',
    chapterRef: 'Isa 53:5',
    manuscriptTitle: 'Great Isaiah Scroll (1QIsaᵃ), Col. XLIV',
    manuscriptShort: '1QIsaᵃ',
    dateLabel: 'c. 125 BCE',
    reference: 'Isaiah 53:5',
    language: 'Hebrew',
    fullVerseEn:
      'But he was pierced for our transgressions; he was crushed for our iniquities; upon him was the chastisement that brought us peace, and with his wounds we are healed.',
    highlightTargetEn: 'healed',
    targetOriginal: 'נרפא',
    targetDisplay: 'נרפא',
    transliteration: 'nir-PA',
    gloss: 'we are healed',
    imageUrl: '/data/daily-puzzles/assets/scroll-seek/dss_isaiah53_nirpa.webp',
    imageWidth: 600,
    imageHeight: 473,
    bbox: { x: 0.4533, y: 0.2304, w: 0.1767, h: 0.1247 },
    targetBoxSize: { w: 0.2085, h: 0.1559 },
    hintBand: { yMin: 0.1633, yMax: 0.4223 },
    scholarlyNote:
      'Written in bold Herodian-era square script on stitched sheepskin around 125 BCE, 1QIsaᵃ preserves Isaiah 53 over a millennium earlier than Masoretic codices.',
    maxAcc: 233,
    maxSpeed: 100,
  },
  {
    id: 'ssv-matt2-bethleem',
    order: 2,
    bookId: 'matthew',
    chapterRef: 'Matt 2:1',
    manuscriptTitle: 'Codex Vaticanus (Vat.gr.1209), p. 1236',
    manuscriptShort: 'Vaticanus',
    dateLabel: 'c. 325–350 CE',
    reference: 'Matthew 2:1',
    language: 'Greek',
    fullVerseEn:
      'Now after Jesus was born in Bethlehem of Judea in the days of Herod the king, behold, wise men from the east came to Jerusalem.',
    highlightTargetEn: 'Bethlehem',
    targetOriginal: 'ΒΗΘΛΕΕΜ',
    targetDisplay: 'ΒΗΘΛΕΕΜ',
    transliteration: 'bayth-le-EM',
    gloss: 'Bethlehem',
    imageUrl: '/data/daily-puzzles/assets/scroll-seek/vaticanus_matt2_bethleem.webp',
    imageWidth: 600,
    imageHeight: 439,
    bbox: { x: 0.4317, y: 0.7221, w: 0.4083, h: 0.1093 },
    targetBoxSize: { w: 0.4818, h: 0.1366 },
    hintBand: { yMin: 0.6902, yMax: 0.8633 },
    scholarlyNote:
      'Written on fine vellum in continuous scriptio continua without word spaces, Vaticanus uses classical 4th-century uncial capitals.',
    maxAcc: 233,
    maxSpeed: 100,
  },
  {
    id: 'ssv-gen1-bereshit',
    order: 3,
    bookId: 'genesis',
    chapterRef: 'Gen 1:1',
    manuscriptTitle: 'Leningrad Codex (Firkovich B 19 A), fol. 1v',
    manuscriptShort: 'Leningrad',
    dateLabel: '1008 CE',
    reference: 'Genesis 1:1',
    language: 'Hebrew',
    fullVerseEn: 'In the beginning, God created the heavens and the earth.',
    highlightTargetEn: 'In the beginning',
    targetOriginal: 'בְּרֵאשִׁית',
    targetDisplay: 'בְּרֵאשִׁית',
    transliteration: 'be-re-SHIT',
    gloss: 'In the beginning',
    imageUrl: '/data/daily-puzzles/assets/scroll-seek/leningrad_gen1_bereshit.webp',
    imageWidth: 600,
    imageHeight: 470,
    bbox: { x: 0.4867, y: 0.2234, w: 0.3733, h: 0.2255 },
    targetBoxSize: { w: 0.4405, h: 0.2819 },
    hintBand: { yMin: 0.1936, yMax: 0.4787 },
    scholarlyNote:
      'Copied in Cairo in 1008 CE with Tiberian Masoretic vowel points and cantillation marks, Leningrad Codex is the oldest complete Hebrew Bible.',
    maxAcc: 234,
    maxSpeed: 100,
  },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function hasSeenCue(): boolean {
  try {
    return window.localStorage.getItem(CUE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markCueSeen(): void {
  try {
    window.localStorage.setItem(CUE_STORAGE_KEY, '1');
  } catch {
    // ignore storage errors
  }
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

function scoreSeekRound(
  item: SeekScrollItem,
  userBox: UserBox | null,
  elapsedMs: number,
  hintUsed: boolean,
  isSkipped: boolean,
): SeekRoundResult {
  const elapsedSec = Math.max(0, elapsedMs / 1000);
  if (isSkipped || !userBox) {
    return {
      itemId: item.id,
      status: 'skipped',
      tier: 'Revealed',
      accuracyPts: 0,
      speedPts: 0,
      totalPts: 0,
      maxAcc: item.maxAcc,
      maxSpeed: item.maxSpeed,
      maxTotal: item.maxAcc + item.maxSpeed,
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

  let tier: SeekRoundResult['tier'] = 'Off Target';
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

  const accuracyPts = Math.round(item.maxAcc * accRatio);
  const speedPts =
    accuracyPts === 0
      ? 0
      : elapsedSec >= 30
        ? 0
        : Math.round(item.maxSpeed * (1 - clamp((elapsedSec - 6) / 22, 0, 1)));

  return {
    itemId: item.id,
    status: accuracyPts > 0 ? 'scored' : 'miss',
    tier,
    accuracyPts,
    speedPts,
    totalPts: accuracyPts + speedPts,
    maxAcc: item.maxAcc,
    maxSpeed: item.maxSpeed,
    maxTotal: item.maxAcc + item.maxSpeed,
    hintUsed,
    elapsedSec,
    accPct: Math.round((accuracyPts / Math.max(1, item.maxAcc)) * 100),
    speedPct: Math.round((speedPts / Math.max(1, item.maxSpeed)) * 100),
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
      <mark className="ss-verse-target-hl">{fullText.slice(idx, idx + targetPhrase.length)}</mark>
      {idx + targetPhrase.length < fullText.length
        ? fullText.slice(idx + targetPhrase.length)
        : null}
    </>
  );
}

export const ScrollSeekVariation: React.FC<ScrollSeekVariationProps> = ({
  flightActive,
  replayCueNonce,
  allModesDone,
  onStartFlight,
  onCompleteMode,
  onNextMode,
  onGoToVote,
}) => {
  const [roundIdx, setRoundIdx] = useState<number>(0);
  const [view, setView] = useState<'play' | 'summary'>('play');
  const [phase, setPhase] = useState<'play' | 'reveal'>('play');
  const [userBox, setUserBox] = useState<UserBox | null>(null);
  const [hintUsed, setHintUsed] = useState<boolean>(false);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [liveClockSec, setLiveClockSec] = useState<number>(0);
  const [results, setResults] = useState<SeekRoundResult[]>([]);
  const [noteExpanded, setNoteExpanded] = useState<boolean>(false);
  const [cueOpen, setCueOpen] = useState<boolean>(() => !hasSeenCue());
  const [zoomUiState, setZoomUiState] = useState({
    atDefault: true,
    canZoomOut: false,
    canZoomIn: true,
  });

  const currentItem = SEEK_PUZZLE_ITEMS[roundIdx] ?? SEEK_PUZZLE_ITEMS[0];
  const totalScore = useMemo(
    () => results.reduce((acc, r) => acc + r.totalPts, 0),
    [results],
  );
  const totalAccuracy = useMemo(
    () => results.reduce((acc, r) => acc + r.accuracyPts, 0),
    [results],
  );
  const totalSpeed = useMemo(
    () => results.reduce((acc, r) => acc + r.speedPts, 0),
    [results],
  );

  // Rolling score counter
  const [displayedScore, setDisplayedScore] = useState<number>(0);
  const [scoreDeltaPill, setScoreDeltaPill] = useState<{ amount: number; key: number } | null>(null);
  const displayedScoreRef = useRef<number>(0);
  displayedScoreRef.current = displayedScore;
  const prevScoreRef = useRef<number>(0);
  const scoreAnimRafRef = useRef<number | null>(null);
  const deltaPillTimerRef = useRef<number | null>(null);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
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
  const cueDismissedRef = useRef<boolean>(false);

  const timerPaused = flightActive || cueOpen || phase !== 'play' || view !== 'play';

  const stateRef = useRef({
    roundIdx,
    currentItem,
    phase,
    userBox,
    hintUsed,
    elapsedMs,
    timerPaused,
    view,
    cueOpen,
  });
  stateRef.current = {
    roundIdx,
    currentItem,
    phase,
    userBox,
    hintUsed,
    elapsedMs,
    timerPaused,
    view,
    cueOpen,
  };

  // Preload all 3 scroll WebPs
  useEffect(() => {
    let alive = true;
    SEEK_PUZZLE_ITEMS.forEach((item) => {
      const resolved = assetUrl(item.imageUrl);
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
  }, []);

  // Replay cue when `?` clicked in Playtest Hub
  useEffect(() => {
    if (prevReplayNonceRef.current === replayCueNonce) return;
    prevReplayNonceRef.current = replayCueNonce;
    if (view === 'play' && phase === 'play') {
      cueDismissedRef.current = false;
      setCueOpen(true);
    }
  }, [phase, replayCueNonce, view]);

  // Rolling header score animation
  useEffect(() => {
    const oldScore = prevScoreRef.current;
    if (totalScore === oldScore) return;
    prevScoreRef.current = totalScore;
    const delta = totalScore - oldScore;
    if (delta <= 0) {
      setDisplayedScore(totalScore);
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
      setDisplayedScore(totalScore);
      return;
    }

    if (scoreAnimRafRef.current !== null) cancelAnimationFrame(scoreAnimRafRef.current);
    const startVal = displayedScoreRef.current;
    const startTime = performance.now();
    const duration = 450;
    const step = (now: number) => {
      const t = clamp((now - startTime) / duration, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      setDisplayedScore(Math.round(startVal + (totalScore - startVal) * ease));
      if (t < 1) {
        scoreAnimRafRef.current = requestAnimationFrame(step);
      } else {
        scoreAnimRafRef.current = null;
        setDisplayedScore(totalScore);
      }
    };
    scoreAnimRafRef.current = requestAnimationFrame(step);
  }, [totalScore]);

  useEffect(() => {
    return () => {
      if (scoreAnimRafRef.current !== null) cancelAnimationFrame(scoreAnimRafRef.current);
      if (deltaPillTimerRef.current !== null) window.clearTimeout(deltaPillTimerRef.current);
      if (cameraAnimRef.current !== null) cancelAnimationFrame(cameraAnimRef.current);
    };
  }, []);

  const syncTimer = useCallback((): number => {
    const now = performance.now();
    const s = stateRef.current;
    let nextMs = s.elapsedMs;
    if (!s.timerPaused) {
      const delta = Math.max(0, now - lastTickMsRef.current);
      nextMs = s.elapsedMs + delta;
      if (delta > 0) {
        setElapsedMs(nextMs);
      }
    }
    lastTickMsRef.current = now;
    return nextMs;
  }, []);

  // Reset elapsedMs = 0 on arrival after 3D flight
  useLayoutEffect(() => {
    const wasActive = prevFlightActiveRef.current;
    prevFlightActiveRef.current = flightActive;
    if (wasActive && !flightActive) {
      lastTickMsRef.current = performance.now();
      setElapsedMs(0);
      setLiveClockSec(0);
      requestAnimationFrame(() => resizeCanvasRef.current());
    } else if (!wasActive && flightActive) {
      lastTickMsRef.current = performance.now();
    }
  }, [flightActive]);

  // Live timer display while active
  useEffect(() => {
    if (timerPaused) {
      lastTickMsRef.current = performance.now();
      return;
    }
    lastTickMsRef.current = performance.now();
    const id = window.setInterval(() => {
      const s = stateRef.current;
      if (s.timerPaused) return;
      const now = performance.now();
      const total = s.elapsedMs + Math.max(0, now - lastTickMsRef.current);
      setLiveClockSec(total / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [timerPaused]);

  const dismissCue = useCallback(() => {
    if (!stateRef.current.cueOpen) return;
    cueDismissedRef.current = true;
    markCueSeen();
    setCueOpen(false);
    lastTickMsRef.current = performance.now();
    setElapsedMs(0);
    setLiveClockSec(0);
  }, []);

  // Escape dismisses cue or collapses note
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (stateRef.current.cueOpen) {
        e.preventDefault();
        e.stopPropagation();
        void hapticLight();
        dismissCue();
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
  }, [dismissCue, noteExpanded]);

  // Canvas & Camera helpers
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
    const item = stateRef.current.currentItem;
    if (!canvas || !item) return null;
    const rect = canvas.getBoundingClientRect();
    const stageW = Math.max(1, rect.width);
    const stageH = Math.max(1, rect.height);
    const imgW = Math.max(1, item.imageWidth);
    const imgH = Math.max(1, item.imageHeight);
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
    const s = stateRef.current;
    if (!canvas || s.view !== 'play') return;
    const c = canvas.getContext('2d');
    const m = getStageMetrics();
    if (!c || !m) return;

    const item = s.currentItem;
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

    if (s.hintUsed && s.phase === 'play' && item.hintBand) {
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
    if (s.userBox) {
      const x1 = m.originX + (s.userBox.cx - s.userBox.w / 2) * m.drawW;
      const y1 = m.originY + (s.userBox.cy - s.userBox.h / 2) * m.drawH;
      const x2 = m.originX + (s.userBox.cx + s.userBox.w / 2) * m.drawW;
      const y2 = m.originY + (s.userBox.cy + s.userBox.h / 2) * m.drawH;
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
    if (s.phase === 'reveal') {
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
      c.fillStyle = s.phase === 'reveal' ? 'rgba(182, 134, 44, 0.14)' : 'rgba(182, 134, 44, 0.2)';
      c.strokeStyle = '#B6862C';
      c.lineWidth = 2.5;
      if (s.phase === 'reveal') c.setLineDash([6, 4]);
      drawRoundedRectPath(c, uRect.x, uRect.y, uRect.w, uRect.h, 5);
      c.fill();
      c.stroke();
      c.restore();

      if (s.phase === 'play') {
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

      const label = `✓ ${item.targetOriginal}`;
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
    if (!container || !canvas || stateRef.current.view !== 'play') return;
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
    if (view === 'play') renderStage();
  }, [view, currentItem.id, phase, hintUsed, userBox, renderStage]);

  useEffect(() => {
    if (view !== 'play') return;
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
  }, [view, currentItem.id, resizeCanvas]);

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
    (item: SeekScrollItem, placedBox: UserBox | null) => {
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

  // Pointer gestures
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (stateRef.current.view !== 'play') return;
      if (stateRef.current.cueOpen) {
        dismissCue();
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
        const s = stateRef.current;
        let mode: 'pan-or-tap' | 'drag-box' | 'drag-grip' = 'pan-or-tap';
        let grabOffsetX = 0;
        let grabOffsetY = 0;
        if (s.phase === 'play' && s.userBox && m) {
          const ub = s.userBox;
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
    [cancelCameraAnim, dismissCue, getStageMetrics],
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
      const s = stateRef.current;
      if (!session) return;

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

      if ((session.mode === 'drag-box' || session.mode === 'drag-grip') && s.userBox) {
        const touchLift =
          session.mode === 'drag-box' && session.pointerType === 'touch' && moveDist > 2
            ? -18 * clamp((moveDist - 2) / 10, 0, 1)
            : 0;
        const u = (pt.x + session.grabOffsetX - m.originX) / m.drawW;
        const v = (pt.y + session.grabOffsetY + touchLift - m.originY) / m.drawH;
        const w = s.userBox.w;
        const h = s.userBox.h;
        setUserBox({
          cx: clamp(u, w / 2, 1 - w / 2),
          cy: clamp(v, h / 2, 1 - h / 2),
          w,
          h,
        });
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
    [clampCamera, getStageMetrics, updateZoomButtons],
  );

  const finishPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>, isCancel: boolean) => {
      if (!activePointersRef.current.has(e.pointerId)) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      activePointersRef.current.delete(e.pointerId);

      const session = dragSessionRef.current;
      const s = stateRef.current;
      if (
        !isCancel &&
        session &&
        session.mode === 'pan-or-tap' &&
        session.maxPointers === 1 &&
        session.pointerId === e.pointerId &&
        s.phase === 'play'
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
            const w = s.currentItem.targetBoxSize.w;
            const h = s.currentItem.targetBoxSize.h;
            void hapticSelection();
            setUserBox({
              cx: clamp(u, w / 2, 1 - w / 2),
              cy: clamp(v, h / 2, 1 - h / 2),
              w,
              h,
            });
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
      if (stateRef.current.view !== 'play') return;
      const rect = e.currentTarget.getBoundingClientRect();
      setZoomAnchored(
        cameraRef.current.zoom * Math.exp(-e.deltaY * 0.0018),
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
    },
    [setZoomAnchored],
  );

  const handleActivateHint = useCallback(() => {
    if (phase !== 'play' || hintUsed) return;
    if (cueOpen) dismissCue();
    void hapticSelection();
    setHintUsed(true);
    if (currentItem.hintBand) {
      const m = getStageMetrics();
      if (!m) return;
      const targetZoom = clamp((m.stageW - 20) / (m.imgW * m.baseScale), 1.05, 1.45);
      const targetScale = m.baseScale * targetZoom;
      const drawW = m.imgW * targetScale;
      const drawH = m.imgH * targetScale;
      const baseOriginX = (m.stageW - drawW) / 2;
      const baseOriginY = (m.stageH - drawH) / 2;
      const focusV = (currentItem.hintBand.yMin + currentItem.hintBand.yMax) / 2;
      const panX = m.stageW * 0.5 - (baseOriginX + 0.5 * drawW);
      const panY = m.stageH * 0.48 - (baseOriginY + focusV * drawH);
      const maxPanX = drawW * 0.5 + m.stageW * 0.35;
      const maxPanY = drawH * 0.5 + m.stageH * 0.35;
      animateCameraTo(targetZoom, clamp(panX, -maxPanX, maxPanX), clamp(panY, -maxPanY, maxPanY), 260);
    }
  }, [animateCameraTo, cueOpen, currentItem.hintBand, dismissCue, getStageMetrics, hintUsed, phase]);

  const handleLockIn = useCallback(
    (isSkipped: boolean) => {
      if (phase !== 'play') return;
      if (!isSkipped && !userBox) return;
      if (cueOpen) dismissCue();
      void hapticMedium();
      const latestMs = syncTimer();
      const res = scoreSeekRound(currentItem, userBox, latestMs, hintUsed, isSkipped);
      revealEnteredMsRef.current = performance.now();
      setPhase('reveal');
      setNoteExpanded(false);
      setResults((prev) => {
        const next = [...prev];
        next[roundIdx] = res;
        return next;
      });
      autoFrameReveal(currentItem, userBox);
    },
    [autoFrameReveal, cueOpen, currentItem, dismissCue, hintUsed, phase, roundIdx, syncTimer, userBox],
  );

  const handleAdvance = useCallback(() => {
    if (flightActive || phase !== 'reveal') return;
    if (performance.now() - revealEnteredMsRef.current < 350) return;
    void hapticLight();

    if (roundIdx < SEEK_PUZZLE_ITEMS.length - 1) {
      const fromItem = SEEK_PUZZLE_ITEMS[roundIdx];
      const nextIdx = roundIdx + 1;
      const toItem = SEEK_PUZZLE_ITEMS[nextIdx];
      cancelCameraAnim();
      cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
      updateZoomButtons();
      setRoundIdx(nextIdx);
      setPhase('play');
      setUserBox(null);
      setHintUsed(false);
      setNoteExpanded(false);
      setElapsedMs(0);
      setLiveClockSec(0);
      lastTickMsRef.current = performance.now();

      onStartFlight({
        flightKey: `ssv-${fromItem.id}-${toItem.id}-${Date.now()}`,
        fromBookId: fromItem.bookId,
        toBookId: toItem.bookId,
        actBadge: `Scroll ${nextIdx + 1} of ${SEEK_PUZZLE_ITEMS.length}`,
        fromTitle: fromItem.chapterRef,
        fromSubtitle: `${fromItem.manuscriptShort} (${fromItem.dateLabel})`,
        toTitle: toItem.chapterRef,
        toSubtitle: `${toItem.manuscriptShort} (${toItem.dateLabel})`,
        targetGloss: toItem.gloss,
      });
      return;
    }

    const totalElapsed = results.reduce((sum, r) => sum + (r?.elapsedSec ?? 0), 0);
    onCompleteMode({
      score: totalScore,
      elapsedSec: Number(totalElapsed.toFixed(1)),
    });
    setView('summary');
  }, [
    cancelCameraAnim,
    flightActive,
    onCompleteMode,
    onStartFlight,
    phase,
    results,
    roundIdx,
    totalScore,
    updateZoomButtons,
  ]);

  const handlePrimaryCta = useCallback(() => {
    if (phase === 'play') {
      handleLockIn(false);
    } else {
      handleAdvance();
    }
  }, [handleAdvance, handleLockIn, phase]);

  const currentResult = results[roundIdx] ?? null;
  const isRtl = currentItem.language === 'Hebrew';

  if (view === 'summary') {
    const endCtaLabel = allModesDone ? 'Cast Your Vote →' : 'Try Mode 2: Journey →';
    return (
      <div className="pt-mode-body ssv-summary-scroll" data-testid="ssv-summary-view">
        <div className="ssv-summary-inner">
          <section className="ssv-hero-card">
            <div className="ssv-hero-eyebrow">Mode 1 Complete · Original Scroll Seek</div>
            <div className="ssv-hero-score" data-testid="ssv-final-score">
              {totalScore.toLocaleString()} <span className="denom">/ 1,000</span>
            </div>
            <div className="ssv-hero-sub">
              Accuracy {totalAccuracy} / 700 · Speed {totalSpeed} / 300
            </div>
          </section>

          <section className="ssv-breakdown-card">
            {SEEK_PUZZLE_ITEMS.map((item, idx) => {
              const r = results[idx];
              const pct = r ? Math.round((r.totalPts / r.maxTotal) * 100) : 0;
              return (
                <div key={item.id} className="ssv-breakdown-row">
                  <div className="ssv-breakdown-left">
                    <span
                      className={`ssv-breakdown-pip${
                        pct >= 80 ? ' is-green' : pct > 0 ? ' is-gold' : ' is-miss'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="ssv-breakdown-meta">
                      <div className="ssv-breakdown-title">
                        {item.reference} · {item.targetDisplay}
                      </div>
                      <div className="ssv-breakdown-sub">
                        {item.manuscriptShort} · {r ? `${r.tier} (${r.elapsedSec.toFixed(1)}s)` : '—'}
                      </div>
                    </div>
                  </div>
                  <div className="ssv-breakdown-pts">
                    {r ? `${r.totalPts}/${r.maxTotal}` : '0'}
                  </div>
                </div>
              );
            })}
          </section>

          <button
            type="button"
            className="pt-primary-btn is-green"
            onClick={() => {
              void hapticLight();
              if (allModesDone) onGoToVote();
              else onNextMode();
            }}
            data-testid="ssv-next-mode-cta"
          >
            {endCtaLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="pt-mode-body ssv-play-layout"
      data-testid="scroll-seek-variation"
      data-timer-paused={timerPaused ? 'true' : 'false'}
    >
      {/* Compact Sub-bar: Scroll Progress + Live Timer + Rolling Score */}
      <div className="pt-subbar">
        <span className="pt-subbar-step" data-testid="ssv-step-label">
          Scroll {roundIdx + 1} / {SEEK_PUZZLE_ITEMS.length}
        </span>
        <span className="pt-subbar-clock" data-testid="ssv-timer">
          {liveClockSec.toFixed(1)}s
        </span>
        <div className="pt-subbar-score-wrap">
          <span className="pt-subbar-score" data-testid="ssv-score">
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

      {/* Prompt Strip */}
      <div className="ss-prompt-strip ssv-prompt-strip">
        <div className="ss-prompt-meta-row">
          <span className="ss-prompt-ref">
            {currentItem.reference} · {currentItem.manuscriptShort} ({currentItem.dateLabel})
          </span>
          <span className="ssv-corpus-tag">{currentItem.language}</span>
        </div>
        <p className="ss-verse-en">
          {renderHighlightedVerse(currentItem.fullVerseEn, currentItem.highlightTargetEn)}
        </p>
        <div className="ss-target-word-row">
          <span
            className={`ss-target-display ${isRtl ? 'is-hebrew' : 'is-greek'}`}
            dir={isRtl ? 'rtl' : 'ltr'}
          >
            {currentItem.targetDisplay}
          </span>
          <span className="ss-target-phonetic-group">
            <span className="ss-target-translit">{currentItem.transliteration}</span>
            <span aria-hidden="true">·</span>
            <span>&ldquo;{currentItem.gloss}&rdquo;</span>
          </span>
        </div>
      </div>

      {/* Live Scroll Canvas + MapTap-style Animated Visual Cue Overlay */}
      <div ref={stageContainerRef} className="ss-stage-container ssv-stage-container">
        <canvas
          ref={stageCanvasRef}
          className="ss-stage-canvas"
          data-testid="ssv-stage-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishPointer(e, false)}
          onPointerCancel={(e) => finishPointer(e, true)}
          onWheel={handleWheel}
        />

        <div className="ss-stage-top-right">
          <button
            type="button"
            className="ss-hint-btn"
            aria-pressed={hintUsed}
            disabled={hintUsed || phase !== 'play'}
            onClick={handleActivateHint}
            data-testid="ssv-hint-btn"
          >
            {hintUsed ? 'Hint · 1–2 lines' : 'Hint'}
          </button>
          <div className="ss-zoom-pill" role="group" aria-label="Zoom controls">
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
            <span className="ss-zoom-divider" aria-hidden="true" />
            <button
              type="button"
              className="is-reset"
              disabled={zoomUiState.atDefault}
              onClick={() => animateCameraTo(1, 0, 0, 200)}
            >
              Reset
            </button>
            <span className="ss-zoom-divider" aria-hidden="true" />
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

        {/* MapTap-Style Animated Visual Demo Overlay */}
        {cueOpen && phase === 'play' && (
          <div
            className="ssv-cue-overlay"
            data-testid="ssv-cue-overlay"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              void hapticSelection();
              dismissCue();
            }}
          >
            <div className="ssv-cue-stage-demo" aria-hidden="true">
              <div className="ssv-cue-sample-glow" />
              <div className="ssv-cue-demo-box" />
              <div className="ssv-cue-ghost-pointer">
                <span className="ssv-cue-pointer-ring" />
                <span className="ssv-cue-pointer-dot" />
              </div>
              <div className="ssv-cue-mini-lock">Lock In ✓</div>
            </div>

            <div className="ssv-cue-bottom-card">
              <p className="ssv-cue-caption">
                Match the Hebrew or Greek shape — tap the scroll to box it.
              </p>
              <button
                type="button"
                className="ssv-cue-start-btn"
                onClick={() => {
                  void hapticSelection();
                  dismissCue();
                }}
                data-testid="ssv-start-btn"
              >
                Start Seek →
              </button>
            </div>
          </div>
        )}

        {!cueOpen && phase === 'play' && !userBox && (
          <div className="ss-tap-hint-pill">Tap scroll to place your target box</div>
        )}

        {phase === 'reveal' && currentItem.scholarlyNote && (
          <div className="ss-reveal-note-wrap">
            <div className="ss-reveal-note-card">
              <button
                type="button"
                className="ss-reveal-note-toggle"
                aria-expanded={noteExpanded}
                onClick={() => setNoteExpanded((p) => !p)}
              >
                <span className="ss-reveal-note-preview">
                  Archival note · {currentItem.manuscriptShort} ({currentItem.dateLabel})
                </span>
                <span className="ss-reveal-note-caret">{noteExpanded ? 'Hide ▴' : 'Note ▾'}</span>
              </button>
              {noteExpanded && <div className="ss-reveal-note-body">{currentItem.scholarlyNote}</div>}
            </div>
          </div>
        )}
      </div>

      {/* 70/30 Reveal Performance Meters */}
      {phase === 'reveal' && currentResult && (
        <div className="udr-hunt-score-meters ssv-reveal-meters" data-testid="ssv-reveal-meters">
          <div className="udr-meters-top-row">
            <div className="udr-meters-badges">
              <span
                className={`udr-tier-pill ${
                  currentResult.status === 'skipped'
                    ? 'is-miss'
                    : currentResult.tier === 'Exact Hit'
                      ? 'is-exact'
                      : currentResult.tier === 'Close' || currentResult.tier === 'Nearby'
                        ? 'is-close'
                        : 'is-miss'
                }`}
              >
                {currentResult.tier}
              </span>
              {currentResult.hintUsed && <span className="udr-hint-cap-tag">Hint -25% cap</span>}
            </div>
            <span className="udr-meters-pts-pill">
              +{currentResult.totalPts} / {currentResult.maxTotal} pts
            </span>
          </div>
          <div className="udr-meters-grid">
            <div className="udr-meter-cell">
              <div className="udr-meter-label-row">
                <span className="udr-meter-label">Accuracy 70%</span>
                <span className="udr-meter-val">
                  {currentResult.accuracyPts}/{currentResult.maxAcc}
                </span>
              </div>
              <div className="udr-meter-track">
                <div
                  className={`udr-meter-fill ${
                    currentResult.accPct >= 80
                      ? 'is-green'
                      : currentResult.accPct >= 40
                        ? 'is-gold'
                        : 'is-terracotta'
                  }`}
                  style={{ width: `${currentResult.accPct}%` }}
                />
              </div>
            </div>
            <div className="udr-meter-cell">
              <div className="udr-meter-label-row">
                <span className="udr-meter-label">Speed 30%</span>
                <span className="udr-meter-val">
                  {currentResult.speedPts}/{currentResult.maxSpeed} · {currentResult.elapsedSec.toFixed(1)}s
                </span>
              </div>
              <div className="udr-meter-track">
                <div
                  className="udr-meter-fill is-gold"
                  style={{ width: `${currentResult.speedPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 0.0px-shift Action Bar */}
      <footer className="ss-action-bar">
        <div className="ss-action-left-slot">
          {phase === 'play' ? (
            <button
              type="button"
              className="ss-btn-escape"
              onClick={() => handleLockIn(true)}
              data-testid="ssv-skip-btn"
            >
              Can&apos;t find / Damaged
            </button>
          ) : (
            <div
              className={`ss-reveal-readout ${
                !currentResult || currentResult.status === 'skipped'
                  ? 'tier-miss'
                  : currentResult.tier === 'Exact Hit'
                    ? 'tier-exact'
                    : currentResult.tier === 'Close' || currentResult.tier === 'Nearby'
                      ? 'tier-close'
                      : 'tier-miss'
              }`}
              aria-live="polite"
            >
              <span className="ss-reveal-main">
                {!currentResult || currentResult.status === 'skipped'
                  ? 'Revealed · 0 pts'
                  : `${currentResult.tier} · +${currentResult.totalPts} pts`}
              </span>
              <span className="ss-reveal-sub">
                {currentResult
                  ? `Acc ${currentResult.accuracyPts}/${currentResult.maxAcc} · Spd ${currentResult.speedPts}/${currentResult.maxSpeed}`
                  : ''}
              </span>
            </div>
          )}
        </div>

        <div className="ss-action-right-slot">
          <button
            type="button"
            className="ss-btn-primary"
            disabled={phase === 'play' && !userBox}
            onClick={handlePrimaryCta}
            data-testid="ssv-primary-cta"
          >
            {phase === 'play'
              ? 'Lock In'
              : roundIdx < SEEK_PUZZLE_ITEMS.length - 1
                ? 'Next Scroll →'
                : 'Finish Seek →'}
          </button>
        </div>
      </footer>
    </div>
  );
};
