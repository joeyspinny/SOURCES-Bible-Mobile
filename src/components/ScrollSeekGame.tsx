import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, RotateCcw, Share2, Sparkles, X } from 'lucide-react';
import type {
  ChallengeContext,
  DailyPuzzleBundle,
  ScrollSeekItem,
  WitnessSubmissionPayload,
  WitnessSubmissionResult,
} from '../types/dailyGames';
import { assetUrl } from '../utils/assetUrl';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { DailyShareModal, type ScrollSeekSharePayload } from './DailyShareModal';
import '../styles/dailyGames.css';

export interface ScrollSeekRoundResult {
  itemId: string;
  isBonus: boolean;
  status: 'scored' | 'miss' | 'flagged';
  tier: string;
  witnessLabel: string;
  accuracyPts: number;
  speedPts: number;
  totalPts: number;
  iou: number;
  coverage: number;
  hintUsed: boolean;
  elapsedSec: number;
}

export interface ScrollSeekCompletionPayload {
  day: string;
  dailyScore: number;
  dailyAccuracy: number;
  dailySpeed: number;
  witnessStatus: string;
  results: ScrollSeekRoundResult[];
}

export interface ScrollSeekGameProps {
  bundle: DailyPuzzleBundle | null;
  day: string;
  loading?: boolean;
  error?: string | null;
  challenge?: ChallengeContext | null;
  onClose: () => void;
  onCompleteRun?: (summary: ScrollSeekCompletionPayload) => void;
  onSubmitWitness: (payload: WitnessSubmissionPayload) => Promise<WitnessSubmissionResult>;
  buildShareUrl: (params: ChallengeContext) => string;
}

interface UserBox {
  cx: number;
  cy: number;
  w: number;
  h: number;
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

const SCROLL_SEEK_TUTORIAL_KEY = 'scroll_seek_tutorial_seen_v1';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  containerW: number;
  containerH: number;
}

function hasSeenScrollSeekTutorial(): boolean {
  try {
    return window.localStorage.getItem(SCROLL_SEEK_TUTORIAL_KEY) === '1';
  } catch {
    return false;
  }
}

function markScrollSeekTutorialSeen(): void {
  try {
    window.localStorage.setItem(SCROLL_SEEK_TUTORIAL_KEY, '1');
  } catch {
    // Ignore storage write errors
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function isHebrewItem(item: ScrollSeekItem): boolean {
  return item.language === 'Hebrew' || /[\u0590-\u05FF]/.test(item.targetDisplay);
}

function getRankTitle(score: number): string {
  if (score >= 900) return 'Master Paleographer';
  if (score >= 760) return 'Senior Archivist';
  if (score >= 580) return 'Scriptorium Scribe';
  if (score >= 350) return 'Manuscript Reader';
  return 'Apprentice Scribe';
}

function getStatusEmoji(res: ScrollSeekRoundResult | null | undefined): string {
  if (!res) return '⬜';
  if (res.status === 'flagged') return '🚩';
  if (res.tier === 'Exact Hit') return '🟩';
  if (res.tier === 'Close') return '🟨';
  if (res.accuracyPts > 0) return '🟧';
  return '⬜';
}

function shortManuscriptName(title: string): string {
  if (title.includes('Isaiah')) return 'Great Isaiah Scroll (c. 125 BCE)';
  if (title.includes('Vaticanus')) return 'Codex Vaticanus (c. 325–350 CE)';
  if (title.includes('Leningrad')) return 'Leningrad Codex (1008 CE)';
  if (title.includes('4Q7')) return '4Q7 Genesis Fragment';
  return title;
}

function shortBreakdownTag(title: string): string {
  if (title.includes('Isaiah')) return '1QIsaᵃ';
  if (title.includes('Habakkuk') || title.includes('1QpHab')) return '1QpHab';
  if (title.includes('Psalms Scroll') || title.includes('11Q5')) return '11Q5';
  if (title.includes('Vaticanus')) return 'Vaticanus';
  if (title.includes('Sinaiticus')) return 'Sinaiticus';
  if (title.includes('Alexandrinus')) return 'Alexandrinus';
  if (title.includes('Bezae')) return 'Codex Bezae';
  if (title.includes('Leningrad')) return 'Leningrad';
  if (title.includes('4Q7')) return '4Q7';
  if (title.includes('Papyrus 46') || title.includes('P46')) return 'P46';
  if (title.includes('Papyrus 45') || title.includes('P45')) return 'P45';
  if (title.includes('Aleppo')) return 'Aleppo';
  return title.length > 18 ? `${title.slice(0, 17)}…` : title;
}

function intersectionArea(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x2 <= x1 || y2 <= y1) return 0;
  return (x2 - x1) * (y2 - y1);
}

function scoreRound(
  item: ScrollSeekItem,
  userBox: UserBox | null,
  elapsedSec: number,
  isFlagged: boolean,
  hintUsed: boolean,
): ScrollSeekRoundResult {
  if (isFlagged || !userBox) {
    return {
      itemId: item.id,
      isBonus: Boolean(item.isBonus),
      status: 'flagged',
      tier: 'Flagged',
      witnessLabel: 'Flagged',
      accuracyPts: 0,
      speedPts: 0,
      totalPts: 0,
      iou: 0,
      coverage: 0,
      hintUsed,
      elapsedSec,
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

  let tier = 'Off Target';
  let rawAcc = 0;

  if (coverage >= 0.65 || iou >= 0.48 || centerDist <= 0.3 * wordDiag) {
    tier = 'Exact Hit';
    const s = clamp(
      Math.max(
        (coverage - 0.65) / 0.35,
        (iou - 0.48) / 0.42,
        (0.3 - distRatio) / 0.3,
      ),
      0,
      1,
    );
    rawAcc = Math.round(170 + 10 * s);
  } else if (coverage >= 0.4 || iou >= 0.25 || centerDist <= 0.65 * wordDiag) {
    tier = 'Close';
    const s = clamp(
      Math.max(
        (coverage - 0.4) / 0.25,
        (iou - 0.25) / 0.23,
        (0.65 - distRatio) / 0.35,
      ),
      0,
      1,
    );
    rawAcc = Math.round(140 + 29 * s);
  } else if (coverage >= 0.15 || centerDist <= 1.2 * wordDiag) {
    tier = 'Nearby';
    const s = clamp(
      Math.max((coverage - 0.15) / 0.25, (1.2 - distRatio) / 0.55),
      0,
      1,
    );
    rawAcc = Math.round(95 + 44 * s);
  } else {
    tier = 'Off Target';
    rawAcc = Math.round(clamp(94 * (1 - (distRatio - 1.2) / 3.0), 0, 94));
  }

  const accuracyPts = hintUsed ? Math.max(0, rawAcc - 15) : rawAcc;
  const speedPts =
    accuracyPts === 0
      ? 0
      : Math.round(clamp(20 - 16 * clamp((elapsedSec - 12) / 38, 0, 1), 4, 20));
  const totalPts = accuracyPts + speedPts;

  let witnessLabel = 'Close';
  if (tier === 'Exact Hit' || tier === 'Close') witnessLabel = 'Verified';
  else if (accuracyPts === 0) witnessLabel = 'Uncertain';

  return {
    itemId: item.id,
    isBonus: Boolean(item.isBonus),
    status: accuracyPts > 0 ? 'scored' : 'miss',
    tier,
    witnessLabel,
    accuracyPts,
    speedPts,
    totalPts,
    iou,
    coverage,
    hintUsed,
    elapsedSec,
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
  const gx = boxX + boxW / 2 - gripW / 2;
  const gy = boxY + boxH + 4;
  return { x: gx, y: gy, w: gripW, h: gripH };
}

function renderHighlightedVerse(fullText: string, targetPhrase: string): React.ReactNode {
  if (!targetPhrase) return fullText;
  const lowerFull = fullText.toLowerCase();
  const lowerTarget = targetPhrase.toLowerCase();
  const idx = lowerFull.indexOf(lowerTarget);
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

export const ScrollSeekGame: React.FC<ScrollSeekGameProps> = ({
  bundle,
  day,
  loading = false,
  error = null,
  challenge = null,
  onClose,
  onCompleteRun,
  onSubmitWitness,
  buildShareUrl,
}) => {
  const dailyItems = useMemo(
    () =>
      (bundle?.scrollSeek.items ?? [])
        .filter((it) => !it.isBonus)
        .sort((a, b) => Number(a.order) - Number(b.order)),
    [bundle],
  );
  const bonusItem = useMemo(
    () => (bundle?.scrollSeek.items ?? []).find((it) => it.isBonus) ?? null,
    [bundle],
  );
  const allRounds = useMemo(
    () => (bonusItem ? [...dailyItems, bonusItem] : [...dailyItems]),
    [dailyItems, bonusItem],
  );

  const [view, setView] = useState<'play' | 'bridge' | 'summary'>('play');
  const [roundIdx, setRoundIdx] = useState<number>(0);
  const [phase, setPhase] = useState<'play' | 'reveal'>('play');
  const [hintUsed, setHintUsed] = useState<boolean>(false);
  const [userBox, setUserBox] = useState<UserBox | null>(null);
  const [results, setResults] = useState<ScrollSeekRoundResult[]>([]);
  const [witnessStatus, setWitnessStatus] = useState<string>('Skipped');
  const [witnessReceipt, setWitnessReceipt] = useState<WitnessSubmissionResult | null>(null);
  const [cueDismissed, setCueDismissed] = useState<boolean>(false);
  const [showPostPlaceCue, setShowPostPlaceCue] = useState<boolean>(false);
  const [noteExpanded, setNoteExpanded] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [shareOpen, setShareOpen] = useState<boolean>(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => !hasSeenScrollSeekTutorial());
  const [tutorialStep, setTutorialStep] = useState<0 | 1 | 2>(0);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [zoomUiState, setZoomUiState] = useState<{
    atDefault: boolean;
    canZoomOut: boolean;
    canZoomIn: boolean;
  }>({ atDefault: true, canZoomOut: false, canZoomIn: true });

  const playViewRef = useRef<HTMLDivElement | null>(null);
  const promptStripRef = useRef<HTMLDivElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const actionBarRef = useRef<HTMLElement | null>(null);
  const scrollViewRef = useRef<HTMLDivElement | null>(null);
  const helpCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const tutorialAdvanceTimerRef = useRef<number | null>(null);

  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const cameraRef = useRef<CameraState>({ zoom: 1, panX: 0, panY: 0 });
  const cameraAnimRef = useRef<number | null>(null);
  const activePointersRef = useRef<
    Map<number, { x: number; y: number; startX: number; startY: number; type: string }>
  >(new Map());
  const dragSessionRef = useRef<DragSession | null>(null);

  // Refs synced to latest state for synchronous canvas rendering & timer tracking
  const roundActiveMsRef = useRef<number>(0);
  const lastTickMsRef = useRef<number>(performance.now());
  const revealEnteredMsRef = useRef<number>(0);
  const stateRef = useRef({
    view,
    roundIdx,
    phase,
    hintUsed,
    userBox,
    helpOpen,
    shareOpen,
    cueDismissed,
    tutorialOpen,
    tutorialStep,
  });
  stateRef.current = {
    view,
    roundIdx,
    phase,
    hintUsed,
    userBox,
    helpOpen,
    shareOpen,
    cueDismissed,
    tutorialOpen,
    tutorialStep,
  };

  const currentItem: ScrollSeekItem | null = allRounds[roundIdx] ?? null;
  const currentItemRef = useRef<ScrollSeekItem | null>(currentItem);
  currentItemRef.current = currentItem;

  const dailyTotals = useMemo(() => {
    const daily = results.filter((r) => !r.isBonus);
    const dailyScore = daily.reduce((s, r) => s + r.totalPts, 0);
    const dailyAccuracy = daily.reduce((s, r) => s + r.accuracyPts, 0);
    const dailySpeed = daily.reduce((s, r) => s + r.speedPts, 0);
    return { dailyScore, dailyAccuracy, dailySpeed };
  }, [results]);

  // Reset run if bundle/day changes
  useEffect(() => {
    setView('play');
    setRoundIdx(0);
    setPhase('play');
    setHintUsed(false);
    setUserBox(null);
    setResults([]);
    setWitnessStatus('Skipped');
    setWitnessReceipt(null);
    setNoteExpanded(false);
    setShowPostPlaceCue(false);
    cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
    roundActiveMsRef.current = 0;
    lastTickMsRef.current = performance.now();
  }, [bundle?.date, day]);

  // Preload manuscript crop images
  useEffect(() => {
    if (!allRounds.length) return;
    let alive = true;
    allRounds.forEach((item) => {
      const resolvedUrl = assetUrl(item.imageUrl);
      if (!resolvedUrl || imageCacheRef.current.has(resolvedUrl)) return;
      const img = new Image();
      img.onload = () => {
        if (alive) renderStageRef.current();
      };
      img.src = resolvedUrl;
      imageCacheRef.current.set(resolvedUrl, img);
    });
    return () => {
      alive = false;
    };
  }, [allRounds]);

  const syncTimer = useCallback(() => {
    const now = performance.now();
    const s = stateRef.current;
    if (
      s.view === 'play' &&
      s.phase === 'play' &&
      !s.helpOpen &&
      !s.shareOpen &&
      !s.tutorialOpen
    ) {
      roundActiveMsRef.current += Math.max(0, now - lastTickMsRef.current);
    }
    lastTickMsRef.current = now;
  }, []);

  const updateZoomButtons = useCallback(() => {
    const cam = cameraRef.current;
    const atDefault =
      Math.abs(cam.zoom - 1) < 0.015 && Math.abs(cam.panX) < 1.5 && Math.abs(cam.panY) < 1.5;
    setZoomUiState({
      atDefault,
      canZoomOut: cam.zoom > 0.905,
      canZoomIn: cam.zoom < 3.995,
    });
  }, []);

  const getStageMetrics = useCallback((): StageMetrics | null => {
    const canvas = stageCanvasRef.current;
    const item = currentItemRef.current;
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

  const cancelCameraAnim = useCallback(() => {
    if (cameraAnimRef.current !== null) {
      cancelAnimationFrame(cameraAnimRef.current);
      cameraAnimRef.current = null;
    }
  }, []);

  const renderStage = useCallback(() => {
    const canvas = stageCanvasRef.current;
    const item = currentItemRef.current;
    if (!canvas || !item) return;
    const ctx = canvas.getContext('2d');
    const m = getStageMetrics();
    if (!ctx || !m) return;

    const s = stateRef.current;

    // Archival desk background
    ctx.fillStyle = '#D7C8AC';
    ctx.fillRect(0, 0, m.stageW, m.stageH);

    // Manuscript drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(30, 23, 16, 0.24)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#EDE2CB';
    ctx.fillRect(m.originX, m.originY, m.drawW, m.drawH);
    ctx.restore();

    const resolvedUrl = assetUrl(item.imageUrl);
    const img = imageCacheRef.current.get(resolvedUrl);
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, m.originX, m.originY, m.drawW, m.drawH);
    } else {
      ctx.fillStyle = '#5C4D3C';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Loading manuscript scan…', m.stageW / 2, m.stageH / 2);
    }

    // Subtle border
    ctx.strokeStyle = 'rgba(92, 77, 60, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(m.originX, m.originY, m.drawW, m.drawH);

    // 1-2 Line Hint Spotlight Mask during play
    if (s.hintUsed && s.phase === 'play' && item.hintBand) {
      const y1 = m.originY + clamp(item.hintBand.yMin, 0, 1) * m.drawH;
      const y2 = m.originY + clamp(item.hintBand.yMax, 0, 1) * m.drawH;
      ctx.save();
      ctx.fillStyle = 'rgba(30, 23, 16, 0.72)';
      if (y1 > m.originY) {
        ctx.fillRect(m.originX, m.originY, m.drawW, y1 - m.originY);
      }
      if (y2 < m.originY + m.drawH) {
        ctx.fillRect(m.originX, y2, m.drawW, m.originY + m.drawH - y2);
      }
      ctx.strokeStyle = 'rgba(182, 134, 44, 0.88)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(m.originX, y1);
      ctx.lineTo(m.originX + m.drawW, y1);
      ctx.moveTo(m.originX, y2);
      ctx.lineTo(m.originX + m.drawW, y2);
      ctx.stroke();
      ctx.restore();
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

    if (uRect && gRect) {
      const centerDist = Math.hypot(uRect.cx - gRect.cx, uRect.cy - gRect.cy);
      if (centerDist > 12) {
        ctx.save();
        ctx.strokeStyle = 'rgba(30, 23, 16, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(uRect.cx, uRect.cy);
        ctx.lineTo(gRect.cx, gRect.cy);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (uRect) {
      ctx.save();
      ctx.fillStyle =
        s.phase === 'reveal' ? 'rgba(168, 124, 56, 0.14)' : 'rgba(168, 124, 56, 0.19)';
      ctx.strokeStyle = '#A87C38';
      ctx.lineWidth = 2.5;
      if (s.phase === 'reveal') {
        ctx.setLineDash([6, 4]);
      }
      drawRoundedRectPath(ctx, uRect.x, uRect.y, uRect.w, uRect.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (s.phase === 'play') {
        const grip = getGripRect(uRect.x, uRect.y, uRect.w, uRect.h);
        ctx.save();
        ctx.shadowColor = 'rgba(30, 23, 16, 0.25)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 1;
        ctx.fillStyle = '#A87C38';
        drawRoundedRectPath(ctx, grip.x, grip.y, grip.w, grip.h, 6);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = '#FAF6EC';
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        const midY = grip.y + grip.h / 2;
        ctx.beginPath();
        ctx.moveTo(grip.x + 8, midY - 1.5);
        ctx.lineTo(grip.x + grip.w - 8, midY - 1.5);
        ctx.moveTo(grip.x + 8, midY + 1.5);
        ctx.lineTo(grip.x + grip.w - 8, midY + 1.5);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (gRect) {
      ctx.save();
      ctx.fillStyle = 'rgba(42, 92, 67, 0.22)';
      ctx.strokeStyle = '#2A5C43';
      ctx.lineWidth = 2.6;
      drawRoundedRectPath(ctx, gRect.x, gRect.y, gRect.w, gRect.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const label = 'Verified Manuscript Word';
      ctx.save();
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      const textW = ctx.measureText(label).width;
      const pillW = Math.ceil(textW + 16);
      const pillH = 22;

      const pillX = clamp(gRect.cx - pillW / 2, 8, Math.max(8, m.stageW - pillW - 8));
      let pillY = gRect.y - pillH - 6;
      if (pillY < 48) {
        pillY = gRect.y + gRect.h + 6;
      }
      pillY = clamp(pillY, 8, Math.max(8, m.stageH - 54 - pillH));

      ctx.shadowColor = 'rgba(30, 23, 16, 0.22)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = '#2A5C43';
      drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 999);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = '#FAF6EC';
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
      ctx.restore();
    }
  }, [getStageMetrics]);

  const renderStageRef = useRef(renderStage);
  renderStageRef.current = renderStage;

  const animateCameraTo = useCallback(
    (targetZoom: number, targetPanX: number, targetPanY: number, durationMs = 280) => {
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

  const resizeCanvas = useCallback(() => {
    const container = stageContainerRef.current;
    const canvas = stageCanvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderStageRef.current();
  }, []);

  // Re-render canvas whenever state changes
  useEffect(() => {
    if (view === 'play') {
      renderStage();
    }
  }, [view, roundIdx, phase, hintUsed, userBox, renderStage]);

  // ResizeObserver on stageContainer + window resize (must re-run when loading/error/item mounts the canvas)
  useEffect(() => {
    if (view !== 'play' || loading || error || !currentItem) return;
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
  }, [view, loading, error, currentItem, resizeCanvas]);

  const setZoomAnchored = useCallback(
    (newZoom: number, anchorX: number, anchorY: number) => {
      cancelCameraAnim();
      const mBefore = getStageMetrics();
      if (!mBefore) return;
      const u = (anchorX - mBefore.originX) / mBefore.drawW;
      const v = (anchorY - mBefore.originY) / mBefore.drawH;
      cameraRef.current.zoom = clamp(newZoom, 0.9, 4.0);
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
    (item: ScrollSeekItem, placedBox: UserBox | null) => {
      const m = getStageMetrics();
      if (!m) return;
      const gt = item.bbox;
      const tlX = m.originX + gt.x * m.drawW;
      const tlY = m.originY + gt.y * m.drawH;
      const brX = m.originX + (gt.x + gt.w) * m.drawW;
      const brY = m.originY + (gt.y + gt.h) * m.drawH;

      const outOfView =
        tlX < 24 || brX > m.stageW - 24 || tlY < 52 || brY > m.stageH - 60;

      if (!outOfView && cameraRef.current.zoom >= 1.1) return;

      const targetZoom = clamp(Math.max(cameraRef.current.zoom, 1.35), 0.9, 2.2);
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
      let panX = m.stageW * 0.5 - (baseOriginX + focusU * drawW);
      let panY = m.stageH * 0.46 - (baseOriginY + focusV * drawH);
      const maxPanX = drawW * 0.5 + m.stageW * 0.35;
      const maxPanY = drawH * 0.5 + m.stageH * 0.35;
      panX = clamp(panX, -maxPanX, maxPanX);
      panY = clamp(panY, -maxPanY, maxPanY);

      animateCameraTo(targetZoom, panX, panY, 260);
    },
    [animateCameraTo, getStageMetrics],
  );

  // Canvas pointer & wheel handlers
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (stateRef.current.view !== 'play') return;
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
        const curBox = stateRef.current.userBox;

        if (stateRef.current.phase === 'play' && curBox && m) {
          const tlX = m.originX + (curBox.cx - curBox.w / 2) * m.drawW;
          const tlY = m.originY + (curBox.cy - curBox.h / 2) * m.drawH;
          const brX = m.originX + (curBox.cx + curBox.w / 2) * m.drawW;
          const brY = m.originY + (curBox.cy + curBox.h / 2) * m.drawH;
          const bw = brX - tlX;
          const bh = brY - tlY;
          const grip = getGripRect(tlX, tlY, bw, bh);

          if (
            pt.x >= grip.x - 10 &&
            pt.x <= grip.x + grip.w + 10 &&
            pt.y >= grip.y - 4 &&
            pt.y <= grip.y + grip.h + 8
          ) {
            mode = 'drag-grip';
          } else if (
            pt.x >= tlX - 6 &&
            pt.x <= tlX + bw + 6 &&
            pt.y >= tlY - 6 &&
            pt.y <= tlY + bh + 6
          ) {
            mode = 'drag-box';
          }

          if (mode === 'drag-grip' || mode === 'drag-box') {
            const centerX = m.originX + curBox.cx * m.drawW;
            const centerY = m.originY + curBox.cy * m.drawH;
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
      if (!session) return;

      if (session.mode === 'pinch' && activePointersRef.current.size >= 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        cameraRef.current.zoom = clamp(
          session.startZoom * (dist / session.startDist),
          0.9,
          4.0,
        );
        const mAfter = getStageMetrics();
        if (!mAfter) return;
        const projX = mAfter.originX + session.normMid.u * mAfter.drawW;
        const projY = mAfter.originY + session.normMid.v * mAfter.drawH;
        cameraRef.current.panX += midX - projX;
        cameraRef.current.panY += midY - projY;
        clampCamera(mAfter);
        updateZoomButtons();
        renderStageRef.current();
        return;
      }

      if (session.mode === 'pinch' || session.pointerId !== e.pointerId) return;

      const moveDist = Math.hypot(pt.x - session.startX, pt.y - session.startY);
      const m = getStageMetrics();
      if (!m) return;

      if (session.mode === 'drag-box' || session.mode === 'drag-grip') {
        const curBox = stateRef.current.userBox;
        if (!curBox) return;
        if (moveDist > 4 && !stateRef.current.cueDismissed) {
          setCueDismissed(true);
          setShowPostPlaceCue(false);
        }
        const touchLift =
          session.mode === 'drag-box' && session.pointerType === 'touch' && moveDist > 2
            ? -18 * clamp((moveDist - 2) / 10, 0, 1)
            : 0;
        const targetScreenX = pt.x + session.grabOffsetX;
        const targetScreenY = pt.y + session.grabOffsetY + touchLift;
        const u = (targetScreenX - m.originX) / m.drawW;
        const v = (targetScreenY - m.originY) / m.drawH;
        setUserBox({
          cx: clamp(u, curBox.w / 2, 1 - curBox.w / 2),
          cy: clamp(v, curBox.h / 2, 1 - curBox.h / 2),
          w: curBox.w,
          h: curBox.h,
        });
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
        const dx = pt.x - session.lastX;
        const dy = pt.y - session.lastY;
        session.lastX = pt.x;
        session.lastY = pt.y;
        cameraRef.current.panX += dx;
        cameraRef.current.panY += dy;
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
      if (
        !isCancel &&
        session &&
        session.mode === 'pan-or-tap' &&
        session.maxPointers === 1 &&
        session.pointerId === e.pointerId &&
        stateRef.current.phase === 'play'
      ) {
        const moveDist = Math.hypot(pt.x - session.startX, pt.y - session.startY);
        const item = currentItemRef.current;
        const m = getStageMetrics();
        if (moveDist < 6 && item && m) {
          if (
            pt.x >= m.originX - 24 &&
            pt.x <= m.originX + m.drawW + 24 &&
            pt.y >= m.originY - 24 &&
            pt.y <= m.originY + m.drawH + 24
          ) {
            const u = (pt.x - m.originX) / m.drawW;
            const v = (pt.y - m.originY) / m.drawH;
            const w = item.targetBoxSize.w;
            const h = item.targetBoxSize.h;
            void hapticSelection();
            setUserBox({
              cx: clamp(u, w / 2, 1 - w / 2),
              cy: clamp(v, h / 2, 1 - h / 2),
              w,
              h,
            });
            if (stateRef.current.tutorialOpen && stateRef.current.tutorialStep === 1) {
              if (tutorialAdvanceTimerRef.current !== null) {
                window.clearTimeout(tutorialAdvanceTimerRef.current);
              }
              tutorialAdvanceTimerRef.current = window.setTimeout(() => {
                tutorialAdvanceTimerRef.current = null;
                setTutorialStep((prev) => (prev === 1 ? 2 : prev));
              }, 340);
            } else if (!stateRef.current.cueDismissed && stateRef.current.roundIdx === 0) {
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
      if (stateRef.current.view !== 'play') return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const factor = Math.exp(-e.deltaY * 0.0018);
      setZoomAnchored(cameraRef.current.zoom * factor, pt.x, pt.y);
    },
    [setZoomAnchored],
  );

  const loadRound = useCallback(
    (idx: number) => {
      cancelCameraAnim();
      cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
      roundActiveMsRef.current = 0;
      lastTickMsRef.current = performance.now();
      setView('play');
      setRoundIdx(idx);
      setPhase('play');
      setHintUsed(false);
      setUserBox(null);
      setNoteExpanded(false);
      setShowPostPlaceCue(false);
      updateZoomButtons();
    },
    [cancelCameraAnim, updateZoomButtons],
  );

  const handleActivateHint = useCallback(() => {
    if (view !== 'play' || phase !== 'play' || hintUsed || !currentItem) return;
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
      const focusU = 0.5;
      const focusV = (currentItem.hintBand.yMin + currentItem.hintBand.yMax) / 2;
      const maxPanX = drawW * 0.5 + m.stageW * 0.35;
      const maxPanY = drawH * 0.5 + m.stageH * 0.35;
      const panX = clamp(m.stageW * 0.5 - (baseOriginX + focusU * drawW), -maxPanX, maxPanX);
      const panY = clamp(m.stageH * 0.48 - (baseOriginY + focusV * drawH), -maxPanY, maxPanY);
      animateCameraTo(targetZoom, panX, panY, 280);
    }
  }, [animateCameraTo, currentItem, getStageMetrics, hintUsed, phase, view]);

  const handleLockIn = useCallback(
    (isFlagged: boolean) => {
      if (view !== 'play' || phase !== 'play' || !currentItem) return;
      if (!isFlagged && !userBox) return;

      void hapticMedium();
      syncTimer();
      const elapsedSec = roundActiveMsRef.current / 1000;
      const res = scoreRound(currentItem, userBox, elapsedSec, isFlagged, hintUsed);

      const nextResults = [...results];
      nextResults[roundIdx] = res;
      setResults(nextResults);

      if (currentItem.isBonus) {
        setWitnessStatus(res.witnessLabel);
        void onSubmitWitness({
          day,
          itemId: currentItem.id,
          box: isFlagged ? null : userBox,
          status: isFlagged ? 'flagged' : 'placed',
          accuracyPts: res.accuracyPts,
        })
          .then((receipt) => setWitnessReceipt(receipt))
          .catch(() => {});
      }

      revealEnteredMsRef.current = performance.now();
      setPhase('reveal');
      setNoteExpanded(false);
      setShowPostPlaceCue(false);
      autoFrameReveal(currentItem, userBox);
    },
    [
      autoFrameReveal,
      currentItem,
      day,
      hintUsed,
      onSubmitWitness,
      phase,
      results,
      roundIdx,
      syncTimer,
      userBox,
      view,
    ],
  );

  const openSummary = useCallback(
    (overrideWitnessStatus?: string) => {
      cancelCameraAnim();
      setView('summary');
      const finalWitness = overrideWitnessStatus ?? witnessStatus;
      onCompleteRun?.({
        day,
        dailyScore: dailyTotals.dailyScore,
        dailyAccuracy: dailyTotals.dailyAccuracy,
        dailySpeed: dailyTotals.dailySpeed,
        witnessStatus: finalWitness,
        results,
      });
      if (scrollViewRef.current) {
        scrollViewRef.current.scrollTop = 0;
      }
    },
    [
      cancelCameraAnim,
      dailyTotals.dailyAccuracy,
      dailyTotals.dailyScore,
      dailyTotals.dailySpeed,
      day,
      onCompleteRun,
      results,
      witnessStatus,
    ],
  );

  const handlePrimaryCtaClick = useCallback(() => {
    if (view !== 'play' || !currentItem) return;
    if (phase === 'play') {
      handleLockIn(false);
      return;
    }

    // Ignore accidental rapid double-click within 350ms of entering reveal
    if (performance.now() - revealEnteredMsRef.current < 350) return;

    // phase === 'reveal' -> advance synchronously (0ms delay)
    void hapticLight();
    if (!currentItem.isBonus && roundIdx < dailyItems.length - 1) {
      loadRound(roundIdx + 1);
      return;
    }
    if (!currentItem.isBonus && roundIdx === dailyItems.length - 1) {
      cancelCameraAnim();
      setView('bridge');
      if (scrollViewRef.current) {
        scrollViewRef.current.scrollTop = 0;
      }
      return;
    }
    openSummary();
  }, [
    cancelCameraAnim,
    currentItem,
    dailyItems.length,
    handleLockIn,
    loadRound,
    openSummary,
    phase,
    roundIdx,
    view,
  ]);

  const handleResetGame = useCallback(() => {
    void hapticLight();
    setResults([]);
    setWitnessStatus('Skipped');
    setWitnessReceipt(null);
    loadRound(0);
  }, [loadRound]);

  const isTutorialVisible =
    tutorialOpen && !loading && !error && view === 'play' && phase === 'play' && Boolean(currentItem);

  const dismissTutorial = useCallback(() => {
    if (tutorialAdvanceTimerRef.current !== null) {
      window.clearTimeout(tutorialAdvanceTimerRef.current);
      tutorialAdvanceTimerRef.current = null;
    }
    markScrollSeekTutorialSeen();
    setTutorialOpen(false);
    lastTickMsRef.current = performance.now();
  }, []);

  const handleReplayTutorial = useCallback(() => {
    void hapticLight();
    setHelpOpen(false);
    if (view !== 'play') {
      setResults([]);
      setWitnessStatus('Skipped');
      setWitnessReceipt(null);
      loadRound(0);
    } else if (phase !== 'play') {
      loadRound(roundIdx);
    }
    setTutorialStep(0);
    setTutorialOpen(true);
  }, [loadRound, phase, roundIdx, view]);

  // Cleanup any pending Step 2 auto-advance timer on unmount
  useEffect(() => {
    return () => {
      if (tutorialAdvanceTimerRef.current !== null) {
        window.clearTimeout(tutorialAdvanceTimerRef.current);
        tutorialAdvanceTimerRef.current = null;
      }
    };
  }, []);

  // Help Modal Escape & focus management
  useEffect(() => {
    if (!helpOpen) return;
    syncTimer();
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => helpCloseBtnRef.current?.focus(), 10);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setHelpOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown, true);
      lastTickMsRef.current = performance.now();
      if (
        lastFocusedRef.current &&
        typeof lastFocusedRef.current.focus === 'function' &&
        document.contains(lastFocusedRef.current)
      ) {
        lastFocusedRef.current.focus();
      }
    };
  }, [helpOpen, syncTimer]);

  // Live Interactive Tutorial timer pause & Escape key handling
  useEffect(() => {
    if (!tutorialOpen) return;
    syncTimer();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !stateRef.current.helpOpen && !stateRef.current.shareOpen) {
        e.preventDefault();
        e.stopPropagation();
        dismissTutorial();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      lastTickMsRef.current = performance.now();
    };
  }, [tutorialOpen, syncTimer, dismissTutorial]);

  // Measure live target element inside .ss-play-view for crisp spotlight ring
  useLayoutEffect(() => {
    if (!isTutorialVisible) {
      setSpotlightRect(null);
      return;
    }

    const measure = () => {
      const container = playViewRef.current;
      const target =
        tutorialStep === 0
          ? promptStripRef.current
          : tutorialStep === 1
            ? stageContainerRef.current
            : actionBarRef.current;
      if (!container || !target) return;

      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      if (cRect.width <= 0 || cRect.height <= 0) return;

      const padX = 4;
      const padY = tutorialStep === 1 ? 4 : 2;
      const rawLeft = tRect.left - cRect.left + padX;
      const rawTop = tRect.top - cRect.top + padY;
      const rawW = Math.max(24, tRect.width - padX * 2);
      const rawH = Math.max(24, tRect.height - padY * 2);

      const left = clamp(rawLeft, 2, Math.max(2, cRect.width - 26));
      const top = clamp(rawTop, 2, Math.max(2, cRect.height - 26));
      const width = clamp(rawW, 24, Math.max(24, cRect.width - left - 2));
      const height = clamp(rawH, 24, Math.max(24, cRect.height - top - 2));

      setSpotlightRect({
        top,
        left,
        width,
        height,
        containerW: cRect.width,
        containerH: cRect.height,
      });
    };

    measure();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && playViewRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(playViewRef.current);
      if (promptStripRef.current) ro.observe(promptStripRef.current);
      if (stageContainerRef.current) ro.observe(stageContainerRef.current);
      if (actionBarRef.current) ro.observe(actionBarRef.current);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [isTutorialVisible, tutorialStep, bannerDismissed, challenge, currentItem?.id]);

  // Provenance list deduplicated by imageUrl
  const provenanceItems = useMemo(() => {
    const seen = new Set<string>();
    const list: ScrollSeekItem[] = [];
    dailyItems.forEach((it) => {
      if (!seen.has(it.imageUrl)) {
        seen.add(it.imageUrl);
        list.push(it);
      }
    });
    if (bonusItem && witnessStatus !== 'Skipped' && !seen.has(bonusItem.imageUrl)) {
      seen.add(bonusItem.imageUrl);
      list.push(bonusItem);
    }
    return list;
  }, [bonusItem, dailyItems, witnessStatus]);

  const challengeUrl = useMemo(
    () =>
      buildShareUrl({
        game: 'scroll-seek',
        day,
        challengeScore: dailyTotals.dailyScore,
      }),
    [buildShareUrl, dailyTotals.dailyScore, day],
  );

  const sharePayload: ScrollSeekSharePayload = useMemo(
    () => ({
      game: 'scroll-seek',
      day,
      dailyScore: dailyTotals.dailyScore,
      dailyAccuracy: dailyTotals.dailyAccuracy,
      dailySpeed: dailyTotals.dailySpeed,
      rankTitle: getRankTitle(dailyTotals.dailyScore),
      witnessStatus,
      bonusRef: bonusItem
        ? `${shortBreakdownTag(bonusItem.manuscriptTitle)} ${bonusItem.reference}`
        : '4Q7 Gen 1:6',
      items: dailyItems,
      results: dailyItems.map((_, i) => results[i] ?? null),
    }),
    [bonusItem, dailyItems, dailyTotals, day, results, witnessStatus],
  );

  const currentResult = results[roundIdx] ?? null;

  return (
    <section
      className="dg-shell dg-shell--scroll-seek"
      aria-label="Scroll Seek Daily Manuscript Challenge"
      data-testid="scroll-seek-game"
      data-tutorial-open={isTutorialVisible ? 'true' : 'false'}
      data-timer-paused={isTutorialVisible || helpOpen || shareOpen ? 'true' : 'false'}
    >
      {/* Slim 52px Header */}
      <header className="dg-header">
        <div className="dg-header-left">
          <button
            type="button"
            className="dg-back-btn"
            onClick={() => {
              void hapticLight();
              onClose();
            }}
            aria-label="Back to Home"
            data-testid="ss-back-btn"
          >
            <ChevronLeft size={16} />
            <span>Back</span>
          </button>
          <h1 className="dg-title">Scroll Seek</h1>
        </div>

        <div className="ss-header-meta">
          <span className="ss-tabular-stat ss-word-counter" data-testid="ss-word-counter">
            {view === 'play' && currentItem
              ? currentItem.isBonus
                ? 'Witness Bonus'
                : `${currentItem.order} / ${dailyItems.length}`
              : `${dailyItems.length} / ${dailyItems.length}`}
          </span>
          <span className="ss-tabular-stat ss-score-counter" data-testid="ss-score-counter">
            {dailyTotals.dailyScore} pts
          </span>
          <button
            type="button"
            className="ss-help-btn"
            onClick={() => {
              void hapticLight();
              setHelpOpen(true);
            }}
            aria-label="How to play Scroll Seek"
            data-testid="ss-help-btn"
          >
            ?
          </button>
        </div>
      </header>

      {/* Optional Friend Challenge Banner */}
      {challenge?.game === 'scroll-seek' &&
        challenge.challengeScore !== undefined &&
        !bannerDismissed && (
          <div className="dg-challenge-banner" data-testid="ss-challenge-banner">
            <span className="dg-challenge-banner-text">
              <Sparkles size={13} style={{ flexShrink: 0 }} />
              <span>
                A friend scored{' '}
                <strong>{challenge.challengeScore.toLocaleString()} / 1,000</strong> on Today&apos;s
                Scroll Seek — can you beat it?
              </span>
            </span>
            <button
              type="button"
              className="dg-challenge-banner-close"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss challenge banner"
            >
              <X size={14} />
            </button>
          </div>
        )}

      {/* Loading / Error State */}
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
          <button type="button" className="ss-btn-secondary" onClick={onClose}>
            Return Home
          </button>
        </div>
      )}

      {/* Play View */}
      {!loading && !error && view === 'play' && currentItem && (
        <div ref={playViewRef} className="ss-play-view">
          <div ref={promptStripRef} className="ss-prompt-strip" data-testid="ss-prompt-strip">
            <div className="ss-prompt-meta-row">
              <span className="ss-prompt-ref">
                {currentItem.reference} · {shortManuscriptName(currentItem.manuscriptTitle)}
              </span>
              {currentItem.isBonus && (
                <span className="ss-prompt-bonus-tag">Witness Bonus</span>
              )}
            </div>
            <p className="ss-verse-en">
              {renderHighlightedVerse(currentItem.fullVerseEn, currentItem.highlightTargetEn)}
            </p>
            <div className="ss-target-word-row">
              <span
                className={`ss-target-display ${
                  isHebrewItem(currentItem) ? 'is-hebrew' : 'is-greek'
                }`}
                dir={isHebrewItem(currentItem) ? 'rtl' : 'ltr'}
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

          <div ref={stageContainerRef} className="ss-stage-container">
            <canvas
              ref={stageCanvasRef}
              className="ss-stage-canvas"
              data-testid="ss-stage-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => finishPointer(e, false)}
              onPointerCancel={(e) => finishPointer(e, true)}
              onWheel={handleWheel}
            />

            {showPostPlaceCue && !cueDismissed && phase === 'play' && (
              <div className="ss-gesture-cue" role="status">
                <span>Drag box or gold grip to refine · Drag outside or pinch to zoom</span>
                <button
                  type="button"
                  className="ss-gesture-cue-close"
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

            <div className="ss-stage-top-right">
              <button
                type="button"
                id="hint-btn"
                className="ss-hint-btn"
                aria-pressed={hintUsed ? 'true' : 'false'}
                disabled={hintUsed || phase !== 'play'}
                onClick={handleActivateHint}
                data-testid="ss-hint-btn"
              >
                {hintUsed ? 'Hint · 1–2 lines' : 'Hint'}
              </button>

              <div className="ss-zoom-pill" role="group" aria-label="Manuscript zoom controls">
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

            {phase === 'play' && !userBox && !isTutorialVisible && (
              <div className="ss-tap-hint-pill">Tap scroll to place your target box</div>
            )}

            {phase === 'reveal' && currentItem.scholarlyNote && (
              <div className="ss-reveal-note-wrap">
                <div className="ss-reveal-note-card">
                  <button
                    type="button"
                    className="ss-reveal-note-toggle"
                    aria-expanded={noteExpanded}
                    onClick={() => setNoteExpanded((prev) => !prev)}
                  >
                    <span className="ss-reveal-note-preview">
                      Archival note · {shortBreakdownTag(currentItem.manuscriptTitle)} (
                      {currentItem.dateLabel})
                    </span>
                    <span className="ss-reveal-note-caret">
                      {noteExpanded ? 'Hide ▴' : 'Note ▾'}
                    </span>
                  </button>
                  {noteExpanded && (
                    <div className="ss-reveal-note-body">{currentItem.scholarlyNote}</div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 0.0px Shift Persistent Footer Grid */}
          <footer ref={actionBarRef} id="action-bar" className="ss-action-bar">
            <div className="ss-action-left-slot">
              {phase === 'play' ? (
                <button
                  type="button"
                  className="ss-btn-escape"
                  onClick={() => handleLockIn(true)}
                  data-testid="ss-flag-btn"
                >
                  Can&apos;t find / Damaged
                </button>
              ) : (
                <div
                  className={`ss-reveal-readout ${
                    currentItem.isBonus
                      ? currentResult?.status === 'flagged'
                        ? 'tier-miss'
                        : currentResult?.witnessLabel === 'Verified'
                          ? 'tier-exact'
                          : (currentResult?.accuracyPts ?? 0) > 0
                            ? 'tier-close'
                            : 'tier-miss'
                      : currentResult?.status === 'flagged'
                        ? 'tier-miss'
                        : currentResult?.tier === 'Exact Hit'
                          ? 'tier-exact'
                          : currentResult?.tier === 'Close' || currentResult?.tier === 'Nearby'
                            ? 'tier-close'
                            : 'tier-miss'
                  }`}
                  aria-live="polite"
                  data-testid="ss-reveal-readout"
                >
                  {currentItem.isBonus ? (
                    currentResult?.status === 'flagged' ? (
                      <>
                        <span className="ss-reveal-main">Witness · Flagged</span>
                        <span className="ss-reveal-sub">
                          {witnessReceipt?.message || 'Marked damaged / unreadable'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="ss-reveal-main">
                          {currentResult?.witnessLabel === 'Verified'
                            ? 'Witness Verified'
                            : `Witness · ${currentResult?.witnessLabel || 'Recorded'}`}
                        </span>
                        <span className="ss-reveal-sub">
                          {witnessReceipt
                            ? `${witnessReceipt.consensusCount} witnesses agreed`
                            : `${Math.round((currentResult?.coverage ?? 0) * 100)}% overlap · Saving…`}
                        </span>
                      </>
                    )
                  ) : currentResult?.status === 'flagged' ? (
                    <>
                      <span className="ss-reveal-main">Flagged · 0 pts</span>
                      <span className="ss-reveal-sub">Marked damaged / unclear</span>
                    </>
                  ) : (
                    <>
                      <span className="ss-reveal-main">
                        {currentResult?.tier} · +{currentResult?.totalPts ?? 0} pts
                      </span>
                      <span className="ss-reveal-sub">
                        Acc {currentResult?.accuracyPts ?? 0}/180 · Speed{' '}
                        {currentResult?.speedPts ?? 0}/20
                        {currentResult?.hintUsed ? ' · Hint' : ''}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="ss-action-right-slot">
              <button
                type="button"
                id="primary-cta"
                className="ss-btn-primary"
                disabled={phase === 'play' && !userBox}
                onClick={handlePrimaryCtaClick}
                data-testid="ss-primary-cta"
              >
                {phase === 'play'
                  ? 'Lock In'
                  : !currentItem.isBonus && roundIdx < dailyItems.length - 1
                    ? 'Next Word →'
                    : 'Continue →'}
              </button>
            </div>
          </footer>

          {/* Live In-Context 3-Step Interactive Spotlight Tutorial */}
          {isTutorialVisible && spotlightRect && (
            <div
              className="ss-tutorial-layer"
              data-testid="ss-tutorial-overlay"
              data-step={tutorialStep + 1}
              aria-live="polite"
            >
              {/* 4-panel darkened backdrop framing the live UI element without blocking Step 2 scroll taps */}
              <div
                className="ss-tutorial-dim"
                style={{ top: 0, left: 0, right: 0, height: `${spotlightRect.top}px` }}
                aria-hidden="true"
              />
              <div
                className="ss-tutorial-dim"
                style={{
                  top: `${spotlightRect.top + spotlightRect.height}px`,
                  left: 0,
                  right: 0,
                  bottom: 0,
                }}
                aria-hidden="true"
              />
              <div
                className="ss-tutorial-dim"
                style={{
                  top: `${spotlightRect.top}px`,
                  left: 0,
                  width: `${spotlightRect.left}px`,
                  height: `${spotlightRect.height}px`,
                }}
                aria-hidden="true"
              />
              <div
                className="ss-tutorial-dim"
                style={{
                  top: `${spotlightRect.top}px`,
                  left: `${spotlightRect.left + spotlightRect.width}px`,
                  right: 0,
                  height: `${spotlightRect.height}px`,
                }}
                aria-hidden="true"
              />

              {/* Warm-gold spotlight ring around the live element */}
              <div
                className={`ss-tutorial-ring${tutorialStep === 1 ? ' is-interactive' : ''}`}
                data-testid="ss-tutorial-spotlight-ring"
                style={{
                  top: `${spotlightRect.top}px`,
                  left: `${spotlightRect.left}px`,
                  width: `${spotlightRect.width}px`,
                  height: `${spotlightRect.height}px`,
                }}
              />

              {/* Subtle pulsing tap cue on the real manuscript during Step 2 */}
              {tutorialStep === 1 && !userBox && (
                <div
                  className="ss-tutorial-tap-cue"
                  data-testid="ss-tutorial-tap-cue"
                  aria-hidden="true"
                  style={{
                    top: `${spotlightRect.top + clamp(spotlightRect.height * 0.34, 62, 165)}px`,
                    left: `${spotlightRect.left + spotlightRect.width / 2}px`,
                  }}
                >
                  <span className="ss-tutorial-tap-pulse" />
                  <span className="ss-tutorial-tap-dot" />
                </div>
              )}

              {/* Compact Opaque Archival Tooltip Card */}
              <div
                className="ss-tutorial-card"
                role="dialog"
                aria-modal="false"
                aria-labelledby="ss-tutorial-title"
                data-testid="ss-tutorial-card"
                style={
                  tutorialStep === 0
                    ? {
                        top: `${clamp(
                          spotlightRect.top + spotlightRect.height + 10,
                          8,
                          Math.max(8, spotlightRect.containerH - 224),
                        )}px`,
                      }
                    : tutorialStep === 1
                      ? {
                          bottom: `${Math.max(
                            10,
                            spotlightRect.containerH -
                              (spotlightRect.top + spotlightRect.height) +
                              12,
                          )}px`,
                        }
                      : {
                          bottom: `${Math.max(
                            10,
                            spotlightRect.containerH - spotlightRect.top + 10,
                          )}px`,
                        }
                }
              >
                <div className="ss-tutorial-card-top">
                  <div className="ss-tutorial-badges">
                    <span className="ss-tutorial-step-pill">Step {tutorialStep + 1} of 3</span>
                    <span className="ss-tutorial-timer-pill" data-testid="ss-tutorial-timer-pill">
                      Timer paused
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ss-tutorial-close-btn"
                    onClick={() => {
                      void hapticLight();
                      dismissTutorial();
                    }}
                    aria-label="Skip tutorial"
                    data-testid="ss-tutorial-close"
                  >
                    <X size={15} />
                  </button>
                </div>

                {tutorialStep === 0 && (
                  <>
                    <h2 className="ss-tutorial-title" id="ss-tutorial-title">
                      1. Match the Letter Shapes
                    </h2>
                    <p className="ss-tutorial-copy">
                      Read the highlighted English word, then look at the ancient Hebrew or Greek
                      word below it. You don&apos;t need to read Hebrew or Greek—just match the
                      shapes!
                    </p>
                  </>
                )}

                {tutorialStep === 1 && (
                  <>
                    <h2 className="ss-tutorial-title" id="ss-tutorial-title">
                      2. Tap &amp; Drag on the Real Scroll
                    </h2>
                    <p className="ss-tutorial-copy">
                      Tap anywhere on this real ancient manuscript to place your box, or drag the
                      gold handle to line it up. Need help? Tap <strong>Hint</strong> to narrow the
                      scroll to 1–2 lines.
                    </p>
                  </>
                )}

                {tutorialStep === 2 && (
                  <>
                    <h2 className="ss-tutorial-title" id="ss-tutorial-title">
                      3. Lock In &amp; Score / 1,000
                    </h2>
                    <p className="ss-tutorial-copy">
                      Tap <strong>Lock In</strong> to compare against the verified manuscript match.
                      Find <strong>5 real words</strong> (OT &amp; NT) for a score out of 1,000,
                      plus a <strong>Bonus Witness</strong> round where AI got stumped!
                    </p>
                  </>
                )}

                <div className="ss-tutorial-actions">
                  {tutorialStep === 0 ? (
                    <button
                      type="button"
                      className="ss-tutorial-btn-secondary"
                      onClick={() => {
                        void hapticLight();
                        dismissTutorial();
                      }}
                      data-testid="ss-tutorial-skip"
                    >
                      Skip
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ss-tutorial-btn-secondary"
                      onClick={() => {
                        void hapticSelection();
                        if (tutorialAdvanceTimerRef.current !== null) {
                          window.clearTimeout(tutorialAdvanceTimerRef.current);
                          tutorialAdvanceTimerRef.current = null;
                        }
                        setTutorialStep((prev) => (prev === 2 ? 1 : 0));
                      }}
                      data-testid="ss-tutorial-back"
                    >
                      Back
                    </button>
                  )}

                  {tutorialStep < 2 ? (
                    <button
                      type="button"
                      className="ss-tutorial-btn-primary"
                      onClick={() => {
                        void hapticSelection();
                        if (tutorialAdvanceTimerRef.current !== null) {
                          window.clearTimeout(tutorialAdvanceTimerRef.current);
                          tutorialAdvanceTimerRef.current = null;
                        }
                        setTutorialStep((prev) => (prev === 0 ? 1 : 2));
                      }}
                      data-testid="ss-tutorial-next"
                    >
                      Next ({tutorialStep + 1}/3) →
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ss-tutorial-btn-primary"
                      onClick={() => {
                        void hapticLight();
                        dismissTutorial();
                      }}
                      data-testid="ss-tutorial-finish"
                    >
                      {roundIdx === 0
                        ? 'Start Word 1 →'
                        : `Resume ${currentItem.isBonus ? 'Witness' : `Word ${currentItem.order}`} →`}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bridge View (After Word 5 -> Bonus Witness Round) */}
      {!loading && !error && view === 'bridge' && (
        <div ref={scrollViewRef} className="ss-scroll-view" data-testid="ss-bridge-view">
          <div className="ss-hero-score-block">
            <div className="ss-hero-eyebrow">Daily 5-Word Score</div>
            <div className="ss-hero-score">
              {dailyTotals.dailyScore.toLocaleString()} <span className="denom">/ 1,000</span>
            </div>
            <div className="ss-hero-rank">{getRankTitle(dailyTotals.dailyScore)}</div>
            <div className="ss-score-sub-strip">
              <div>
                Accuracy <strong>{dailyTotals.dailyAccuracy}</strong> / 900
              </div>
              <div>
                Speed <strong>{dailyTotals.dailySpeed}</strong> / 100
              </div>
            </div>
          </div>

          <div className="ss-breakdown-list">
            {dailyItems.map((item, i) => {
              const res = results[i];
              return (
                <div key={item.id} className="ss-breakdown-row">
                  <div className="ss-breakdown-left">
                    <span className="ss-breakdown-glyph">{getStatusEmoji(res)}</span>
                    <div className="ss-breakdown-info">
                      <div className="ss-breakdown-ref">
                        {item.reference} · {shortBreakdownTag(item.manuscriptTitle)}
                      </div>
                      <div className="ss-breakdown-word">
                        {item.targetDisplay} ({item.transliteration}) — &ldquo;{item.gloss}&rdquo;
                      </div>
                    </div>
                  </div>
                  <div className="ss-breakdown-pts">{res ? `${res.totalPts} / 200` : '0 / 200'}</div>
                </div>
              );
            })}
          </div>

          {bonusItem && (
            <div className="ss-bridge-card">
              <h2 className="ss-bridge-title">Two or Three Witnesses · AI-Stumped Bonus</h2>
              <p className="ss-bridge-body">
                Automated OCR struggled on {bonusItem.manuscriptTitle} ({bonusItem.reference}) for{' '}
                <strong>{bonusItem.targetDisplay}</strong> (<em>{bonusItem.transliteration}</em>,
                &ldquo;{bonusItem.gloss}&rdquo;). Verify the reading as a human witness.
              </p>
              <button
                type="button"
                className="ss-btn-primary"
                onClick={() => {
                  void hapticLight();
                  loadRound(dailyItems.length);
                }}
                data-testid="ss-enter-bonus-btn"
              >
                Enter Bonus Witness Round →
              </button>
              <button
                type="button"
                className="ss-btn-secondary"
                onClick={() => {
                  void hapticLight();
                  setWitnessStatus('Skipped');
                  openSummary('Skipped');
                }}
                data-testid="ss-skip-bonus-btn"
              >
                Skip to Summary
              </button>
            </div>
          )}
        </div>
      )}

      {/* Summary View */}
      {!loading && !error && view === 'summary' && (
        <div ref={scrollViewRef} className="ss-scroll-view" data-testid="ss-summary-view">
          <div className="ss-hero-score-block">
            <div className="ss-hero-eyebrow">Daily Challenge Complete</div>
            <div className="ss-hero-score">
              {dailyTotals.dailyScore.toLocaleString()} <span className="denom">/ 1,000</span>
            </div>
            <div className="ss-hero-rank">{getRankTitle(dailyTotals.dailyScore)}</div>
            <div className="ss-score-sub-strip">
              <div>
                Accuracy <strong>{dailyTotals.dailyAccuracy}</strong> / 900
              </div>
              <div>
                Speed <strong>{dailyTotals.dailySpeed}</strong> / 100
              </div>
            </div>
          </div>

          {witnessReceipt && (
            <div className="ss-witness-consensus" data-testid="ss-witness-receipt">
              {witnessReceipt.message} ({witnessReceipt.consensusCount} human witnesses)
            </div>
          )}

          <div>
            <h2 className="ss-section-heading">Daily Word Breakdown</h2>
            <div className="ss-breakdown-list" style={{ marginTop: 8 }}>
              {dailyItems.map((item, i) => {
                const res = results[i];
                return (
                  <div key={item.id} className="ss-breakdown-row">
                    <div className="ss-breakdown-left">
                      <span className="ss-breakdown-glyph">{getStatusEmoji(res)}</span>
                      <div className="ss-breakdown-info">
                        <div className="ss-breakdown-ref">
                          {item.reference} · {shortBreakdownTag(item.manuscriptTitle)}
                        </div>
                        <div className="ss-breakdown-word">
                          {item.targetDisplay} ({item.transliteration}) — &ldquo;{item.gloss}&rdquo;
                        </div>
                      </div>
                    </div>
                    <div className="ss-breakdown-pts">
                      {res ? `${res.totalPts} / 200` : '0 / 200'}
                    </div>
                  </div>
                );
              })}

              {bonusItem && (
                <div className="ss-breakdown-row">
                  <div className="ss-breakdown-left">
                    <span className="ss-breakdown-glyph">
                      {witnessStatus === 'Verified'
                        ? '🌿'
                        : witnessStatus === 'Flagged'
                          ? '🚩'
                          : witnessStatus === 'Skipped'
                            ? '⏭️'
                            : '🟡'}
                    </span>
                    <div className="ss-breakdown-info">
                      <div className="ss-breakdown-ref">
                        {bonusItem.reference} · {shortBreakdownTag(bonusItem.manuscriptTitle)}
                      </div>
                      <div className="ss-breakdown-word">
                        Witness Bonus: {bonusItem.targetDisplay} ({bonusItem.transliteration})
                      </div>
                    </div>
                  </div>
                  <span
                    className={`ss-witness-badge ${
                      witnessStatus === 'Verified'
                        ? 'is-verified'
                        : witnessStatus === 'Close'
                          ? 'is-close'
                          : ''
                    }`}
                  >
                    {witnessStatus}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div>
            <h2 className="ss-section-heading">Manuscript Provenance Notes</h2>
            <div className="ss-provenance-list" style={{ marginTop: 8 }}>
              {provenanceItems.map((item) => (
                <div key={item.id} className="ss-provenance-item">
                  <div className="ss-provenance-title">
                    {item.manuscriptTitle} · {item.dateLabel}
                  </div>
                  <div className="ss-provenance-note">{item.scholarlyNote}</div>
                  <div className="ss-provenance-cite">
                    {item.provenance} ({item.license})
                    {item.wikimediaUrl && (
                      <>
                        {' '}
                        —{' '}
                        <a href={item.wikimediaUrl} target="_blank" rel="noopener noreferrer">
                          Source archive
                        </a>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="ss-summary-actions">
            <button
              type="button"
              className="ss-btn-primary"
              onClick={() => {
                void hapticLight();
                setShareOpen(true);
              }}
              data-testid="ss-share-btn"
            >
              <Share2 size={15} />
              <span>Share &amp; Challenge a Friend</span>
            </button>
            <div className="ss-summary-secondary-row">
              <button type="button" className="ss-btn-secondary" onClick={handleResetGame}>
                Play Again
              </button>
              <button type="button" className="ss-btn-secondary" onClick={onClose}>
                Back to Home
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Portaled Help Modal */}
      {helpOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="dg-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ss-help-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setHelpOpen(false);
            }}
          >
            <div className="dg-modal-panel" onClick={(e) => e.stopPropagation()}>
              <div className="dg-modal-header">
                <h2 className="dg-modal-title" id="ss-help-modal-title">
                  How to Play Scroll Seek
                </h2>
                <button
                  ref={helpCloseBtnRef}
                  type="button"
                  className="dg-modal-close"
                  onClick={() => setHelpOpen(false)}
                  aria-label="Close help"
                >
                  <X size={17} />
                </button>
              </div>
              <ul className="dg-help-list">
                <li>
                  <strong>Read the verse above:</strong> Match the highlighted English phrase and
                  target Hebrew or Greek word to the real manuscript photograph below.
                </li>
                <li>
                  <strong>Tap to place:</strong> Tap anywhere on the scroll to drop your pre-sized
                  gold target box.
                </li>
                <li>
                  <strong>Fine-tune without finger cover:</strong> Drag inside the box or pull its
                  bottom-center gold grip tab.
                </li>
                <li>
                  <strong>Pan, zoom &amp; Hint:</strong> Drag outside the box, pinch, or use{' '}
                  <strong>− / Reset / +</strong>. Need a nudge? Tap <strong>Hint</strong> to
                  spotlight the target 1–2 lines (−15 accuracy pts).
                </li>
                <li>
                  <strong>Scoring &amp; Escape Hatch:</strong> Each daily word scores up to{' '}
                  <strong>200 pts</strong> (180 accuracy + 20 speed). If damaged or unreadable, tap{' '}
                  <strong>Can&apos;t find / Damaged</strong>.
                </li>
              </ul>
              <div className="dg-modal-actions-stack">
                <button
                  type="button"
                  className="dg-modal-btn-secondary"
                  onClick={handleReplayTutorial}
                  data-testid="ss-replay-tutorial-btn"
                >
                  <RotateCcw size={14} />
                  <span>Replay Interactive Tutorial</span>
                </button>
                <button
                  type="button"
                  className="dg-modal-btn-primary"
                  onClick={() => setHelpOpen(false)}
                >
                  Back to Scroll
                </button>
              </div>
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

export default ScrollSeekGame;
