import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MessageSquarePlus,
  Mic,
  Send,
  Settings,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { getModalPortalRoot } from '../utils/portalRoot';
import { telemetry } from '../utils/telemetry';
import { getStoredAuthToken, trackEngagementEvent } from '../utils/authEngagementApi';
import '../styles/feedback.css';

export type FeedbackCategory = 'Bug' | 'UI' | 'Sources' | 'Idea';

export interface FeedbackContextInfo {
  stage: string;
  screen?: string;
  bookId?: string | null;
  bookName?: string | null;
  chapter?: number | null;
  verse?: number | null;
  sourceId?: string | null;
  sourceName?: string | null;
  journeyStep?: number | null;
}

export interface FeedbackComposerProps {
  app: 'mobile' | 'web';
  context: FeedbackContextInfo;
  captureRootSelector?: string;
  triggerPosition?: string;
  openRequestNonce?: number;
  hideTrigger?: boolean;
  onBeforeFirstFeedback?: (proceed: () => void) => void;
}

interface CapturedScreenshot {
  dataUrl: string;
  width: number;
  height: number;
}

interface StrokePoint {
  x: number;
  y: number;
}

interface AnnotationStroke {
  color: string;
  width: number;
  points: StrokePoint[];
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface TriageResultState {
  statusText: string;
  detailText: string;
  issueUrl?: string;
}

const INK_COLORS: Array<{ id: string; label: string; hex: string }> = [
  { id: 'red', label: 'Red', hex: '#ef4444' },
  { id: 'gold', label: 'Gold', hex: '#f6c85f' },
  { id: 'cyan', label: 'Cyan', hex: '#38bdf8' },
];

const CATEGORIES: FeedbackCategory[] = ['Bug', 'UI', 'Sources', 'Idea'];
const MAX_CAPTURE_WIDTH = 560;
const MAX_RECORD_SECONDS = 90;

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

function parseBorderRadius(raw: string): number {
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (radius <= 0.5) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function hasOpaqueRgba(color: string): boolean {
  if (!color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)') return false;
  const match = color.match(/rgba?\([^)]+,\s*([0-9.]+)\)/i);
  if (match && Number.parseFloat(match[1]) <= 0.02) return false;
  return true;
}

function extractOpaqueSurfaceColor(bg: string, bgImage: string): string | null {
  if (hasOpaqueRgba(bg)) return bg;
  if (bgImage && bgImage !== 'none' && bgImage.includes('gradient')) {
    const m = bgImage.match(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*[0-9.]+)?\s*\)/i);
    if (m && hasOpaqueRgba(m[0])) return m[0];
    const hex = bgImage.match(/#[0-9a-f]{3,8}\b/i);
    if (hex) return hex[0];
  }
  return null;
}

function isOpaqueOverlayBg(color: string, bgImage: string): boolean {
  if (bgImage && bgImage !== 'none' && bgImage.includes('gradient')) {
    return (
      !bgImage.includes('rgba(') ||
      /rgba\([^)]+,\s*0?\.[89]\d*\)/i.test(bgImage) ||
      /rgba\([^)]+,\s*1(?:\.0+)?\)/i.test(bgImage)
    );
  }
  if (!color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)') return false;
  const match = color.match(/rgba?\([^)]+,\s*([0-9.]+)\)/i);
  if (match) return Number.parseFloat(match[1]) >= 0.85;
  return true;
}

interface ClipBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function intersectClip(a: ClipBox, b: ClipBox): ClipBox {
  return {
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  };
}

function isRectInsideBox(rect: DOMRect, box: ClipBox): boolean {
  return (
    rect.left >= box.left - 1 &&
    rect.top >= box.top - 1 &&
    rect.right <= box.right + 1 &&
    rect.bottom <= box.bottom + 1
  );
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxHeight: number,
  textAlign: CanvasTextAlign = 'left',
): void {
  const safeMaxWidth = Math.max(16, maxWidth);
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(candidate).width <= safeMaxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = '';
      }
      if (ctx.measureText(word).width > safeMaxWidth) {
        let chunk = '';
        for (const ch of Array.from(word)) {
          if (chunk && ctx.measureText(chunk + ch).width > safeMaxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        currentLine = chunk;
      } else {
        currentLine = word;
      }
    }
  }
  if (currentLine) lines.push(currentLine);

  ctx.textBaseline = 'top';
  ctx.textAlign = textAlign;
  const drawX =
    textAlign === 'center'
      ? x + safeMaxWidth / 2
      : textAlign === 'right'
        ? x + safeMaxWidth
        : x;

  const maxLines = Math.max(1, Math.floor((maxHeight + lineHeight * 0.4) / Math.max(1, lineHeight)));
  for (let i = 0; i < Math.min(lines.length, maxLines); i++) {
    ctx.fillText(lines[i], drawX, y + i * lineHeight);
  }
}

function paintBrowserTextNode(
  ctx: CanvasRenderingContext2D,
  textNode: Text,
  fullRect: DOMRect,
  rootRect: DOMRect,
  scale: number,
  fontSizePx: number,
  lineHeightPx: number,
  style: CSSStyleDeclaration,
): void {
  const raw = textNode.textContent || '';
  const align: CanvasTextAlign =
    style.direction === 'rtl' || style.textAlign === 'right'
      ? 'right'
      : style.textAlign === 'center'
        ? 'center'
        : 'left';

  if ('direction' in ctx) {
    (ctx as CanvasRenderingContext2D & { direction: CanvasDirection }).direction =
      style.direction === 'rtl' ? 'rtl' : 'ltr';
  }

  const wordMatches = Array.from(raw.matchAll(/\S+/g));
  if (wordMatches.length === 0) return;

  const clientRects = (() => {
    try {
      const r = document.createRange();
      r.selectNodeContents(textNode);
      return r.getClientRects();
    } catch {
      return null;
    }
  })();

  const isSingleLine =
    Boolean(clientRects && clientRects.length <= 1) &&
    fullRect.height * scale <= lineHeightPx * 1.45;

  if (isSingleLine) {
    const clean = raw.replace(/\s+/g, ' ').trim();
    const tx = (fullRect.left - rootRect.left) * scale;
    const ty = (fullRect.top - rootRect.top) * scale;
    const tw = fullRect.width * scale;
    ctx.textBaseline = 'top';
    ctx.textAlign = align === 'right' ? 'right' : align === 'center' ? 'center' : 'left';
    const drawX =
      ctx.textAlign === 'right'
        ? tx + tw
        : ctx.textAlign === 'center'
          ? tx + tw / 2
          : tx;
    ctx.fillText(clean, drawX, ty);
    return;
  }

  // Group words into exact visual lines laid out by the browser (handles inline siblings & RTL/LTR)
  interface VisualLine {
    top: number;
    minLeft: number;
    maxRight: number;
    words: string[];
  }
  const lines: VisualLine[] = [];
  const wordRange = document.createRange();

  for (const m of wordMatches) {
    const word = m[0];
    const start = m.index ?? 0;
    const end = start + word.length;
    try {
      wordRange.setStart(textNode, start);
      wordRange.setEnd(textNode, end);
      const wr = wordRange.getBoundingClientRect();
      if (wr.width <= 0.5 && wr.height <= 0.5) continue;

      const last = lines[lines.length - 1];
      if (last && Math.abs(wr.top - last.top) <= Math.max(3, wr.height * 0.48)) {
        last.minLeft = Math.min(last.minLeft, wr.left);
        last.maxRight = Math.max(last.maxRight, wr.right);
        last.words.push(word);
      } else {
        lines.push({
          top: wr.top,
          minLeft: wr.left,
          maxRight: wr.right,
          words: [word],
        });
      }
    } catch {
      // Fallback if range fails on edge node
      const clean = raw.replace(/\s+/g, ' ').trim();
      wrapCanvasText(
        ctx,
        clean,
        (fullRect.left - rootRect.left) * scale,
        (fullRect.top - rootRect.top) * scale,
        fullRect.width * scale + 6,
        lineHeightPx,
        fullRect.height * scale + lineHeightPx * 0.5,
        align,
      );
      return;
    }
  }

  if (lines.length === 0) return;

  ctx.textBaseline = 'top';
  for (const line of lines) {
    const lineStr = line.words.join(' ');
    const lx = (line.minLeft - rootRect.left) * scale;
    const rx = (line.maxRight - rootRect.left) * scale;
    const ly = (line.top - rootRect.top) * scale;
    if (style.direction === 'rtl') {
      ctx.textAlign = 'right';
      ctx.fillText(lineStr, rx, ly);
    } else if (align === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(lineStr, (lx + rx) / 2, ly);
    } else if (align === 'right') {
      ctx.textAlign = 'right';
      ctx.fillText(lineStr, rx, ly);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText(lineStr, lx, ly);
    }
  }
  void fontSizePx;
}

const FOREGROUND_OVERLAY_SELECTORS = [
  '.rps-qumran-lightbox',
  '.esv-modal-backdrop',
  '.ws-sheet',
  '.ij-overlay',
  '.codex-reader-overlay',
  '.cbs-reader-overlay',
  '.isv-overlay',
  '.iss-sheet',
  '.rps-sheet',
  '.ch-shell',
  '.htu-overlay',
  '.vsf-qumran-lightbox-backdrop',
  '.vsf-source-modal-backdrop',
  '.modal-backdrop',
  '.tgd-backdrop',
  '.wo-backdrop',
];

function getOverlayStackInfo(el: HTMLElement): { isFixedPortal: boolean; zIndex: number } {
  let isFixedPortal = false;
  let bestZ = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const st = window.getComputedStyle(cur);
    if (st.position === 'fixed') {
      isFixedPortal = true;
    }
    if (st.position !== 'static') {
      const z = Number.parseInt(st.zIndex || '', 10);
      if (Number.isFinite(z) && z > bestZ) {
        bestZ = z;
      }
    }
    cur = cur.parentElement;
  }
  return { isFixedPortal, zIndex: bestZ };
}

function isElementAndAncestorsVisible(el: HTMLElement): boolean {
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      Number.parseFloat(style.opacity || '1') <= 0.05
    ) {
      return false;
    }
    cur = cur.parentElement;
  }
  return true;
}

function findActiveForegroundRoot(baseRoot: HTMLElement): HTMLElement | null {
  const viewW = window.innerWidth || 1280;
  const viewH = window.innerHeight || 860;
  let bestEl: HTMLElement | null = null;
  let bestZ = -1;
  let bestOrder = -1;

  for (let selIdx = 0; selIdx < FOREGROUND_OVERLAY_SELECTORS.length; selIdx++) {
    const sel = FOREGROUND_OVERLAY_SELECTORS[selIdx];
    const matches = document.querySelectorAll<HTMLElement>(sel);
    for (let i = matches.length - 1; i >= 0; i--) {
      const el = matches[i];
      if (el.closest('[data-feedback-ignore="true"]')) continue;
      if (!isElementAndAncestorsVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (
        rect.width < 40 ||
        rect.height < 40 ||
        rect.bottom <= 0 ||
        rect.right <= 0 ||
        rect.top >= viewH ||
        rect.left >= viewW
      ) {
        continue;
      }
      const { isFixedPortal, zIndex } = getOverlayStackInfo(el);
      if (baseRoot === document.body || baseRoot.contains(el) || isFixedPortal) {
        const selectorPriority = FOREGROUND_OVERLAY_SELECTORS.length - selIdx;
        if (zIndex > bestZ || (zIndex === bestZ && selectorPriority > bestOrder)) {
          bestEl = el;
          bestZ = zIndex;
          bestOrder = selectorPriority;
        }
      }
    }
  }
  return bestEl;
}

function canvasLooksNonBlank(canvas: HTMLCanvasElement): boolean {
  try {
    if (canvas.width <= 0 || canvas.height <= 0) return false;
    const probe = document.createElement('canvas');
    probe.width = 4;
    probe.height = 4;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    if (!pctx) return true;
    pctx.drawImage(canvas, 0, 0, 4, 4);
    const pixels = pctx.getImageData(0, 0, 4, 4).data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] > 0) return true;
    }
    return false;
  } catch {
    return true;
  }
}

function canDrawImageWithoutTaint(img: HTMLImageElement): boolean {
  const src = img.currentSrc || img.src;
  if (!src || src.startsWith('data:') || src.startsWith('blob:')) return true;
  if (img.crossOrigin) return true;
  try {
    const parsed = new URL(src, window.location.href);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

function nextNodeSkippingSubtree(walker: TreeWalker, rootEl: Element, el: Element): Node | null {
  let next: Node | null = el.nextSibling;
  let cur: Node | null = el;
  while (!next && cur && cur !== rootEl) {
    cur = cur.parentNode;
    next = cur && cur !== rootEl ? cur.nextSibling : null;
  }
  if (!next) return null;
  walker.currentNode = next;
  return next;
}

const OVERLAY_SCREENS_WITHOUT_WEBGL = new Set([
  'provenance',
  'journey',
  'codex',
  'codex_reader',
  'codices_list',
  'search',
  'campaign',
  'daily-run',
  'scroll-seek',
  'witness',
  'vote',
  'root-and-branch',
  'expedition',
]);

function createFallbackScreenshot(
  rawW: number,
  rawH: number,
  backdropColor: string,
  label: string,
): CapturedScreenshot {
  const scale = Math.min(2, MAX_CAPTURE_WIDTH / Math.max(240, rawW));
  const outW = Math.max(240, Math.round(rawW * scale));
  const outH = Math.max(240, Math.round(rawH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let dataUrl = '';
  if (ctx) {
    ctx.fillStyle = backdropColor;
    ctx.fillRect(0, 0, outW, outH);
    ctx.fillStyle = 'rgba(244, 236, 224, 0.55)';
    ctx.font = `${12 * scale}px monospace`;
    ctx.fillText(label, 24 * scale, 48 * scale);
    try {
      dataUrl = canvas.toDataURL('image/png');
    } catch {
      dataUrl = '';
    }
  }
  return { dataUrl, width: outW, height: outH };
}

async function svgElementToCanvasBitmap(svg: SVGSVGElement, w: number, h: number): Promise<HTMLImageElement | null> {
  try {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('width', String(Math.max(1, Math.round(w))));
    clone.setAttribute('height', String(Math.max(1, Math.round(h))));
    if (!clone.getAttribute('xmlns')) {
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }
    const xml = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = 'async';
      const loaded = await new Promise<boolean>((resolve) => {
        const timer = window.setTimeout(() => resolve(false), 100);
        img.onload = () => {
          window.clearTimeout(timer);
          resolve(true);
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          resolve(false);
        };
        img.src = url;
      });
      return loaded ? img : null;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

async function captureLiveScreen(
  rootSelector: string | undefined,
  backdropColor: string,
  context: FeedbackContextInfo,
  app: 'mobile' | 'web' = 'mobile',
): Promise<CapturedScreenshot> {
  const tStart = performance.now();
  const baseRoot =
    (rootSelector ? document.querySelector<HTMLElement>(rootSelector) : null) ?? document.body;
  const foregroundRoot = findActiveForegroundRoot(baseRoot);
  const rootEl = foregroundRoot ?? baseRoot;
  const isForegroundOverlay = Boolean(foregroundRoot);

  const rootRect = rootEl.getBoundingClientRect();
  const rawW = Math.max(240, Math.round(rootRect.width || window.innerWidth || 390));
  const rawH = Math.max(240, Math.round(rootRect.height || window.innerHeight || 844));
  const scale = Math.min(2, MAX_CAPTURE_WIDTH / rawW);
  const outW = Math.max(240, Math.round(rawW * scale));
  const outH = Math.max(240, Math.round(rawH * scale));

  // Skip WebGL readback & rAF wait when an opaque/full-screen sheet covers the 3D scene on mobile
  const activeScreen = context.screen || context.stage;
  const skipWebglCapture =
    isForegroundOverlay || (app === 'mobile' && OVERLAY_SCREENS_WITHOUT_WEBGL.has(activeScreen));

  const canvasSnapshots: Array<{
    el: HTMLCanvasElement;
    idx: number;
    rect: DOMRect;
    bitmap: HTMLCanvasElement;
    dataUrl: string;
    nonBlank: boolean;
  }> = [];

  const candidateCanvases = skipWebglCapture
    ? []
    : Array.from(rootEl.querySelectorAll('canvas')).filter(
        (c) => !c.closest('[data-feedback-ignore="true"]'),
      );

  const domCount = rootEl.getElementsByTagName('*').length;
  const shouldUseHtml2Canvas = isForegroundOverlay ? domCount <= 2200 : domCount <= 1200;
  const MAX_DIRECT_CANVAS_PIXELS = 600_000;

  const hasSnapshotableCanvas = candidateCanvases.some((c) => {
    const rect = c.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;
    if (
      !shouldUseHtml2Canvas &&
      (c.width * c.height > MAX_DIRECT_CANVAS_PIXELS ||
        rect.width * rect.height > MAX_DIRECT_CANVAS_PIXELS)
    ) {
      return false;
    }
    return true;
  });

  if (hasSnapshotableCanvas) {
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(rafTimer);
        resolve();
      };
      const rafTimer = window.setTimeout(done, 200);
      window.requestAnimationFrame(done);
    });
  }

  if (shouldUseHtml2Canvas && candidateCanvases.length > 0) {
    candidateCanvases.forEach((c, idx) => {
      const rect = c.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return;
      try {
        const snap = document.createElement('canvas');
        snap.width = Math.max(1, Math.round(rect.width * scale));
        snap.height = Math.max(1, Math.round(rect.height * scale));
        const sctx = snap.getContext('2d', { willReadFrequently: true });
        if (sctx) {
          sctx.drawImage(c, 0, 0, snap.width, snap.height);
          const nonBlank = canvasLooksNonBlank(snap);
          canvasSnapshots.push({
            el: c,
            idx,
            rect,
            bitmap: snap,
            dataUrl: '',
            nonBlank,
          });
        }
      } catch {
        // Ignore tainted canvas
      }
    });
  }

  const hasWebglOverlayCanvas = canvasSnapshots.some((s) => s.nonBlank);

  if (shouldUseHtml2Canvas) {
    let html2canvasTimer: number | null = null;
    const scrolledEls: Array<{ el: HTMLElement; idx: number; top: number; left: number }> = [];
    const recordScrolled = (el: HTMLElement) => {
      if (el.scrollTop > 0 || el.scrollLeft > 0) {
        const idx = scrolledEls.length;
        el.setAttribute('data-fb-scroll-idx', String(idx));
        scrolledEls.push({ el, idx, top: el.scrollTop, left: el.scrollLeft });
      }
    };
    recordScrolled(rootEl);
    rootEl.querySelectorAll<HTMLElement>('*').forEach(recordScrolled);

    try {
      const html2canvasPromise = html2canvas(rootEl, {
        backgroundColor: hasWebglOverlayCanvas ? null : backdropColor,
        scale,
        width: rawW,
        height: rawH,
        x: rootEl === document.body ? window.scrollX : 0,
        y: rootEl === document.body ? window.scrollY : 0,
        scrollX: rootEl === document.body ? -window.scrollX : 0,
        scrollY: rootEl === document.body ? -window.scrollY : 0,
        useCORS: false,
        allowTaint: false,
        logging: false,
        ignoreElements: (el) => {
          if (el.hasAttribute('data-feedback-ignore')) return true;
          if (el.tagName === 'CANVAS') return true;
          if (
            isForegroundOverlay &&
            el !== rootEl &&
            !el.contains(rootEl) &&
            !rootEl.contains(el)
          ) {
            return true;
          }
          if (el instanceof HTMLElement && el.style.display === 'none') {
            return true;
          }
          if (rootEl.contains(el) && el !== rootEl) {
            const er = el.getBoundingClientRect();
            if (
              er.width > 0 &&
              er.height > 0 &&
              (er.bottom < rootRect.top - 60 ||
                er.top > rootRect.bottom + 60 ||
                er.right < rootRect.left - 60 ||
                er.left > rootRect.right + 60)
            ) {
              return true;
            }
          }
          return false;
        },
        onclone: (clonedDoc) => {
          const freezeStyle = clonedDoc.createElement('style');
          freezeStyle.textContent =
            '*, *::before, *::after { animation: none !important; transition: none !important; }';
          clonedDoc.head.appendChild(freezeStyle);

          if (hasWebglOverlayCanvas) {
            const clonedRoot =
              (isForegroundOverlay
                ? null
                : rootSelector
                  ? clonedDoc.querySelector<HTMLElement>(rootSelector)
                  : clonedDoc.body) ?? clonedDoc.body;
            if (clonedRoot) {
              clonedRoot.style.background = 'transparent';
              clonedRoot.style.backgroundColor = 'transparent';
            }
          }

          for (const s of scrolledEls) {
            const clonedScrolled = clonedDoc.querySelector<HTMLElement>(
              `[data-fb-scroll-idx="${s.idx}"]`,
            );
            if (clonedScrolled) {
              clonedScrolled.scrollTop = s.top;
              clonedScrolled.scrollLeft = s.left;
            }
          }
        },
      }).catch(() => null);
      const timeoutPromise = new Promise<null>((resolve) => {
        html2canvasTimer = window.setTimeout(() => resolve(null), 950);
      });
      const rendered = await Promise.race([html2canvasPromise, timeoutPromise]);
      if (rendered && rendered.width > 0 && rendered.height > 0) {
        let finalCanvas = rendered;
        if (hasWebglOverlayCanvas) {
          const comp = document.createElement('canvas');
          comp.width = outW;
          comp.height = outH;
          const cctx = comp.getContext('2d', { willReadFrequently: true });
          if (cctx) {
            cctx.fillStyle = backdropColor;
            cctx.fillRect(0, 0, outW, outH);
            for (const snap of canvasSnapshots) {
              if (!snap.nonBlank) continue;
              cctx.drawImage(
                snap.bitmap,
                (snap.rect.left - rootRect.left) * scale,
                (snap.rect.top - rootRect.top) * scale,
                snap.rect.width * scale,
                snap.rect.height * scale,
              );
            }
            cctx.drawImage(rendered, 0, 0, outW, outH);
            finalCanvas = comp;
          }
        }
        let outUrl = '';
        try {
          outUrl = finalCanvas.toDataURL('image/jpeg', 0.9);
          if (!outUrl || outUrl === 'data:,') outUrl = finalCanvas.toDataURL('image/png');
        } catch {
          outUrl = '';
        }
        if (outUrl) {
          return {
            dataUrl: outUrl,
            width: finalCanvas.width,
            height: finalCanvas.height,
          };
        }
      }
    } catch {
      // Fall back gracefully to zero-dependency DOM+WebGL compositor below
    } finally {
      if (html2canvasTimer !== null) {
        window.clearTimeout(html2canvasTimer);
        html2canvasTimer = null;
      }
      for (const s of scrolledEls) {
        s.el.removeAttribute('data-fb-scroll-idx');
      }
    }
  }

  // Fallback lightweight DOM + WebGL canvas painter (with word wrapping, overflow clipping, and overlay occlusion)
  const tFallbackStart = performance.now();
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { dataUrl: '', width: outW, height: outH };
  }

  ctx.fillStyle = backdropColor;
  ctx.fillRect(0, 0, outW, outH);

  // Layer 1: Paint WebGL / Canvas elements directly
  let paintedWebgl = false;
  if (canvasSnapshots.length > 0) {
    for (const snap of canvasSnapshots) {
      if (!snap.nonBlank) continue;
      const x = (snap.rect.left - rootRect.left) * scale;
      const y = (snap.rect.top - rootRect.top) * scale;
      const w = snap.rect.width * scale;
      const h = snap.rect.height * scale;
      ctx.drawImage(snap.bitmap, x, y, w, h);
      paintedWebgl = true;
    }
  } else {
    for (const c of candidateCanvases) {
      const rect = c.getBoundingClientRect();
      if (
        rect.width < 4 ||
        rect.height < 4 ||
        rect.bottom < rootRect.top ||
        rect.top > rootRect.bottom ||
        rect.right < rootRect.left ||
        rect.left > rootRect.right
      ) {
        continue;
      }
      if (
        c.width * c.height > MAX_DIRECT_CANVAS_PIXELS ||
        rect.width * rect.height > MAX_DIRECT_CANVAS_PIXELS
      ) {
        continue;
      }
      const x = (rect.left - rootRect.left) * scale;
      const y = (rect.top - rootRect.top) * scale;
      const w = rect.width * scale;
      const h = rect.height * scale;
      try {
        const cUrl = c.toDataURL('image/jpeg', 0.85);
        if (cUrl && cUrl !== 'data:,') {
          const loadedImg = await new Promise<HTMLImageElement | null>((resolve) => {
            const img = new Image();
            let settled = false;
            const finish = (res: HTMLImageElement | null) => {
              if (settled) return;
              settled = true;
              window.clearTimeout(timer);
              resolve(res);
            };
            const timer = window.setTimeout(() => finish(null), 150);
            img.onload = () => finish(img);
            img.onerror = () => finish(null);
            img.src = cUrl;
          });
          if (loadedImg && loadedImg.naturalWidth > 0) {
            ctx.drawImage(loadedImg, x, y, w, h);
            paintedWebgl = true;
          }
        }
      } catch {
        // Ignore tainted canvas
      }
    }
  }

  // Precompute opaque overlay occlusion boxes inside rootEl
  const opaqueOverlays: Array<{ el: HTMLElement; box: ClipBox }> = [];
  if (!isForegroundOverlay) {
    rootEl.querySelectorAll<HTMLElement>('*').forEach((candidate) => {
      if (candidate.closest('[data-feedback-ignore="true"]')) return;
      const st = window.getComputedStyle(candidate);
      if (st.display === 'none' || st.visibility === 'hidden' || Number.parseFloat(st.opacity || '1') <= 0.05) {
        return;
      }
      if (
        (st.position === 'fixed' || st.position === 'absolute') &&
        isOpaqueOverlayBg(st.backgroundColor, st.backgroundImage)
      ) {
        const r = candidate.getBoundingClientRect();
        if (r.width >= rawW * 0.55 && r.height >= rawH * 0.45) {
          opaqueOverlays.push({
            el: candidate,
            box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
          });
        }
      }
    });
  }

  const rootClip: ClipBox = {
    left: rootRect.left,
    top: rootRect.top,
    right: rootRect.right,
    bottom: rootRect.bottom,
  };
  const clipCache = new WeakMap<Element, ClipBox>();
  clipCache.set(rootEl, rootClip);

  const getClipForElement = (el: Element | null): ClipBox => {
    if (!el || el === rootEl) return rootClip;
    const cached = clipCache.get(el);
    if (cached) return cached;

    const style = window.getComputedStyle(el);
    const parentClip =
      style.position === 'fixed' ? rootClip : getClipForElement(el.parentElement);

    const ov = style.overflow;
    const ovx = style.overflowX;
    const ovy = style.overflowY;
    const clipsSelf =
      ov === 'hidden' ||
      ov === 'auto' ||
      ov === 'scroll' ||
      ov === 'clip' ||
      ovx === 'hidden' ||
      ovx === 'auto' ||
      ovx === 'scroll' ||
      ovx === 'clip' ||
      ovy === 'hidden' ||
      ovy === 'auto' ||
      ovy === 'scroll' ||
      ovy === 'clip';

    let nextClip = parentClip;
    if (clipsSelf) {
      const r = el.getBoundingClientRect();
      nextClip = intersectClip(parentClip, {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
      });
    }
    clipCache.set(el, nextClip);
    return nextClip;
  };

  const applyClipBox = (clip: ClipBox): boolean => {
    const cx = (clip.left - rootRect.left) * scale;
    const cy = (clip.top - rootRect.top) * scale;
    const cw = (clip.right - clip.left) * scale;
    const ch = (clip.bottom - clip.top) * scale;
    if (cw <= 0.5 || ch <= 0.5) return false;
    ctx.beginPath();
    ctx.rect(cx, cy, cw, ch);
    ctx.clip();
    return true;
  };

  // Layer 2: Paint visible DOM surfaces, images, SVGs, and text nodes in DOM order
  const svgTasks: Array<{ x: number; y: number; w: number; h: number; clip: ClipBox; svg: SVGSVGElement }> = [];
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node: Node | null = walker.nextNode();
  let walkedCount = 0;

  while (node) {
    if ((++walkedCount & 15) === 0 && performance.now() - tFallbackStart > 750) {
      break;
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      if (el.hasAttribute('data-feedback-ignore')) {
        node = nextNodeSkippingSubtree(walker, rootEl, el);
        continue;
      }

      if (el instanceof HTMLElement) {
        const style = window.getComputedStyle(el);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          Number.parseFloat(style.opacity || '1') <= 0.02
        ) {
          node = nextNodeSkippingSubtree(walker, rootEl, el);
          continue;
        }

        const clip = getClipForElement(el);
        if (clip.right <= clip.left + 0.5 || clip.bottom <= clip.top + 0.5) {
          node = nextNodeSkippingSubtree(walker, rootEl, el);
          continue;
        }

        const rect = el.getBoundingClientRect();
        // Skip elements completely occluded by a later opaque overlay
        const isOccluded =
          opaqueOverlays.length > 0 &&
          opaqueOverlays.some(
            (ov) =>
              ov.el !== el &&
              !ov.el.contains(el) &&
              !el.contains(ov.el) &&
              (el.compareDocumentPosition(ov.el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
              isRectInsideBox(rect, ov.box),
          );
        if (isOccluded) {
          node = nextNodeSkippingSubtree(walker, rootEl, el);
          continue;
        }

        if (
          rect.width > 1 &&
          rect.height > 1 &&
          rect.bottom >= clip.top &&
          rect.top <= clip.bottom &&
          rect.right >= clip.left &&
          rect.left <= clip.right
        ) {
          const x = (rect.left - rootRect.left) * scale;
          const y = (rect.top - rootRect.top) * scale;
          const w = rect.width * scale;
          const h = rect.height * scale;

          const isRootShell =
            (el === rootEl && !isForegroundOverlay) ||
            el.classList.contains('cosmic-scene-root');
          const surfaceBg = extractOpaqueSurfaceColor(style.backgroundColor, style.backgroundImage);
          const borderW = Number.parseFloat(style.borderTopWidth || '0');
          const radius = parseBorderRadius(style.borderTopLeftRadius) * scale;

          if (!isRootShell && surfaceBg) {
            ctx.save();
            if (applyClipBox(clip)) {
              drawRoundedRectPath(ctx, x, y, w, h, radius);
              ctx.fillStyle = surfaceBg;
              ctx.fill();
            }
            ctx.restore();
          }

          if (!isRootShell && borderW > 0 && hasOpaqueRgba(style.borderTopColor)) {
            ctx.save();
            if (applyClipBox(clip)) {
              drawRoundedRectPath(ctx, x, y, w, h, radius);
              ctx.strokeStyle = style.borderTopColor;
              ctx.lineWidth = Math.max(1, borderW * scale);
              ctx.stroke();
            }
            ctx.restore();
          }

          if (
            el instanceof HTMLImageElement &&
            el.complete &&
            el.naturalWidth > 0 &&
            canDrawImageWithoutTaint(el)
          ) {
            try {
              ctx.save();
              if (applyClipBox(clip)) {
                if (radius > 0) {
                  drawRoundedRectPath(ctx, x, y, w, h, radius);
                  ctx.clip();
                }
                ctx.drawImage(el, x, y, w, h);
              }
              ctx.restore();
            } catch {
              // Skip cross-origin tainted image
            }
          }
        }
      } else if (el instanceof SVGSVGElement && svgTasks.length < 4) {
        const clip = getClipForElement(el.parentElement);
        const rect = el.getBoundingClientRect();
        if (
          (rect.width > 32 || rect.height > 32) &&
          rect.bottom >= clip.top &&
          rect.top <= clip.bottom &&
          rect.right >= clip.left &&
          rect.left <= clip.right
        ) {
          svgTasks.push({
            x: (rect.left - rootRect.left) * scale,
            y: (rect.top - rootRect.top) * scale,
            w: rect.width * scale,
            h: rect.height * scale,
            clip,
            svg: el,
          });
        }
      }
    } else if (node.nodeType === Node.TEXT_NODE) {
      const textContent = node.textContent;
      const parentEl = node.parentElement;
      if (textContent && textContent.trim() && parentEl) {
        const style = window.getComputedStyle(parentEl);
        const clip = getClipForElement(parentEl);
        if (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number.parseFloat(style.opacity || '1') > 0.05 &&
          clip.right > clip.left + 0.5 &&
          clip.bottom > clip.top + 0.5
        ) {
          try {
            const range = document.createRange();
            range.selectNodeContents(node);
            const fullRect = range.getBoundingClientRect();
            if (
              fullRect.width > 1 &&
              fullRect.height > 1 &&
              fullRect.bottom >= clip.top &&
              fullRect.top <= clip.bottom &&
              fullRect.right >= clip.left &&
              fullRect.left <= clip.right
            ) {
              const fontSizePx = Math.max(8, Number.parseFloat(style.fontSize || '14') * scale);
              const parsedLineH = Number.parseFloat(style.lineHeight || '');
              const lineHeightPx = Number.isFinite(parsedLineH)
                ? Math.max(fontSizePx * 1.1, parsedLineH * scale)
                : fontSizePx * 1.32;

              ctx.save();
              if (applyClipBox(clip)) {
                ctx.font = `${style.fontStyle || 'normal'} ${style.fontWeight || '400'} ${fontSizePx}px ${style.fontFamily || 'sans-serif'}`;
                ctx.fillStyle = style.color || '#f4ece0';
                paintBrowserTextNode(
                  ctx,
                  node as Text,
                  fullRect,
                  rootRect,
                  scale,
                  fontSizePx,
                  lineHeightPx,
                  style,
                );
              }
              ctx.restore();
            }
          } catch {
            // Ignore range measurement issues
          }
        }
      }
    }

    node = walker.nextNode();
  }

  // Paint larger SVG graphics asynchronously within hard deadline
  const svgBudgetMs = Math.max(0, 1450 - (performance.now() - tStart));
  if (svgTasks.length > 0 && svgBudgetMs > 20) {
    const limitedSvgs = svgTasks.slice(0, 4);
    let svgTimer: number | null = null;
    try {
      const bitmaps = await Promise.race([
        Promise.all(limitedSvgs.map((t) => svgElementToCanvasBitmap(t.svg, t.w, t.h))),
        new Promise<Array<HTMLImageElement | null>>((resolve) => {
          svgTimer = window.setTimeout(() => resolve([]), Math.min(200, svgBudgetMs));
        }),
      ]);
      bitmaps.forEach((bmp, i) => {
        if (!bmp) return;
        const t = limitedSvgs[i];
        try {
          ctx.save();
          if (applyClipBox(t.clip)) {
            ctx.drawImage(bmp, t.x, t.y, t.w, t.h);
          }
          ctx.restore();
        } catch {
          // Ignore SVG draw errors
        }
      });
    } finally {
      if (svgTimer !== null) window.clearTimeout(svgTimer);
    }
  }

  // Wireframe badge if WebGL preserveDrawingBuffer returned empty or large WebGL canvas was skipped
  if (!paintedWebgl && (canvasSnapshots.length > 0 || candidateCanvases.length > 0)) {
    ctx.save();
    ctx.strokeStyle = 'rgba(246, 200, 95, 0.32)';
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(18 * scale, 56 * scale, outW - 36 * scale, outH - 112 * scale);
    ctx.fillStyle = 'rgba(244, 236, 224, 0.45)';
    ctx.font = `${12 * scale}px monospace`;
    ctx.fillText(
      `3D Stage Snapshot · ${context.screen || context.stage}`,
      28 * scale,
      82 * scale,
    );
    ctx.restore();
  }

  let dataUrl = '';
  try {
    dataUrl = outCanvas.toDataURL('image/jpeg', 0.88);
    if (!dataUrl || dataUrl === 'data:,') {
      dataUrl = outCanvas.toDataURL('image/png');
    }
  } catch {
    dataUrl = '';
  }

  return {
    dataUrl,
    width: outW,
    height: outH,
  };
}

export function FeedbackComposer({
  app,
  context,
  captureRootSelector,
  triggerPosition,
  openRequestNonce,
  hideTrigger = false,
  onBeforeFirstFeedback,
}: FeedbackComposerProps) {
  const [isCapturing, setIsCapturing] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [screenshot, setScreenshot] = useState<CapturedScreenshot | null>(null);

  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex);
  const [strokes, setStrokes] = useState<AnnotationStroke[]>([]);
  const activeStrokeRef = useRef<AnnotationStroke | null>(null);
  const isDrawingRef = useRef(false);
  const annotationCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [category, setCategory] = useState<FeedbackCategory>('Bug');
  const [text, setText] = useState('');
  const [transcript, setTranscript] = useState('');

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<string>('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);

  const [opsEndpoint, setOpsEndpoint] = useState<string>(() => telemetry.getOpsEndpoint());
  const [opsInput, setOpsInput] = useState<string>(() => telemetry.getOpsEndpoint());
  const [showOpsDrawer, setShowOpsDrawer] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [triageResult, setTriageResult] = useState<TriageResultState | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const contextSummary = useMemo(() => {
    const parts: string[] = [context.screen || context.stage];
    if (context.bookName || context.bookId) {
      const ref = context.chapter
        ? context.verse
          ? `${context.bookName || context.bookId} ${context.chapter}:${context.verse}`
          : `${context.bookName || context.bookId} ${context.chapter}`
        : String(context.bookName || context.bookId);
      parts.push(ref);
    }
    if (context.sourceName || context.sourceId) {
      parts.push(String(context.sourceName || context.sourceId));
    }
    if (context.journeyStep !== null && context.journeyStep !== undefined) {
      parts.push(`Step ${context.journeyStep + 1}`);
    }
    return parts.join(' · ');
  }, [context]);

  const redrawAnnotations = useCallback(
    (strokeList: AnnotationStroke[], inProgress?: AnnotationStroke | null) => {
      const canvas = annotationCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const drawStroke = (s: AnnotationStroke) => {
        if (s.points.length === 0) return;
        ctx.save();
        ctx.strokeStyle = s.color;
        ctx.fillStyle = s.color;
        ctx.lineWidth = s.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (s.points.length === 1) {
          ctx.beginPath();
          ctx.arc(s.points[0].x, s.points[0].y, s.width / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(s.points[0].x, s.points[0].y);
          for (let i = 1; i < s.points.length - 1; i++) {
            const midX = (s.points[i].x + s.points[i + 1].x) / 2;
            const midY = (s.points[i].y + s.points[i + 1].y) / 2;
            ctx.quadraticCurveTo(s.points[i].x, s.points[i].y, midX, midY);
          }
          const last = s.points[s.points.length - 1];
          ctx.lineTo(last.x, last.y);
          ctx.stroke();
        }
        ctx.restore();
      };

      for (const s of strokeList) drawStroke(s);
      if (inProgress) drawStroke(inProgress);
    },
    [],
  );

  useEffect(() => {
    redrawAnnotations(strokes, activeStrokeRef.current);
  }, [strokes, redrawAnnotations]);

  const stopRecordingInternal = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      speechRecRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      stopRecordingInternal();
    };
  }, [stopRecordingInternal]);

  const handleOpenComposer = useCallback(async () => {
    if (isCapturing || isOpen) return;
    setIsCapturing(true);
    setSubmitError('');
    setTriageResult(null);
    setCopiedSummary(false);

    let deadlineTimer: number | null = null;
    try {
      const backdrop = app === 'mobile' ? '#020308' : '#f7f4ee';
      const fallbackLabel = `Snapshot · ${context.screen || context.stage}`;
      const shot = await Promise.race([
        captureLiveScreen(captureRootSelector, backdrop, context, app).catch(() =>
          createFallbackScreenshot(window.innerWidth || 390, window.innerHeight || 844, backdrop, fallbackLabel),
        ),
        new Promise<CapturedScreenshot>((resolve) => {
          deadlineTimer = window.setTimeout(
            () =>
              resolve(
                createFallbackScreenshot(
                  window.innerWidth || 390,
                  window.innerHeight || 844,
                  backdrop,
                  fallbackLabel,
                ),
              ),
            1500,
          );
        }),
      ]);
      const safeShot = shot.dataUrl
        ? shot
        : createFallbackScreenshot(
            window.innerWidth || 390,
            window.innerHeight || 844,
            backdrop,
            fallbackLabel,
          );
      setScreenshot(safeShot);
      setStrokes([]);
      activeStrokeRef.current = null;
      const latestOps = telemetry.getOpsEndpoint();
      setOpsEndpoint(latestOps);
      setOpsInput(latestOps);
      setShowOpsDrawer(!latestOps);
      setIsOpen(true);
    } finally {
      if (deadlineTimer !== null) window.clearTimeout(deadlineTimer);
      setIsCapturing(false);
    }
  }, [app, captureRootSelector, context, isCapturing, isOpen]);

  const requestOpenComposer = useCallback(() => {
    if (isCapturing || isOpen) return;
    if (onBeforeFirstFeedback) {
      onBeforeFirstFeedback(() => {
        void handleOpenComposer();
      });
    } else {
      void handleOpenComposer();
    }
  }, [handleOpenComposer, isCapturing, isOpen, onBeforeFirstFeedback]);

  const handleCloseComposer = useCallback(() => {
    stopRecordingInternal();
    setIsOpen(false);
  }, [stopRecordingInternal]);

  const lastOpenNonceRef = useRef<number>(openRequestNonce ?? 0);
  useEffect(() => {
    if (typeof openRequestNonce === 'number' && openRequestNonce > lastOpenNonceRef.current) {
      lastOpenNonceRef.current = openRequestNonce;
      requestOpenComposer();
    }
  }, [openRequestNonce, requestOpenComposer]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleCloseComposer();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, handleCloseComposer]);

  const toCanvasPoint = useCallback((e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = annotationCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }, []);

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = annotationCanvasRef.current;
      if (!canvas) return;
      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture errors
      }
      const pt = toCanvasPoint(e);
      const strokeWidth = Math.max(4, Math.round((canvas.width / 390) * 4));
      const stroke: AnnotationStroke = {
        color: inkColor,
        width: strokeWidth,
        points: [pt],
      };
      activeStrokeRef.current = stroke;
      isDrawingRef.current = true;
      redrawAnnotations(strokes, stroke);
    },
    [inkColor, redrawAnnotations, strokes, toCanvasPoint],
  );

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current || !activeStrokeRef.current) return;
      e.preventDefault();
      const pt = toCanvasPoint(e);
      activeStrokeRef.current.points.push(pt);
      redrawAnnotations(strokes, activeStrokeRef.current);
    },
    [redrawAnnotations, strokes, toCanvasPoint],
  );

  const finishActiveStroke = useCallback(() => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const completed = activeStrokeRef.current;
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
    setStrokes((prev) => [...prev, completed]);
  }, []);

  const handleUndo = useCallback(() => {
    setStrokes((prev) => prev.slice(0, -1));
  }, []);

  const handleClearStrokes = useCallback(() => {
    setStrokes([]);
  }, []);

  const buildMergedScreenshotDataUrl = useCallback(async (): Promise<string> => {
    if (!screenshot || !screenshot.dataUrl) return '';
    const baseImg = new Image();
    const loaded = await new Promise<boolean>((resolve) => {
      baseImg.onload = () => resolve(true);
      baseImg.onerror = () => resolve(false);
      baseImg.src = screenshot.dataUrl;
    });
    if (!loaded) return screenshot.dataUrl;

    const merged = document.createElement('canvas');
    merged.width = screenshot.width;
    merged.height = screenshot.height;
    const mctx = merged.getContext('2d', { willReadFrequently: true });
    if (!mctx) return screenshot.dataUrl;

    mctx.drawImage(baseImg, 0, 0, merged.width, merged.height);
    if (annotationCanvasRef.current) {
      mctx.drawImage(annotationCanvasRef.current, 0, 0, merged.width, merged.height);
    }
    return merged.toDataURL('image/png');
  }, [screenshot]);

  const startVoiceRecording = useCallback(async () => {
    setVoiceStatus('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVoiceStatus('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredMime = pickSupportedAudioMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      const actualMime = recorder.mimeType || preferredMime || 'audio/webm';

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: actualMime });
        if (blob.size > 0) {
          try {
            const dataUrl = await blobToDataUrl(blob);
            setAudioDataUrl(dataUrl);
            setAudioMimeType(actualMime);
          } catch {
            setVoiceStatus('Could not encode recorded voice clip.');
          }
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev + 1 >= MAX_RECORD_SECONDS) {
            stopRecordingInternal();
            return MAX_RECORD_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);

      // Parallel Web Speech API live transcription when available
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = 'en-US';
          let finalAccum = transcript ? `${transcript.trim()} ` : '';
          rec.onresult = (ev) => {
            let interim = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const res = ev.results[i];
              const chunk = res[0]?.transcript ?? '';
              if (res.isFinal) {
                finalAccum += `${chunk} `;
              } else {
                interim += chunk;
              }
            }
            setTranscript(`${finalAccum}${interim}`.trim());
          };
          rec.onerror = () => {
            // Silently ignore speech recognition errors; audio recording still works
          };
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // Ignore SpeechRecognition init issues
        }
      }
    } catch {
      setVoiceStatus('Microphone permission denied or unavailable.');
    }
  }, [stopRecordingInternal, transcript]);

  const handleToggleVoice = useCallback(() => {
    if (isRecording) {
      stopRecordingInternal();
    } else {
      void startVoiceRecording();
    }
  }, [isRecording, startVoiceRecording, stopRecordingInternal]);

  const handleClearAudio = useCallback(() => {
    setAudioDataUrl(null);
    setAudioMimeType(null);
    setRecordSeconds(0);
    setVoiceStatus('');
  }, []);

  const handleSaveOpsUrl = useCallback(() => {
    const saved = telemetry.setOpsEndpoint(opsInput);
    setOpsEndpoint(saved);
    setOpsInput(saved);
    if (!opsInput.trim()) {
      setSubmitError('');
    } else if (!saved) {
      setSubmitError('Enter a valid http:// or https:// Ops server URL.');
    } else {
      setSubmitError('');
      setShowOpsDrawer(false);
    }
  }, [opsInput]);

  const hasContent =
    Boolean(text.trim()) ||
    Boolean(transcript.trim()) ||
    Boolean(audioDataUrl) ||
    strokes.length > 0;

  const buildLocalPayload = useCallback(
    (mergedPng: string) => {
      const identity = telemetry.getIdentity();
      const tCtx = telemetry.getContext();
      return {
        app,
        anonUserId: identity.anonUserId,
        sessionId: identity.sessionId,
        text: text.trim(),
        transcript: transcript.trim(),
        category,
        screenshotDataUrl: mergedPng,
        audioDataUrl,
        audioMimeType,
        context: {
          stage: context.stage,
          screen: context.screen || tCtx.screen,
          bookId: context.bookId ?? tCtx.bookId ?? null,
          chapter: context.chapter ?? tCtx.chapter ?? null,
          verse: context.verse ?? tCtx.verse ?? null,
          sourceId: context.sourceId ?? tCtx.sourceId ?? null,
          journeyStep: context.journeyStep ?? tCtx.journeyStep ?? null,
          url: typeof window !== 'undefined' ? window.location.href : '',
          viewport: {
            w: typeof window !== 'undefined' ? window.innerWidth : 390,
            h: typeof window !== 'undefined' ? window.innerHeight : 844,
          },
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
        },
      };
    },
    [app, audioDataUrl, audioMimeType, category, context, text, transcript],
  );

  const handleDownloadPng = useCallback(async () => {
    const mergedPng = await buildMergedScreenshotDataUrl();
    if (!mergedPng) return;
    const link = document.createElement('a');
    link.href = mergedPng;
    link.download = `sources-bible-${app}-feedback-${Date.now()}.png`;
    link.click();
  }, [app, buildMergedScreenshotDataUrl]);

  const handleDownloadBundle = useCallback(async () => {
    const mergedPng = await buildMergedScreenshotDataUrl();
    const payload = buildLocalPayload(mergedPng);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sources-bible-${app}-feedback-${Date.now()}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [app, buildLocalPayload, buildMergedScreenshotDataUrl]);

  const handleCopySummary = useCallback(async () => {
    const summaryLines = [
      `[${app.toUpperCase()} · ${category}] ${contextSummary}`,
      text.trim() ? `Note: ${text.trim()}` : '',
      transcript.trim() ? `Transcript: ${transcript.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(summaryLines);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }, [app, category, contextSummary, text, transcript]);

  const handleSubmit = useCallback(async () => {
    if (!hasContent || submitting) return;
    if (isRecording) {
      stopRecordingInternal();
    }

    const activeOps = telemetry.getOpsEndpoint();
    if (!activeOps) {
      setShowOpsDrawer(true);
      setSubmitError(
        'No Ops server URL configured yet — paste one above or download your annotated bundle below.',
      );
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      const mergedPng = await buildMergedScreenshotDataUrl();
      const payload = buildLocalPayload(mergedPng);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const authToken = getStoredAuthToken();
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch(`${activeOps}/api/feedback`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`Ops server returned HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        status?: string;
        decision?: string;
        triage?: { decision?: string; title?: string; summary?: string };
        issueUrl?: string;
        message?: string;
        item?: {
          status?: string;
          decision?: string;
          summary?: string;
          githubIssueUrl?: string;
          triage?: { decision?: string; title?: string; summary?: string };
        };
      };

      void trackEngagementEvent('submit_feedback', {
        app,
        category,
        stage: context.stage,
        screen: context.screen,
        bookId: context.bookId ?? null,
      });

      const item = data.item;
      const status = item?.status ?? data.status;
      const decision =
        item?.decision ?? item?.triage?.decision ?? data.triage?.decision ?? data.decision;
      const isAutoActed = status === 'auto_acted' || decision === 'NO_BRAINER';
      setTriageResult({
        statusText: isAutoActed
          ? 'Auto-queued for immediate action'
          : 'Sent to your decision queue',
        detailText:
          item?.summary ||
          item?.triage?.summary ||
          data.triage?.summary ||
          data.message ||
          (isAutoActed
            ? 'Triage listener classified this as a clear low-risk fix and dispatched it.'
            : 'Saved with your annotated screenshot & context for review on the Ops dashboard.'),
        issueUrl: item?.githubIssueUrl || data.issueUrl,
      });

      setText('');
      setTranscript('');
      setAudioDataUrl(null);
      setAudioMimeType(null);
      setStrokes([]);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? `${err.message}. You can still download the annotated bundle below.`
          : 'Could not reach Ops server. You can download the annotated bundle below.',
      );
    } finally {
      setSubmitting(false);
    }
  }, [
    app,
    buildLocalPayload,
    buildMergedScreenshotDataUrl,
    category,
    context.bookId,
    context.screen,
    context.stage,
    hasContent,
    isRecording,
    stopRecordingInternal,
    submitting,
  ]);

  return (
    <>
      {!isOpen && !hideTrigger && (
        <button
          type="button"
          className={`fb-trigger-btn${isCapturing ? ' fb-trigger-btn--busy' : ''}`}
          data-testid="feedback-open-btn"
          data-feedback-ignore="true"
          data-pos={triggerPosition || context.screen || context.stage || 'landing'}
          onClick={requestOpenComposer}
          aria-label="Send annotated feedback"
          title="Report issue or send feedback"
        >
          <MessageSquarePlus size={16} />
        </button>
      )}

      {isOpen &&
        createPortal(
          <div
            className="fb-backdrop"
            data-feedback-ignore="true"
            role="dialog"
            aria-modal="true"
            aria-label="Annotated Feedback Studio"
            onClick={handleCloseComposer}
          >
            <div className="fb-panel" onClick={(e) => e.stopPropagation()}>
              <div className="fb-header">
                <div className="fb-title-group">
                  <h2 className="fb-title">Send Feedback</h2>
                  <div className="fb-context-line">{contextSummary}</div>
                </div>
                <div className="fb-header-actions">
                  <button
                    type="button"
                    className={`fb-icon-btn${showOpsDrawer ? ' fb-icon-btn--active' : ''}`}
                    onClick={() => setShowOpsDrawer((v) => !v)}
                    aria-label="Configure Ops server URL"
                    title="Ops server URL settings"
                  >
                    <Settings size={14} />
                  </button>
                  <button
                    type="button"
                    className="fb-icon-btn"
                    onClick={handleCloseComposer}
                    aria-label="Close feedback studio"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              <div className="fb-body">
                {showOpsDrawer && (
                  <div className="fb-ops-drawer" data-testid="feedback-ops-drawer">
                    <input
                      type="url"
                      className="fb-ops-input"
                      value={opsInput}
                      onChange={(e) => setOpsInput(e.target.value)}
                      placeholder="https://your-ops-server.onrender.com"
                      aria-label="Ops server endpoint URL"
                    />
                    <button type="button" className="fb-ops-save-btn" onClick={handleSaveOpsUrl}>
                      {opsInput.trim() ? 'Save URL' : 'Clear'}
                    </button>
                  </div>
                )}

                {triageResult ? (
                  <div className="fb-result-card" data-testid="feedback-submit-result">
                    <div className="fb-result-title">
                      <CheckCircle2 size={16} />
                      <span>{triageResult.statusText}</span>
                    </div>
                    <div className="fb-result-sub">{triageResult.detailText}</div>
                    {triageResult.issueUrl && (
                      <a
                        href={triageResult.issueUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="fb-result-link"
                      >
                        View tracking issue <ExternalLink size={11} style={{ display: 'inline' }} />
                      </a>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                      <button
                        type="button"
                        className="fb-ops-save-btn"
                        onClick={handleCloseComposer}
                      >
                        Done
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {screenshot && screenshot.dataUrl && (
                      <div className="fb-canvas-section">
                        <div className="fb-toolbar">
                          <div className="fb-ink-group" role="group" aria-label="Annotation ink color">
                            {INK_COLORS.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                className={`fb-ink-btn${inkColor === c.hex ? ' fb-ink-btn--active' : ''}`}
                                data-testid={`feedback-color-${c.id}`}
                                onClick={() => setInkColor(c.hex)}
                                aria-label={`${c.label} ink`}
                                title={`${c.label} ink`}
                              >
                                <span
                                  className="fb-ink-swatch"
                                  style={{ backgroundColor: c.hex }}
                                />
                              </button>
                            ))}
                            <span className="fb-draw-hint">Circle or draw on screen</span>
                          </div>

                          <div className="fb-canvas-actions">
                            <button
                              type="button"
                              className="fb-mini-btn"
                              data-testid="feedback-undo-btn"
                              onClick={handleUndo}
                              disabled={strokes.length === 0}
                            >
                              <Undo2 size={12} />
                              <span>Undo</span>
                            </button>
                            <button
                              type="button"
                              className="fb-mini-btn"
                              data-testid="feedback-clear-btn"
                              onClick={handleClearStrokes}
                              disabled={strokes.length === 0}
                            >
                              <Trash2 size={12} />
                              <span>Clear</span>
                            </button>
                          </div>
                        </div>

                        <div className="fb-canvas-frame">
                          <div className="fb-canvas-stack">
                            <img
                              src={screenshot.dataUrl}
                              alt="Captured app screen"
                              className="fb-screenshot-img"
                            />
                            <canvas
                              ref={annotationCanvasRef}
                              width={screenshot.width}
                              height={screenshot.height}
                              className="fb-annotation-canvas"
                              data-testid="feedback-annotation-canvas"
                              onPointerDown={handleCanvasPointerDown}
                              onPointerMove={handleCanvasPointerMove}
                              onPointerUp={finishActiveStroke}
                              onPointerCancel={finishActiveStroke}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="fb-cats-row" role="group" aria-label="Feedback category">
                      {CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          className={`fb-cat-pill${category === cat ? ' fb-cat-pill--active' : ''}`}
                          data-testid={`feedback-cat-${cat.toLowerCase()}`}
                          onClick={() => setCategory(cat)}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>

                    <div className="fb-voice-row">
                      <button
                        type="button"
                        className={`fb-voice-btn${isRecording ? ' fb-voice-btn--recording' : ''}`}
                        data-testid="feedback-voice-btn"
                        onClick={handleToggleVoice}
                      >
                        {isRecording ? (
                          <>
                            <span className="fb-voice-dot" aria-hidden="true" />
                            <Square size={12} />
                            <span>Stop · {formatTimer(recordSeconds)}</span>
                          </>
                        ) : (
                          <>
                            <Mic size={13} />
                            <span>{audioDataUrl ? 'Re-record Voice' : 'Record Voice Note'}</span>
                          </>
                        )}
                      </button>

                      {audioDataUrl && !isRecording && (
                        <div className="fb-audio-preview">
                          <audio controls src={audioDataUrl} className="fb-audio-el" />
                          <button
                            type="button"
                            className="fb-mini-btn"
                            onClick={handleClearAudio}
                            aria-label="Remove voice note"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      )}
                    </div>

                    {voiceStatus && <div className="fb-status-msg">{voiceStatus}</div>}

                    {transcript && (
                      <div className="fb-transcript-box">
                        <strong>Transcript:</strong> {transcript}
                      </div>
                    )}

                    <textarea
                      className="fb-textarea"
                      data-testid="feedback-text-input"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="What happened or what would make this better?"
                    />

                    {submitError && (
                      <div className="fb-status-msg fb-status-msg--error">{submitError}</div>
                    )}

                    <div className="fb-footer">
                      <div className="fb-fallback-actions">
                        <button
                          type="button"
                          className="fb-mini-btn"
                          onClick={() => void handleDownloadPng()}
                          title="Download annotated screenshot PNG"
                        >
                          <Download size={12} />
                          <span>PNG</span>
                        </button>
                        {!opsEndpoint && (
                          <button
                            type="button"
                            className="fb-mini-btn"
                            onClick={() => void handleDownloadBundle()}
                            title="Download feedback JSON bundle"
                          >
                            <Download size={12} />
                            <span>JSON</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="fb-mini-btn"
                          onClick={() => void handleCopySummary()}
                          title="Copy feedback summary"
                        >
                          <Copy size={12} />
                          <span>{copiedSummary ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        className="fb-submit-btn"
                        data-testid="feedback-submit-btn"
                        disabled={!hasContent || submitting}
                        onClick={() => void handleSubmit()}
                      >
                        <Send size={13} />
                        <span>{submitting ? 'Sending...' : 'Send Feedback'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>,
          getModalPortalRoot(),
        )}
    </>
  );
}

export default FeedbackComposer;
