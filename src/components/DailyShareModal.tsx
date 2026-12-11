import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import type { RootBranchPuzzle, ScrollSeekItem } from '../types/dailyGames';
import { hapticLight, hapticSelection } from '../utils/haptics';

export interface ScrollSeekShareResultRow {
  itemId: string;
  status: 'scored' | 'miss' | 'flagged';
  tier: string;
  accuracyPts: number;
  speedPts: number;
  totalPts: number;
}

export interface ScrollSeekSharePayload {
  game: 'scroll-seek';
  day: string;
  dailyScore: number;
  dailyAccuracy: number;
  dailySpeed: number;
  rankTitle: string;
  witnessStatus: string;
  bonusRef?: string;
  items: ScrollSeekItem[];
  results: Array<ScrollSeekShareResultRow | null>;
}

export interface RootBranchSharePayload {
  game: 'root-and-branch';
  day: string;
  streakCount: number;
  accurateSteps: number;
  maxSteps: number;
  puzzles: RootBranchPuzzle[];
  puzzleStates: Array<{
    solved: boolean;
    step1Correct: boolean;
    step2Correct: boolean;
  }>;
}

export interface UnifiedDailyRunSharePayload {
  game: 'daily-run';
  day: string;
  runNumber: number;
  title: string;
  word: string;
  phonetic: string;
  language: string;
  strongs: string;
  rootSkeleton: string;
  act2Mode: 'modeC' | 'modeB';
  rootLabel: string;
  totalScore: number;
  rankTitle: string;
  streakCount: number;
  act1Score: number;
  act2Score: number;
  act3Score: number;
  act4aScore: number;
  act4bScore: number;
  anchorRef: string;
  anchorManuscript: string;
  varARef: string;
  varAManuscript: string;
  varBRef: string;
  varBManuscript: string;
}

export type DailySharePayload =
  | ScrollSeekSharePayload
  | RootBranchSharePayload
  | UnifiedDailyRunSharePayload;

export interface DailyShareModalProps {
  isOpen: boolean;
  payload: DailySharePayload | null;
  challengeUrl: string;
  onClose: () => void;
  onResetProgress?: () => void;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function fitCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 4 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

function shortCorpusTag(title: string): string {
  if (title.includes('Isaiah')) return '1QIsaᵃ';
  if (title.includes('Habakkuk') || title.includes('1QpHab')) return '1QpHab';
  if (title.includes('Psalms Scroll') || title.includes('11Q5')) return '11Q5';
  if (title.includes('Vaticanus')) return 'Vaticanus';
  if (title.includes('Sinaiticus')) return 'Sinaiticus';
  if (title.includes('Alexandrinus')) return 'Alexandrinus';
  if (title.includes('Bezae')) return 'Codex Bezae';
  if (title.includes('Leningrad')) return 'Leningrad';
  if (title.includes('Papyrus 46') || title.includes('P46')) return 'P46';
  if (title.includes('Papyrus 45') || title.includes('P45')) return 'P45';
  if (title.includes('4Q7')) return '4Q7';
  if (title.includes('Aleppo')) return 'Aleppo';
  return title.length > 18 ? `${title.slice(0, 17)}…` : title;
}

function getScrollSeekEmoji(res: ScrollSeekShareResultRow | null): string {
  if (!res) return '⬜';
  if (res.status === 'flagged') return '🚩';
  if (res.tier === 'Exact Hit') return '🟩';
  if (res.tier === 'Close') return '🟨';
  if (res.accuracyPts > 0) return '🟧';
  return '⬜';
}

function execCommandCopyFallback(text: string): void {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  if (!ok) {
    throw new Error('execCommand copy returned false');
  }
}

function renderScrollSeekShareCard(
  canvas: HTMLCanvasElement,
  payload: ScrollSeekSharePayload,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 600;
  const H = 740;
  canvas.width = W;
  canvas.height = H;

  // Strictly opaque archival parchment background
  ctx.fillStyle = '#F7F1E3';
  ctx.fillRect(0, 0, W, H);

  // Double museum framing borders
  ctx.strokeStyle = '#CBB994';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  ctx.strokeStyle = '#B6862C';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Header
  ctx.fillStyle = '#8A7966';
  ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`REAL ANCIENT MANUSCRIPT CHALLENGE · ${payload.day}`, W / 2, 46);

  ctx.fillStyle = '#1E1710';
  ctx.font = '700 33px Palatino, Georgia, serif';
  ctx.fillText('Scroll Seek', W / 2, 68);

  ctx.strokeStyle = '#D9C9AA';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, 114);
  ctx.lineTo(W - 64, 114);
  ctx.stroke();

  // Hero score card
  ctx.fillStyle = '#FAF6EC';
  drawRoundedRectPath(ctx, 52, 130, W - 104, 134, 12);
  ctx.fill();
  ctx.strokeStyle = '#D9C9AA';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#1E1710';
  ctx.font = '700 50px Palatino, Georgia, serif';
  ctx.fillText(`${payload.dailyScore.toLocaleString()} / 1,000`, W / 2, 146);

  ctx.fillStyle = '#B85232';
  ctx.font = 'italic 600 18px Palatino, Georgia, serif';
  ctx.fillText(payload.rankTitle, W / 2, 208);

  ctx.fillStyle = '#5C4D3C';
  ctx.font = '600 13.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Accuracy ${payload.dailyAccuracy} / 900   ·   Speed ${payload.dailySpeed} / 100`,
    W / 2,
    236,
  );

  // 5 daily rows
  let rowY = 282;
  const rowH = 56;
  const rowGap = 10;
  payload.items.slice(0, 5).forEach((item, i) => {
    const res = payload.results[i] ?? null;
    ctx.fillStyle = '#FAF6EC';
    drawRoundedRectPath(ctx, 52, rowY, W - 104, rowH, 10);
    ctx.fill();
    ctx.strokeStyle = '#D9C9AA';
    ctx.lineWidth = 1;
    ctx.stroke();

    const statusColor = !res
      ? '#8A7966'
      : res.status === 'flagged'
        ? '#B85232'
        : res.tier === 'Exact Hit'
          ? '#2A5C43'
          : res.tier === 'Close'
            ? '#A87C38'
            : res.accuracyPts > 0
              ? '#C97A3E'
              : '#B85232';

    ctx.fillStyle = statusColor;
    drawRoundedRectPath(ctx, 66, rowY + 14, 28, 28, 6);
    ctx.fill();

    ctx.fillStyle = '#FAF6EC';
    ctx.font = '700 14px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), 80, rowY + 28);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1E1710';
    ctx.font = '700 14.5px system-ui, -apple-system, sans-serif';
    const titleLine = fitCanvasText(
      ctx,
      `${item.reference} · ${shortCorpusTag(item.manuscriptTitle)}`,
      340,
    );
    ctx.fillText(titleLine, 106, rowY + 10);

    ctx.fillStyle = '#5C4D3C';
    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    const subLine = fitCanvasText(ctx, `${item.transliteration} — "${item.gloss}"`, 340);
    ctx.fillText(subLine, 106, rowY + 31);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1E1710';
    ctx.font = '700 15px ui-monospace, Menlo, monospace';
    ctx.fillText(`${res ? res.totalPts : 0} pts`, W - 68, rowY + 28);

    rowY += rowH + rowGap;
  });

  // Witness Bonus strip
  ctx.fillStyle = '#EFE4CE';
  drawRoundedRectPath(ctx, 52, 616, W - 104, 44, 10);
  ctx.fill();
  ctx.strokeStyle = '#CBB994';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillStyle = payload.witnessStatus === 'Verified' ? '#2A5C43' : '#5C4D3C';
  ctx.font = '700 13.5px system-ui, -apple-system, sans-serif';
  const statusW = ctx.measureText(payload.witnessStatus).width;
  ctx.fillText(payload.witnessStatus, W - 68, 638);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1E1710';
  ctx.font = '600 13.5px system-ui, -apple-system, sans-serif';
  const maxBonusW = Math.max(140, W - 136 - statusW - 14);
  const bonusLabel = fitCanvasText(
    ctx,
    `Daily Witness Bonus (${payload.bonusRef || '4Q7 Gen 1:6'})`,
    maxBonusW,
  );
  ctx.fillText(bonusLabel, 68, 638);

  // Footer Challenge Invite
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#8A7966';
  ctx.font = '600 12.5px Palatino, Georgia, serif';
  ctx.fillText(
    '1QIsaᵃ · Codex Vaticanus · Leningrad Codex · Can you beat my score?',
    W / 2,
    688,
  );
}

function renderRootBranchShareCard(
  canvas: HTMLCanvasElement,
  payload: RootBranchSharePayload,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 600;
  const H = 740;
  canvas.width = W;
  canvas.height = H;

  // Strictly opaque archival parchment background
  ctx.fillStyle = '#F7F1E3';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#CBB994';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  ctx.strokeStyle = '#3F6A47';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Header
  ctx.fillStyle = '#746858';
  ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`ANCIENT SCROLL WORD DISCOVERY · ${payload.day}`, W / 2, 46);

  ctx.fillStyle = '#231F1A';
  ctx.font = '700 33px Palatino, Georgia, serif';
  ctx.fillText('Root & Branch', W / 2, 68);

  ctx.strokeStyle = '#DDD2BC';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, 114);
  ctx.lineTo(W - 64, 114);
  ctx.stroke();

  // Hero Streak Block (Zero points mentioned!)
  ctx.fillStyle = '#FBF2E1';
  drawRoundedRectPath(ctx, 52, 130, W - 104, 132, 12);
  ctx.fill();
  ctx.strokeStyle = '#A87C38';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#6B3D12';
  ctx.font = '700 34px Palatino, Georgia, serif';
  ctx.fillText(`🔥 ${payload.streakCount}-Day Streak`, W / 2, 152);

  ctx.fillStyle = '#3F6A47';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${payload.streakCount} / ${payload.puzzles.length} Scrolls Explored   ·   ${payload.accurateSteps} / ${payload.maxSteps} Accurate`,
    W / 2,
    208,
  );

  ctx.fillStyle = '#5E5448';
  ctx.font = '500 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('Ancient Hebrew & Koine Greek Manuscript Roots', W / 2, 236);

  // 5 Puzzle rows
  let rowY = 282;
  const rowH = 62;
  const rowGap = 10;
  payload.puzzles.slice(0, 5).forEach((p, idx) => {
    const ps = payload.puzzleStates[idx];
    const solved = Boolean(ps?.solved);

    ctx.fillStyle = solved ? '#FCF9F2' : '#EFE7D6';
    drawRoundedRectPath(ctx, 52, rowY, W - 104, rowH, 10);
    ctx.fill();
    ctx.strokeStyle = solved ? '#3F6A47' : '#DDD2BC';
    ctx.lineWidth = solved ? 1.5 : 1;
    ctx.stroke();

    // Day Badge
    ctx.fillStyle = solved ? '#3F6A47' : '#A89B87';
    drawRoundedRectPath(ctx, 66, rowY + 15, 36, 32, 7);
    ctx.fill();

    ctx.fillStyle = '#FCF9F2';
    ctx.font = '700 13px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`D${p.id}`, 84, rowY + 31);

    // Word + anchor ref
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#231F1A';
    ctx.font = '700 15.5px Palatino, Georgia, serif';
    const wordTitle = fitCanvasText(ctx, `${p.word}  (${p.phonetic})`, 300);
    ctx.fillText(wordTitle, 114, rowY + 11);

    ctx.fillStyle = '#5E5448';
    ctx.font = '500 12.5px system-ui, -apple-system, sans-serif';
    const subTitle = fitCanvasText(
      ctx,
      `${p.language} · ${p.anchor.ref} (${p.anchor.targetWord})`,
      300,
    );
    ctx.fillText(subTitle, 114, rowY + 34);

    // 2-step accuracy tiles (zero points!)
    if (solved) {
      const tileColors = [
        ps.step1Correct ? '#3F6A47' : '#C99A3B',
        ps.step2Correct ? '#3F6A47' : '#C99A3B',
      ];
      tileColors.forEach((color, tIdx) => {
        ctx.fillStyle = color;
        drawRoundedRectPath(ctx, W - 122 + tIdx * 28, rowY + 19, 22, 22, 5);
        ctx.fill();
      });
    } else {
      ctx.fillStyle = '#D9C9AA';
      drawRoundedRectPath(ctx, W - 122, rowY + 19, 22, 22, 5);
      ctx.fill();
      drawRoundedRectPath(ctx, W - 94, rowY + 19, 22, 22, 5);
      ctx.fill();
    }

    rowY += rowH + rowGap;
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#6B4D1E';
  ctx.font = '600 13px Palatino, Georgia, serif';
  ctx.fillText(
    '1QIsaᵃ · Leningrad Codex · P46 · P45 · Sinaiticus · Codex Bezae',
    W / 2,
    654,
  );

  ctx.fillStyle = '#3F6A47';
  ctx.font = '700 13.5px system-ui, -apple-system, sans-serif';
  ctx.fillText('Can you spot the manuscript outlier? · SOURCES Bible', W / 2, 686);
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = String(text || '').split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.length > 0) {
    lines[maxLines - 1] = fitCanvasText(ctx, lines[maxLines - 1], maxWidth);
  }
  return lines;
}

function renderUnifiedDailyRunShareCard(
  canvas: HTMLCanvasElement,
  payload: UnifiedDailyRunSharePayload,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 600;
  const H = 740;
  canvas.width = W;
  canvas.height = H;

  // Strictly opaque #F7F3EA archival parchment background (zero transparency bleed)
  ctx.fillStyle = '#F7F3EA';
  ctx.fillRect(0, 0, W, H);

  // Double archival museum framing borders
  ctx.strokeStyle = '#C4B08A';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  ctx.strokeStyle = '#B6862C';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Header
  ctx.fillStyle = '#7B6B58';
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `DAILY SCROLL RUN · RUN ${payload.runNumber} (${payload.strongs}) · ${payload.day}`,
    W / 2,
    46,
  );

  ctx.fillStyle = '#231B14';
  ctx.font = '700 31px Palatino, Georgia, serif';
  ctx.fillText(fitCanvasText(ctx, `${payload.word} · ${payload.phonetic}`, W - 100), W / 2, 68);

  ctx.strokeStyle = '#D9C9AA';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(60, 116);
  ctx.lineTo(W - 60, 116);
  ctx.stroke();

  // Hero score card
  ctx.fillStyle = '#FCF9F2';
  drawRoundedRectPath(ctx, 50, 132, W - 100, 132, 12);
  ctx.fill();
  ctx.strokeStyle = '#D9C9AA';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#231B14';
  ctx.font = '700 48px Palatino, Georgia, serif';
  ctx.fillText(`${payload.totalScore.toLocaleString()} / 1,000`, W / 2, 148);

  ctx.fillStyle = '#B85232';
  ctx.font = 'italic 600 17.5px Palatino, Georgia, serif';
  ctx.fillText(payload.rankTitle, W / 2, 208);

  ctx.fillStyle = '#7A5614';
  ctx.font = '700 13.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(`🔥 ${payload.streakCount} Streak   ·   ${payload.language}`, W / 2, 236);

  // 5 Act rows (1, 2, 3, 4A, 4B)
  const rows = [
    {
      pip: '1',
      label: 'Act 1 · Anchor Hunt',
      detail: `${payload.anchorRef} · ${shortCorpusTag(payload.anchorManuscript)}`,
      pts: payload.act1Score,
      max: 250,
    },
    {
      pip: '2',
      label: payload.act2Mode === 'modeC' ? 'Act 2 · Root Family Tree' : 'Act 2 · Context Match',
      detail: payload.act2Mode === 'modeC' ? `Root ${payload.rootSkeleton}` : '3 fresh contexts matched',
      pts: payload.act2Score,
      max: 200,
    },
    {
      pip: '3',
      label: 'Act 3 · Common Imagery',
      detail: payload.rootLabel || 'Physical root image',
      pts: payload.act3Score,
      max: 150,
    },
    {
      pip: '4A',
      label: 'Act 4A · Variation Hunt 1',
      detail: `${payload.varARef} · ${shortCorpusTag(payload.varAManuscript)}`,
      pts: payload.act4aScore,
      max: 200,
    },
    {
      pip: '4B',
      label: 'Act 4B · Variation Hunt 2',
      detail: `${payload.varBRef} · ${shortCorpusTag(payload.varBManuscript)}`,
      pts: payload.act4bScore,
      max: 200,
    },
  ];

  let rowY = 282;
  const rowH = 58;
  const rowGap = 10;
  rows.forEach((r) => {
    ctx.fillStyle = '#FCF9F2';
    drawRoundedRectPath(ctx, 50, rowY, W - 100, rowH, 10);
    ctx.fill();
    ctx.strokeStyle = '#D9C9AA';
    ctx.lineWidth = 1;
    ctx.stroke();

    const pct = r.max > 0 ? r.pts / r.max : 0;
    ctx.fillStyle = pct >= 0.8 ? '#3F6A47' : pct > 0 ? '#B6862C' : '#B85232';
    drawRoundedRectPath(ctx, 64, rowY + 14, 32, 30, 7);
    ctx.fill();

    ctx.fillStyle = '#FCF9F2';
    ctx.font = '700 13px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.pip, 80, rowY + 29);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#231B14';
    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(fitCanvasText(ctx, r.label, 315), 108, rowY + 11);

    ctx.fillStyle = '#5C4D3C';
    ctx.font = '500 12.5px system-ui, -apple-system, sans-serif';
    ctx.fillText(fitCanvasText(ctx, r.detail, 315), 108, rowY + 32);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#231B14';
    ctx.font = '700 14px ui-monospace, Menlo, monospace';
    ctx.fillText(`${r.pts}/${r.max}`, W - 64, rowY + 29);

    rowY += rowH + rowGap;
  });

  // Footer references & branding
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#5C4D3C';
  ctx.font = '500 12.5px Palatino, Georgia, serif';
  const provText = `${payload.anchorRef} · ${payload.varARef} · ${payload.varBRef}`;
  const lines = wrapCanvasLines(ctx, provText, W - 100, 2);
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, W / 2, 640 + idx * 17);
  });

  ctx.fillStyle = '#3F6A47';
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Can you beat my Daily Scroll Run? · SOURCES Bible', W / 2, 684);
}

export const DailyShareModal: React.FC<DailyShareModalProps> = ({
  isOpen,
  payload,
  challengeUrl,
  onClose,
  onResetProgress,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [linkCopyStatus, setLinkCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [nativeShareBusy, setNativeShareBusy] = useState(false);

  const canNativeShare = useMemo(
    () => typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    [],
  );

  const shareText = useMemo(() => {
    if (!payload) return '';
    if (payload.game === 'daily-run') {
      return [
        `Daily Scroll Run (${payload.day}) · Run ${payload.runNumber}: ${payload.word} (${payload.phonetic})`,
        `Score: ${payload.totalScore.toLocaleString()} / 1,000 (${payload.rankTitle}) · 🔥 ${payload.streakCount} Streak`,
        `Act 1: ${payload.act1Score}/250 · Act 2: ${payload.act2Score}/200 · Act 3: ${payload.act3Score}/150 · Act 4: ${payload.act4aScore + payload.act4bScore}/400`,
        `${payload.anchorRef} → ${payload.varARef} → ${payload.varBRef}`,
        `Challenge link: ${challengeUrl}`,
      ].join('\n');
    }

    if (payload.game === 'scroll-seek') {
      const glyphs = payload.items
        .slice(0, 5)
        .map((_, idx) => getScrollSeekEmoji(payload.results[idx] ?? null))
        .join(' ');
      return [
        `Scroll Seek (${payload.day}) — ${payload.dailyScore} / 1,000 (${payload.rankTitle})`,
        `${glyphs} · Acc ${payload.dailyAccuracy}/900 · Speed ${payload.dailySpeed}/100`,
        `Witness Bonus (${payload.bonusRef || '4Q7 Gen 1:6'}): ${payload.witnessStatus}`,
        `Challenge link: ${challengeUrl}`,
      ].join('\n');
    }

    const rows = payload.puzzles
      .slice(0, 5)
      .map((p, idx) => {
        const ps = payload.puzzleStates[idx];
        const label = p.word.length > 10 ? p.word : `${p.word} (${p.phonetic})`;
        if (!ps?.solved) return `D${p.id} ${label} · ▫️`;
        return `D${p.id} ${label} · 🌿 ${ps.step1Correct ? '🟩' : '🟨'}${ps.step2Correct ? '🟩' : '🟨'}`;
      })
      .join('\n');

    return [
      `Root & Branch (${payload.day}) · 🔥 ${payload.streakCount}-Day Streak`,
      `${payload.streakCount} / ${payload.puzzles.length} Scrolls Explored · ${payload.accurateSteps} / ${payload.maxSteps} Accurate`,
      '',
      rows,
      '',
      `Try today's puzzle: ${challengeUrl}`,
    ].join('\n');
  }, [payload, challengeUrl]);

  // Save & restore focus + Escape key handling
  useEffect(() => {
    if (!isOpen) return;
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    setCopyStatus('idle');
    setLinkCopyStatus('idle');

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        void hapticLight();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      if (
        lastFocusedRef.current &&
        typeof lastFocusedRef.current.focus === 'function' &&
        document.contains(lastFocusedRef.current)
      ) {
        lastFocusedRef.current.focus();
      }
    };
  }, [isOpen, onClose]);

  // Draw crisp opaque 600x740 canvas whenever open/payload updates
  useEffect(() => {
    if (!isOpen || !payload || !canvasRef.current) return;
    if (payload.game === 'daily-run') {
      renderUnifiedDailyRunShareCard(canvasRef.current, payload);
    } else if (payload.game === 'scroll-seek') {
      renderScrollSeekShareCard(canvasRef.current, payload);
    } else {
      renderRootBranchShareCard(canvasRef.current, payload);
    }
  }, [isOpen, payload]);

  const copyToClipboard = useCallback(async (text: string): Promise<boolean> => {
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      execCommandCopyFallback(text);
      copied = true;
    }
    return copied;
  }, []);

  const handleCopyChallenge = useCallback(async () => {
    if (!shareText) return;
    void hapticSelection();
    try {
      await copyToClipboard(shareText);
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 1800);
    } catch {
      setCopyStatus('error');
      window.setTimeout(() => setCopyStatus('idle'), 2000);
    }
  }, [copyToClipboard, shareText]);

  const handleCopyLinkOnly = useCallback(async () => {
    if (!challengeUrl) return;
    void hapticSelection();
    try {
      await copyToClipboard(challengeUrl);
      setLinkCopyStatus('copied');
      window.setTimeout(() => setLinkCopyStatus('idle'), 1800);
    } catch {
      setLinkCopyStatus('error');
      window.setTimeout(() => setLinkCopyStatus('idle'), 2000);
    }
  }, [challengeUrl, copyToClipboard]);

  const handleDownloadPng = useCallback(() => {
    if (!payload || !canvasRef.current) return;
    void hapticSelection();
    if (payload.game === 'daily-run') {
      renderUnifiedDailyRunShareCard(canvasRef.current, payload);
    } else if (payload.game === 'scroll-seek') {
      renderScrollSeekShareCard(canvasRef.current, payload);
    } else {
      renderRootBranchShareCard(canvasRef.current, payload);
    }
    const a = document.createElement('a');
    a.download =
      payload.game === 'daily-run'
        ? `daily-scroll-run-${payload.day}-run${payload.runNumber}-${payload.totalScore}.png`
        : payload.game === 'scroll-seek'
          ? `scroll-seek-${payload.day}-${payload.dailyScore}.png`
          : `root-and-branch-${payload.day}-streak-${payload.streakCount}.png`;
    a.href = canvasRef.current.toDataURL('image/png');
    a.click();
  }, [payload]);

  const handleNativeShare = useCallback(async () => {
    if (!payload || !canNativeShare || nativeShareBusy) return;
    void hapticSelection();
    setNativeShareBusy(true);
    try {
      await navigator.share({
        title:
          payload.game === 'daily-run'
            ? `Daily Scroll Run · ${payload.totalScore} / 1,000`
            : payload.game === 'scroll-seek'
              ? `Scroll Seek · ${payload.dailyScore} / 1,000`
              : `Root & Branch · 🔥 ${payload.streakCount}-Day Streak`,
        text: shareText,
        url: challengeUrl,
      });
    } catch {
      // User dismissed or native share unavailable; silent no-op
    } finally {
      setNativeShareBusy(false);
    }
  }, [canNativeShare, challengeUrl, nativeShareBusy, payload, shareText]);

  if (!isOpen || !payload || typeof document === 'undefined') return null;

  const isGreenTheme = payload.game === 'root-and-branch' || payload.game === 'daily-run';
  const modalTitle =
    payload.game === 'daily-run'
      ? 'Share Daily Scroll Run'
      : payload.game === 'scroll-seek'
        ? 'Share & Challenge a Friend'
        : 'Root & Branch Streak';

  return createPortal(
    <div
      className="dg-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dg-share-modal-title"
      data-testid="daily-share-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          void hapticLight();
          onClose();
        }
      }}
    >
      <div className="dg-modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="dg-modal-header">
          <h2 className="dg-modal-title" id="dg-share-modal-title">
            {modalTitle}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="dg-modal-close"
            onClick={() => {
              void hapticLight();
              onClose();
            }}
            aria-label="Close share modal"
            data-testid="daily-share-close"
          >
            <X size={17} />
          </button>
        </div>

        <div className="dg-share-canvas-frame">
          <canvas
            ref={canvasRef}
            className="dg-share-canvas"
            width={600}
            height={740}
            data-testid="daily-share-canvas"
          />
        </div>

        <div className="dg-share-link-row">
          <div className="dg-share-link-box" data-testid="daily-share-url">
            {challengeUrl}
          </div>
          <button
            type="button"
            className="dg-share-copy-link-btn"
            onClick={() => void handleCopyLinkOnly()}
            data-testid="daily-copy-link-btn"
            aria-label="Copy challenge link"
          >
            {linkCopyStatus === 'copied' ? <Check size={13} /> : <Copy size={13} />}
            <span>
              {linkCopyStatus === 'copied'
                ? 'Copied'
                : linkCopyStatus === 'error'
                  ? 'Failed'
                  : 'Copy Link'}
            </span>
          </button>
        </div>

        <div className="dg-modal-actions-stack">
          {canNativeShare && (
            <button
              type="button"
              className={`dg-modal-btn-primary${isGreenTheme ? ' is-green' : ''}`}
              onClick={() => void handleNativeShare()}
              disabled={nativeShareBusy}
              data-testid="daily-native-share-btn"
            >
              <Share2 size={15} />
              <span>Share &amp; Challenge a Friend</span>
            </button>
          )}

          <div className="dg-modal-actions-row">
            <button
              type="button"
              className={
                canNativeShare
                  ? 'dg-modal-btn-secondary'
                  : `dg-modal-btn-primary${isGreenTheme ? ' is-green' : ''}`
              }
              onClick={() => void handleCopyChallenge()}
              data-testid="daily-copy-share-btn"
            >
              {copyStatus === 'copied' ? <Check size={14} /> : <Copy size={14} />}
              <span>
                {copyStatus === 'copied'
                  ? 'Copied!'
                  : copyStatus === 'error'
                    ? 'Copy Failed'
                    : 'Copy Share Text'}
              </span>
            </button>

            <button
              type="button"
              className="dg-modal-btn-secondary"
              onClick={handleDownloadPng}
              data-testid="daily-download-png-btn"
            >
              <Download size={14} />
              <span>Download PNG</span>
            </button>
          </div>
        </div>

        <div className="dg-modal-footer-meta">
          {onResetProgress ? (
            <button
              type="button"
              className="dg-reset-link-btn"
              onClick={onResetProgress}
              data-testid="daily-reset-progress-btn"
            >
              Reset Progress
            </button>
          ) : (
            <span />
          )}
          <span>Press Esc to close</span>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default DailyShareModal;
