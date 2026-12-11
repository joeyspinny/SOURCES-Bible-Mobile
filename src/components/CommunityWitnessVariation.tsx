import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  DailyFlightSpec,
  NormalizedBox,
  WitnessConsensusResponse,
} from '../types/dailyGames';
import { assetUrl } from '../utils/assetUrl';
import { submitWitnessConsensus } from '../utils/dailyGamesApi';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';

export interface CommunityWitnessVariationProps {
  flightActive: boolean;
  replayCueNonce: number;
  onStartFlight: (spec: Omit<DailyFlightSpec, 'active'>) => void;
  onCompleteMode: (meta: { consensusPoints: number; wordsMapped: number }) => void;
  onGoToVote: () => void;
}

interface WitnessFragment {
  itemId: string;
  order: number;
  bookId: string;
  chapterRef: string;
  reference: string;
  manuscriptTitle: string;
  manuscriptShort: string;
  dateLabel: string;
  language: 'Hebrew' | 'Greek';
  fullVerseEn: string;
  highlightTargetEn: string;
  targetDisplay: string;
  transliteration: string;
  gloss: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  truthBox: NormalizedBox;
  targetBoxSize: { w: number; h: number };
  aiGuessBox: NormalizedBox;
  aiConfidence: string;
  damageNote: string;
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

const MIN_ZOOM = 0.9;
const MAX_ZOOM = 4.5;

const WITNESS_FRAGMENTS: WitnessFragment[] = [
  {
    itemId: 'witness-4q7-raqia',
    order: 1,
    bookId: 'genesis',
    chapterRef: 'Gen 1:6',
    reference: 'Genesis 1:6',
    manuscriptTitle: 'Qumran Cave 4 Genesis Fragment (4Q7 / 4QGenᵍ)',
    manuscriptShort: '4Q7 DSS',
    dateLabel: 'c. 50 BCE – 50 CE',
    language: 'Hebrew',
    fullVerseEn:
      'And God said, Let there be an expanse in the midst of the waters, and let it separate the waters from the waters.',
    highlightTargetEn: 'expanse',
    targetDisplay: 'רקיע',
    transliteration: 'ra-KI-a',
    gloss: 'expanse',
    imageUrl: '/data/daily-puzzles/assets/scroll-seek/bonus_4q7_gen1_raqia.webp',
    imageWidth: 600,
    imageHeight: 475,
    truthBox: { x: 0.2817, y: 0.5495, w: 0.22, h: 0.1411 },
    targetBoxSize: { w: 0.2596, h: 0.1764 },
    aiGuessBox: { x: 0.41, y: 0.43, w: 0.22, h: 0.14 },
    aiConfidence: '38%',
    damageNote: 'Vertical leather crease + mineral salt crust',
  },
  {
    itemId: 'witness-1qisa-niggas',
    order: 2,
    bookId: 'isaiah',
    chapterRef: 'Isa 53:7',
    reference: 'Isaiah 53:7',
    manuscriptTitle: 'Great Isaiah Scroll (1QIsaᵃ), Col. XLIV',
    manuscriptShort: '1QIsaᵃ',
    dateLabel: 'c. 125 BCE',
    language: 'Hebrew',
    fullVerseEn:
      'He was oppressed, and he was afflicted, yet he opened not his mouth; like a lamb that is led to the slaughter...',
    highlightTargetEn: 'oppressed',
    targetDisplay: 'נגש',
    transliteration: 'nig-GAS',
    gloss: 'was oppressed',
    imageUrl: '/data/daily-puzzles/assets/scroll-seek/dss_isaiah53_niggas.webp',
    imageWidth: 600,
    imageHeight: 473,
    truthBox: { x: 0.1817, y: 0.666, w: 0.1617, h: 0.1121 },
    targetBoxSize: { w: 0.1908, h: 0.1401 },
    aiGuessBox: { x: 0.26, y: 0.56, w: 0.18, h: 0.12 },
    aiConfidence: '41%',
    damageNote: 'Tight unvocalized Qumran script near margin wear',
  },
  {
    itemId: 'witness-p46-logon',
    order: 3,
    bookId: 'philippians',
    chapterRef: 'Phil 4:15',
    reference: 'Philippians 4:15',
    manuscriptTitle: 'Papyrus 46 (Chester Beatty II)',
    manuscriptShort: 'Papyrus 46',
    dateLabel: 'c. 200 CE',
    language: 'Greek',
    fullVerseEn:
      '...no church shared with me in the matter of giving and receiving, except you alone.',
    highlightTargetEn: 'matter',
    targetDisplay: 'ΛΟΓΟΝ',
    transliteration: 'logon',
    gloss: 'matter / account',
    imageUrl: '/data/daily-puzzles/assets/unified/r3_h2.webp',
    imageWidth: 760,
    imageHeight: 580,
    truthBox: { x: 0.5209, y: 0.4024, w: 0.1643, h: 0.0793 },
    targetBoxSize: { w: 0.1939, h: 0.0991 },
    aiGuessBox: { x: 0.39, y: 0.32, w: 0.18, h: 0.09 },
    aiConfidence: '34%',
    damageNote: 'Worn Egyptian papyrus fibers & continuous script',
  },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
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

export const CommunityWitnessVariation: React.FC<CommunityWitnessVariationProps> = ({
  flightActive,
  replayCueNonce,
  onStartFlight,
  onCompleteMode,
  onGoToVote,
}) => {
  const [view, setView] = useState<'landing' | 'play' | 'summary'>('landing');
  const [fragIdx, setFragIdx] = useState<number>(0);
  const [phase, setPhase] = useState<'play' | 'submitting' | 'reveal'>('play');
  const [userBox, setUserBox] = useState<UserBox | null>(null);
  const [aiGuessVisible, setAiGuessVisible] = useState<boolean>(true);
  const [cueBannerVisible, setCueBannerVisible] = useState<boolean>(true);
  const [responses, setResponses] = useState<WitnessConsensusResponse[]>([]);
  const [zoomUiState, setZoomUiState] = useState({
    atDefault: true,
    canZoomOut: false,
    canZoomIn: true,
  });

  const currentFrag = WITNESS_FRAGMENTS[fragIdx] ?? WITNESS_FRAGMENTS[0];
  const currentResponse = responses[fragIdx] ?? null;

  const totalConsensusPts = useMemo(
    () => responses.reduce((sum, r) => sum + (r?.consensusPoints ?? 0), 0),
    [responses],
  );
  const wordsMappedCount = useMemo(
    () => responses.filter((r) => r?.consensusReached).length,
    [responses],
  );

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const cameraRef = useRef<CameraState>({ zoom: 1, panX: 0, panY: 0 });
  const cameraAnimRef = useRef<number | null>(null);
  const activePointersRef = useRef<
    Map<number, { x: number; y: number; startX: number; startY: number; type: string }>
  >(new Map());
  const dragSessionRef = useRef<DragSession | null>(null);
  const revealEnteredMsRef = useRef<number>(0);
  const prevFlightActiveRef = useRef<boolean>(flightActive);
  const prevReplayNonceRef = useRef<number>(replayCueNonce);

  const stateRef = useRef({
    view,
    fragIdx,
    currentFrag,
    phase,
    userBox,
    aiGuessVisible,
    currentResponse,
  });
  stateRef.current = {
    view,
    fragIdx,
    currentFrag,
    phase,
    userBox,
    aiGuessVisible,
    currentResponse,
  };

  useEffect(() => {
    let alive = true;
    WITNESS_FRAGMENTS.forEach((f) => {
      const resolved = assetUrl(f.imageUrl);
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

  useEffect(() => {
    if (prevReplayNonceRef.current === replayCueNonce) return;
    prevReplayNonceRef.current = replayCueNonce;
    if (view === 'play' && phase === 'play') {
      setAiGuessVisible(true);
      setCueBannerVisible(true);
    }
  }, [phase, replayCueNonce, view]);

  useLayoutEffect(() => {
    const wasActive = prevFlightActiveRef.current;
    prevFlightActiveRef.current = flightActive;
    if (wasActive && !flightActive) {
      requestAnimationFrame(() => resizeCanvasRef.current());
    }
  }, [flightActive]);

  useEffect(() => {
    return () => {
      if (cameraAnimRef.current !== null) cancelAnimationFrame(cameraAnimRef.current);
    };
  }, []);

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
    const frag = stateRef.current.currentFrag;
    if (!canvas || !frag) return null;
    const rect = canvas.getBoundingClientRect();
    const stageW = Math.max(1, rect.width);
    const stageH = Math.max(1, rect.height);
    const imgW = Math.max(1, frag.imageWidth);
    const imgH = Math.max(1, frag.imageHeight);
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

    const frag = s.currentFrag;
    c.fillStyle = '#CFC4AE';
    c.fillRect(0, 0, m.stageW, m.stageH);

    c.save();
    c.shadowColor = 'rgba(28, 22, 16, 0.24)';
    c.shadowBlur = 16;
    c.shadowOffsetY = 4;
    c.fillStyle = '#E6DAC2';
    c.fillRect(m.originX, m.originY, m.drawW, m.drawH);
    c.restore();

    const resolvedUrl = assetUrl(frag.imageUrl);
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
      c.fillText('Loading weathered fragment…', m.stageW / 2, m.stageH / 2);
    }

    c.strokeStyle = 'rgba(92, 77, 60, 0.35)';
    c.lineWidth = 1;
    c.strokeRect(m.originX, m.originY, m.drawW, m.drawH);

    // Faint dashed AI uncertainty outline when toggled ON in play phase
    if (s.aiGuessVisible && s.phase === 'play') {
      const ab = frag.aiGuessBox;
      const ax = m.originX + ab.x * m.drawW;
      const ay = m.originY + ab.y * m.drawH;
      const aw = ab.w * m.drawW;
      const ah = ab.h * m.drawH;

      c.save();
      c.strokeStyle = 'rgba(130, 118, 102, 0.85)';
      c.fillStyle = 'rgba(130, 118, 102, 0.1)';
      c.lineWidth = 1.6;
      c.setLineDash([5, 4]);
      drawRoundedRectPath(c, ax, ay, aw, ah, 5);
      c.fill();
      c.stroke();
      c.restore();

      const aiLabel = `AI · ${frag.aiConfidence} unsure`;
      c.save();
      c.font = '600 10.5px system-ui, -apple-system, sans-serif';
      const tw = c.measureText(aiLabel).width;
      const pw = Math.ceil(tw + 14);
      const ph = 18;
      const px = clamp(ax, 8, Math.max(8, m.stageW - pw - 8));
      const py = Math.max(8, ay - ph - 4);
      c.fillStyle = 'rgba(64, 56, 46, 0.84)';
      drawRoundedRectPath(c, px, py, pw, ph, 999);
      c.fill();
      c.fillStyle = '#F7F1E3';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(aiLabel, px + pw / 2, py + ph / 2 + 0.5);
      c.restore();
    }

    // Prior Community Witness Cluster boxes (during reveal)
    if (s.phase === 'reveal' && s.currentResponse?.priorBoxes) {
      s.currentResponse.priorBoxes.slice(0, 6).forEach((pb) => {
        const px = m.originX + pb.x * m.drawW;
        const py = m.originY + pb.y * m.drawH;
        const pw = pb.w * m.drawW;
        const ph = pb.h * m.drawH;
        c.save();
        c.fillStyle = 'rgba(63, 106, 71, 0.14)';
        c.strokeStyle = 'rgba(63, 106, 71, 0.72)';
        c.lineWidth = 1.8;
        drawRoundedRectPath(c, px, py, pw, ph, 4);
        c.fill();
        c.stroke();
        c.restore();
      });
    }

    // User's gold box
    if (s.userBox) {
      const x1 = m.originX + (s.userBox.cx - s.userBox.w / 2) * m.drawW;
      const y1 = m.originY + (s.userBox.cy - s.userBox.h / 2) * m.drawH;
      const w = s.userBox.w * m.drawW;
      const h = s.userBox.h * m.drawH;

      c.save();
      c.fillStyle = 'rgba(182, 134, 44, 0.22)';
      c.strokeStyle = '#B6862C';
      c.lineWidth = 2.6;
      drawRoundedRectPath(c, x1, y1, w, h, 5);
      c.fill();
      c.stroke();
      c.restore();

      if (s.phase === 'play') {
        const grip = getGripRect(x1, y1, w, h);
        c.save();
        c.fillStyle = '#B6862C';
        drawRoundedRectPath(c, grip.x, grip.y, grip.w, grip.h, 6);
        c.fill();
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
  }, [view, currentFrag.itemId, phase, userBox, aiGuessVisible, currentResponse, renderStage]);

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
  }, [view, currentFrag.itemId, resizeCanvas]);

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
        if (t < 1) cameraAnimRef.current = requestAnimationFrame(step);
        else cameraAnimRef.current = null;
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

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (stateRef.current.view !== 'play') return;
      if (cueBannerVisible) setCueBannerVisible(false);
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
    [cancelCameraAnim, cueBannerVisible, getStageMetrics],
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

      if (session.mode === 'pan-or-tap' && moveDist >= 6) session.mode = 'pan';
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
            const w = s.currentFrag.targetBoxSize.w;
            const h = s.currentFrag.targetBoxSize.h;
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
      if (activePointersRef.current.size === 0) dragSessionRef.current = null;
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

  const handleSubmitWitness = useCallback(
    async (status: 'placed' | 'illegible') => {
      if (phase !== 'play') return;
      if (status === 'placed' && !userBox) return;
      void hapticMedium();
      setPhase('submitting');
      setCueBannerVisible(false);

      const box: NormalizedBox | null =
        status === 'placed' && userBox
          ? {
              x: clamp(userBox.cx - userBox.w / 2, 0, 1),
              y: clamp(userBox.cy - userBox.h / 2, 0, 1),
              w: userBox.w,
              h: userBox.h,
            }
          : null;

      const res = await submitWitnessConsensus({
        itemId: currentFrag.itemId,
        status,
        box,
        truthBox: currentFrag.truthBox,
      });

      revealEnteredMsRef.current = performance.now();
      setResponses((prev) => {
        const next = [...prev];
        next[fragIdx] = res;
        return next;
      });
      setPhase('reveal');
    },
    [currentFrag, fragIdx, phase, userBox],
  );

  const handleNextFragment = useCallback(() => {
    if (flightActive || phase !== 'reveal') return;
    if (performance.now() - revealEnteredMsRef.current < 350) return;
    void hapticLight();

    if (fragIdx < WITNESS_FRAGMENTS.length - 1) {
      const fromFrag = WITNESS_FRAGMENTS[fragIdx];
      const nextIdx = fragIdx + 1;
      const toFrag = WITNESS_FRAGMENTS[nextIdx];
      cancelCameraAnim();
      cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
      updateZoomButtons();
      setFragIdx(nextIdx);
      setPhase('play');
      setUserBox(null);
      setCueBannerVisible(nextIdx === 0);

      onStartFlight({
        flightKey: `cwv-${fromFrag.itemId}-${toFrag.itemId}-${Date.now()}`,
        fromBookId: fromFrag.bookId,
        toBookId: toFrag.bookId,
        actBadge: `Witness ${nextIdx + 1} of ${WITNESS_FRAGMENTS.length}`,
        fromTitle: fromFrag.chapterRef,
        fromSubtitle: `${fromFrag.manuscriptShort} (${fromFrag.dateLabel})`,
        toTitle: toFrag.chapterRef,
        toSubtitle: `${toFrag.manuscriptShort} (${toFrag.dateLabel})`,
        targetGloss: toFrag.gloss,
      });
      return;
    }

    onCompleteMode({
      consensusPoints: totalConsensusPts,
      wordsMapped: wordsMappedCount,
    });
    setView('summary');
  }, [
    cancelCameraAnim,
    flightActive,
    fragIdx,
    onCompleteMode,
    onStartFlight,
    phase,
    totalConsensusPts,
    updateZoomButtons,
    wordsMappedCount,
  ]);

  // =========================================================================
  // LANDING SCREEN (Simple Framing — ONE Action Per Page)
  // =========================================================================
  if (view === 'landing') {
    return (
      <div className="pt-mode-body cwv-landing" data-testid="cwv-landing">
        <div className="cwv-landing-card">
          <div className="cwv-vitrine-frame">
            <img
              src={assetUrl('/data/daily-puzzles/assets/scroll-seek/bonus_4q7_gen1_raqia.webp')}
              width={600}
              height={475}
              alt="Qumran Cave 4 Genesis Fragment (4Q7)"
              className="cwv-vitrine-img"
            />
            <span className="cwv-vitrine-badge">4Q7 DSS · Unverified Crease</span>
          </div>

          <h2 className="cwv-landing-title">Help map what AI couldn&apos;t read.</h2>
          <p className="cwv-landing-copy">
            Faint ink and 2,000-year-old creases still stump AI. Box where you see the word—earn
            consensus points when <strong>two or three witnesses</strong> agree.
          </p>
          <div className="cwv-scripture-caption">Deut 19:15 · Matt 18:16</div>

          <button
            type="button"
            className="pt-primary-btn is-green"
            onClick={() => {
              void hapticSelection();
              setView('play');
            }}
            data-testid="cwv-start-btn"
          >
            Start Mapping →
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SUMMARY RECEIPT (Colophon Card + Vote CTA)
  // =========================================================================
  if (view === 'summary') {
    return (
      <div className="pt-mode-body cwv-summary-scroll" data-testid="cwv-summary-view">
        <div className="cwv-summary-inner">
          <section className="cwv-receipt-card">
            <div className="cwv-receipt-seal" aria-hidden="true">
              ✓
            </div>
            <div className="cwv-receipt-eyebrow">Community Contribution Receipt</div>
            <h2 className="cwv-receipt-title">
              {wordsMappedCount} of {WITNESS_FRAGMENTS.length} Words Mapped
            </h2>
            <div className="cwv-receipt-pts" data-testid="cwv-total-points">
              +{totalConsensusPts} Consensus Points
            </div>
            <div className="cwv-colophon-chip">Colophon Credit: &ldquo;Verified with the community&rdquo;</div>
          </section>

          <section className="cwv-receipt-list">
            {WITNESS_FRAGMENTS.map((frag, idx) => {
              const r = responses[idx];
              const label = !r
                ? 'Pending'
                : r.status === 'illegible'
                  ? 'Flagged Illegible (+25)'
                  : r.consensusReached
                    ? `✓ ${r.agreedCount} of ${r.totalWitnesses} Agreed (+100)`
                    : 'Sent for Tie-Breaker (0 pts)';
              return (
                <div key={frag.itemId} className="cwv-receipt-row">
                  <div>
                    <div className="cwv-receipt-row-title">
                      {frag.reference} · {frag.targetDisplay}
                    </div>
                    <div className="cwv-receipt-row-sub">
                      {frag.manuscriptShort} · {label}
                    </div>
                  </div>
                  <span
                    className={`cwv-receipt-badge${
                      r?.consensusReached ? ' is-agreed' : r?.status === 'illegible' ? ' is-flagged' : ''
                    }`}
                  >
                    +{r?.consensusPoints ?? 0}
                  </span>
                </div>
              );
            })}
          </section>

          <button
            type="button"
            className="pt-primary-btn is-gold"
            onClick={() => {
              void hapticLight();
              onGoToVote();
            }}
            data-testid="cwv-vote-btn"
          >
            Vote for Your Favorite →
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PLAY / REVEAL WORKSPACE (ZERO Timer, ZERO Speed Pressure)
  // =========================================================================
  const isRtl = currentFrag.language === 'Hebrew';

  return (
    <div className="pt-mode-body cwv-play-layout" data-testid="community-witness-variation">
      {/* Calm Untimed Sub-bar */}
      <div className="pt-subbar is-calm">
        <span className="pt-subbar-step" data-testid="cwv-step-label">
          Fragment {fragIdx + 1} / {WITNESS_FRAGMENTS.length} · Untimed
        </span>
        <button
          type="button"
          className={`cwv-ai-toggle-btn${aiGuessVisible ? ' is-on' : ''}`}
          aria-pressed={aiGuessVisible}
          onClick={() => {
            void hapticSelection();
            setAiGuessVisible((v) => !v);
          }}
          data-testid="cwv-ai-toggle"
        >
          AI Guess: {aiGuessVisible ? 'On' : 'Off'}
        </button>
        <span className="pt-subbar-score" data-testid="cwv-points">
          +{totalConsensusPts} pts
        </span>
      </div>

      {/* Prompt Strip */}
      <div className="ss-prompt-strip cwv-prompt-strip">
        <div className="ss-prompt-meta-row">
          <span className="ss-prompt-ref">
            {currentFrag.reference} · {currentFrag.manuscriptShort} ({currentFrag.dateLabel})
          </span>
          <span className="cwv-damage-pill">{currentFrag.damageNote}</span>
        </div>
        <p className="ss-verse-en">
          {renderHighlightedVerse(currentFrag.fullVerseEn, currentFrag.highlightTargetEn)}
        </p>
        <div className="ss-target-word-row">
          <span
            className={`ss-target-display ${isRtl ? 'is-hebrew' : 'is-greek'}`}
            dir={isRtl ? 'rtl' : 'ltr'}
          >
            {currentFrag.targetDisplay}
          </span>
          <span className="ss-target-phonetic-group">
            <span className="ss-target-translit">{currentFrag.transliteration}</span>
            <span aria-hidden="true">·</span>
            <span>&ldquo;{currentFrag.gloss}&rdquo;</span>
          </span>
        </div>
      </div>

      {/* Weathered Fragment Canvas */}
      <div ref={stageContainerRef} className="ss-stage-container cwv-stage-container">
        <canvas
          ref={stageCanvasRef}
          className="ss-stage-canvas"
          data-testid="cwv-stage-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishPointer(e, false)}
          onPointerCancel={(e) => finishPointer(e, true)}
          onWheel={handleWheel}
        />

        <div className="ss-stage-top-right">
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

        {/* In-Product Visual Cue on Fragment 1 (or replayed via ?) */}
        {phase === 'play' && cueBannerVisible && !userBox && (
          <div className="cwv-cue-banner" data-testid="cwv-cue-banner">
            <span className="cwv-cue-bracket" aria-hidden="true" />
            <span>AI missed this crease — place your box on the real ink</span>
          </div>
        )}
      </div>

      {/* Community Consensus Reveal Banner */}
      {phase === 'reveal' && currentResponse && (
        <div
          className={`cwv-consensus-banner${
            currentResponse.status === 'illegible'
              ? ' is-flagged'
              : currentResponse.consensusReached
                ? ' is-agreed'
                : ' is-divergent'
          }`}
          data-testid="cwv-consensus-reveal"
          aria-live="polite"
        >
          <div className="cwv-consensus-main">
            {currentResponse.status === 'illegible'
              ? 'Flagged Illegible · Archive Protected'
              : currentResponse.consensusReached
                ? `✓ ${currentResponse.agreedCount} of ${currentResponse.totalWitnesses} Witnesses Agreed — Word Mapped!`
                : 'Witness Logged (Sent for Tie-Breaker)'}
          </div>
          <div className="cwv-consensus-sub">
            {currentResponse.status === 'illegible'
              ? '+25 Caretaker Credit'
              : currentResponse.consensusReached
                ? `+${currentResponse.consensusPoints} Consensus Points · Community cluster shown above`
                : '0 pts now · +100 if the next witness agrees with you'}
          </div>
        </div>
      )}

      {/* Action Bar with Honest Escape Hatch */}
      <footer className="ss-action-bar">
        <div className="ss-action-left-slot">
          {phase !== 'reveal' ? (
            <button
              type="button"
              className="ss-btn-escape"
              disabled={phase === 'submitting'}
              onClick={() => void handleSubmitWitness('illegible')}
              data-testid="cwv-faint-btn"
            >
              Too faint to read
            </button>
          ) : (
            <div
              className={`ss-reveal-readout ${
                currentResponse?.consensusReached ? 'tier-exact' : 'tier-close'
              }`}
            >
              <span className="ss-reveal-main">
                {currentResponse?.status === 'illegible'
                  ? 'Archive Protected'
                  : currentResponse?.consensusReached
                    ? `✓ ${currentResponse.agreedCount}/${currentResponse.totalWitnesses} Consensus`
                    : 'Tie-Breaker Queued'}
              </span>
              <span className="ss-reveal-sub">
                +{currentResponse?.consensusPoints ?? 0} pts ·{' '}
                {currentResponse?.persisted === 'd1' ? 'Saved to Archive' : 'Saved Locally'}
              </span>
            </div>
          )}
        </div>

        <div className="ss-action-right-slot">
          <button
            type="button"
            className="ss-btn-primary"
            disabled={(phase === 'play' && !userBox) || phase === 'submitting'}
            onClick={() => {
              if (phase === 'play') void handleSubmitWitness('placed');
              else if (phase === 'reveal') handleNextFragment();
            }}
            data-testid="cwv-primary-cta"
          >
            {phase === 'submitting'
              ? 'Logging…'
              : phase === 'play'
                ? 'Submit Witness'
                : fragIdx < WITNESS_FRAGMENTS.length - 1
                  ? 'Next Fragment →'
                  : 'See Contribution →'}
          </button>
        </div>
      </footer>
    </div>
  );
};
