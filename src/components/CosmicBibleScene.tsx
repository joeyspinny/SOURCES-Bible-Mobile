import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BookOpen, ChevronUp, X } from 'lucide-react';
import type { BookAnalysis, ManuscriptTradition } from '../types/bible';
import type { CosmicStage } from '../types/mobile';
import { TRADITION_META } from '../constants/traditions';
import { MANUSCRIPTS_BY_ID } from '../data/sharedData';
import { getBookHologram, buildScopedHologramSvgString } from '../data/holograms';
import { INTERMEDIARY_SOURCES } from '../data/intermediarySources';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { assetUrl } from '../utils/assetUrl';
import {
  buildIntermediaryArtifactMesh,
  type IntermediaryArtifactNode3D,
} from '../scene/intermediaryArtifacts3d';
import '../styles/cosmicScene.css';

export interface CosmicBibleSceneProps {
  stage: CosmicStage;
  books: BookAnalysis[];
  selectedBookId: string | null;
  onChangeStage: (stage: CosmicStage) => void;
  onSelectBook: (bookId: string | null) => void;
  onOpenBookOverview: (bookId: string) => void;
  onInspectTradition?: (tradition: ManuscriptTradition) => void;
  activeIntermediarySourceId?: string | null;
  onOpenSourcesList?: () => void;
}

interface ProjectedAbbrMeta {
  id: string;
  abbr: string;
  name: string;
  color: string;
}

interface ProjectedBeaconPillMeta {
  tradition: ManuscriptTradition;
  label: string;
  shortLabel: string;
  color: string;
  percentage: number | null;
  isSecondary: boolean;
  isFilterActive: boolean;
  bookCount: number;
}

interface TraditionBeaconDef {
  tradition: ManuscriptTradition;
  label: string;
  shortLabel: string;
  era: string;
}

const TRADITION_BEACONS: TraditionBeaconDef[] = [
  { tradition: 'pre_dss_hebrew', label: 'Pre-DSS Hebrew', shortLabel: 'Pre-DSS', era: 'c. 600–150 BCE' },
  { tradition: 'dead_sea_scrolls', label: 'Dead Sea Scrolls', shortLabel: 'DSS', era: '3rd c. BCE–1st c. CE' },
  { tradition: 'samaritan_pentateuch', label: 'Samaritan Pentateuch', shortLabel: 'SP', era: 'Paleo-Hebrew' },
  { tradition: 'septuagint', label: 'Septuagint (LXX)', shortLabel: 'LXX', era: '3rd c. BCE–4th c. CE' },
  { tradition: 'masoretic', label: 'Masoretic Text', shortLabel: 'MT', era: '9th–11th c. CE' },
  { tradition: 'syriac_peshitta', label: 'Syriac Peshitta', shortLabel: 'Syriac', era: '464 CE–7th c.' },
  { tradition: 'latin_vulgate', label: 'Latin Vulgate', shortLabel: 'Vulgate', era: '4th–8th c. CE' },
  { tradition: 'nt_papyri', label: 'Early NT Papyri', shortLabel: 'Papyri', era: '2nd–4th c. CE' },
  { tradition: 'alexandrian_uncials', label: 'Alexandrian Uncials', shortLabel: 'Uncials', era: '4th–5th c. CE' },
  { tradition: 'byzantine_western', label: 'Byzantine & Western', shortLabel: 'Byz/West', era: '5th–15th c. CE' },
];

const TRADITION_BEACON_SET = new Set<ManuscriptTradition>(
  TRADITION_BEACONS.map((b) => b.tradition)
);

interface BookSourceConnection {
  tradition: ManuscriptTradition;
  weight: number;
  percentage: number | null;
  isSecondary: boolean;
}

function getCosmicTraditionHex(
  tradition: ManuscriptTradition | 'editorial_assumption' | 'translation'
): string {
  const baseHex = TRADITION_META[tradition]?.color ?? '#D4AF63';
  const base = new THREE.Color(baseHex);
  const liftTarget =
    tradition === 'masoretic'
      ? new THREE.Color('#6BB8EC')
      : tradition === 'alexandrian_uncials'
        ? new THREE.Color('#E07898')
        : tradition === 'byzantine_western'
          ? new THREE.Color('#9AAEC8')
          : tradition === 'latin_vulgate'
            ? new THREE.Color('#8FA2E8')
            : tradition === 'syriac_peshitta'
              ? new THREE.Color('#E28AB8')
              : tradition === 'septuagint'
                ? new THREE.Color('#74C686')
                : tradition === 'samaritan_pentateuch'
                  ? new THREE.Color('#D6BE74')
                  : tradition === 'pre_dss_hebrew'
                    ? new THREE.Color('#E88C54')
                    : tradition === 'dead_sea_scrolls'
                      ? new THREE.Color('#F29A52')
                      : tradition === 'nt_papyri'
                        ? new THREE.Color('#F6C85F')
                        : new THREE.Color('#F27868');
  return `#${base.lerp(liftTarget, 0.42).getHexString()}`;
}

function formatBasisPct(pct: number): string {
  if (pct > 0 && pct < 1) return '<1%';
  return `${Math.round(pct)}%`;
}

function getBookSourceConnections(book: BookAnalysis): BookSourceConnection[] {
  const connections: BookSourceConnection[] = [];
  const seen = new Set<ManuscriptTradition>();

  for (const item of book.sourcePercentages ?? []) {
    if (
      item.tradition !== 'editorial_assumption' &&
      item.percentage > 0 &&
      TRADITION_BEACON_SET.has(item.tradition)
    ) {
      connections.push({
        tradition: item.tradition,
        weight: item.percentage,
        percentage: item.percentage,
        isSecondary: false,
      });
      seen.add(item.tradition);
    }
  }

  for (const cov of book.witnessCoveragePercentages ?? []) {
    if (
      cov.percentage > 0 &&
      !seen.has(cov.tradition) &&
      TRADITION_BEACON_SET.has(cov.tradition)
    ) {
      connections.push({
        tradition: cov.tradition,
        weight: cov.percentage * 0.4,
        percentage: null,
        isSecondary: true,
      });
      seen.add(cov.tradition);
    }
  }

  if (!seen.has('pre_dss_hebrew')) {
    const hasPreDss = (book.manuscriptIds ?? []).some(
      (id) =>
        id === 'ketef-hinnom' ||
        id === 'nash-papyrus' ||
        MANUSCRIPTS_BY_ID.get(id)?.tradition === 'pre_dss_hebrew'
    );
    if (hasPreDss) {
      connections.push({
        tradition: 'pre_dss_hebrew',
        weight: 28,
        percentage: null,
        isSecondary: true,
      });
      seen.add('pre_dss_hebrew');
    }
  }

  return connections;
}

function getBookTraditionConnection(
  book: BookAnalysis,
  tradition: ManuscriptTradition
): { connected: boolean; weight: number; percentage: number | null; isSecondary: boolean } {
  const sourceItem = book.sourcePercentages?.find(
    (s) => s.tradition === tradition && s.percentage > 0
  );
  if (sourceItem) {
    return {
      connected: true,
      weight: sourceItem.percentage,
      percentage: sourceItem.percentage,
      isSecondary: false,
    };
  }
  const witnessItem = book.witnessCoveragePercentages?.find(
    (w) => w.tradition === tradition && w.percentage > 0
  );
  if (witnessItem) {
    return {
      connected: true,
      weight: witnessItem.percentage * 0.4,
      percentage: null,
      isSecondary: true,
    };
  }
  if (
    tradition === 'pre_dss_hebrew' &&
    (book.manuscriptIds ?? []).some(
      (id) =>
        id === 'ketef-hinnom' ||
        id === 'nash-papyrus' ||
        MANUSCRIPTS_BY_ID.get(id)?.tradition === 'pre_dss_hebrew'
    )
  ) {
    return { connected: true, weight: 28, percentage: null, isSecondary: true };
  }
  return { connected: false, weight: 0, percentage: null, isSecondary: false };
}

type ScrollArchetype = 'slender' | 'classic' | 'great';

const SCROLL_ARCHETYPE_URLS: Record<ScrollArchetype, string> = {
  slender: '/models/scroll_slender.glb',
  classic: '/models/scroll_classic.glb',
  great: '/models/scroll_great.glb',
};

const SCROLL_ARCHETYPE_BASE_WIDTH: Record<ScrollArchetype, number> = {
  slender: 0.235,
  classic: 0.355,
  great: 0.395,
};

function getScrollArchetype(book: BookAnalysis): ScrollArchetype {
  // Old Testament (Hebrew / Aramaic): Torah-style twin spoked wooden disc rollers (Atzei Chaim)
  if (book.testament === 'OT') return 'great';
  // New Testament (Koine Greek): clean Greco-Roman turned umbilicus rods (slender for <= 4 ch letters, classic otherwise), zero disc wheels
  return book.chapterCount <= 4 ? 'slender' : 'classic';
}

type ScreenRotationDeg = 0 | 90 | 180 | 270;

function getActiveScreenRotation(): ScreenRotationDeg {
  if (typeof document === 'undefined') return 0;
  const raw = Number(document.documentElement.dataset.screenRotation || 0);
  if (raw === 90 || raw === 180 || raw === 270) return raw;
  return 0;
}

function toRotatedDelta(
  dx: number,
  dy: number,
  deg: ScreenRotationDeg
): { dx: number; dy: number } {
  if (deg === 90) return { dx: dy, dy: -dx };
  if (deg === 180) return { dx: -dx, dy: -dy };
  if (deg === 270) return { dx: -dy, dy: dx };
  return { dx, dy };
}

function clientPointToNormalizedLocal(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  deg: ScreenRotationDeg
): { u: number; v: number } {
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const sx = clientX - cx;
  const sy = clientY - cy;
  const { dx: lx, dy: ly } = toRotatedDelta(sx, sy, deg);
  const localW = deg === 90 || deg === 270 ? rect.height : rect.width;
  const localH = deg === 90 || deg === 270 ? rect.width : rect.height;
  return {
    u: lx / Math.max(1, localW) + 0.5,
    v: ly / Math.max(1, localH) + 0.5,
  };
}

interface BookNode3D {
  book: BookAnalysis;
  index: number;
  archetype: ScrollArchetype;
  group: THREE.Group;
  fallbackGroup: THREE.Group;
  glbContainer: THREE.Group;
  hitMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
  fallbackMaterials: THREE.MeshStandardMaterial[];
  parchmentFallbackMat: THREE.MeshStandardMaterial;
  waistFallbackMat: THREE.MeshStandardMaterial;
  glbMaterials: THREE.MeshStandardMaterial[];
  glbMaterialEntries: Array<{
    mat: THREE.MeshStandardMaterial;
    role: 'parchment' | 'wood' | 'brass' | 'cord' | 'seal';
    baseEmissive: THREE.Color;
    baseEmissiveIntensity: number;
  }>;
  cordSealMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    baseEmissive: THREE.Color;
  }>;
  haloMat: THREE.MeshBasicMaterial;
  scrollWidth: number;
  scrollHeight: number;
  xzScale: number;
  yScale: number;
  topTipLocalY: number;
  bottomTipLocalY: number;
  lineX: number;
  lineY: number;
  lineZ: number;
  currentPos: THREE.Vector3;
  traditionColor: THREE.Color;
  accentColor: THREE.Color;
  phase: number;
  usingGlb: boolean;
}

// ============================================================================
// Pure deterministic helpers & tradition accent palette
// ============================================================================

function getBookPrimaryTradition(book: BookAnalysis): ManuscriptTradition | undefined {
  const source = book.sourcePercentages?.find(
    (s) => s.tradition !== 'editorial_assumption' && s.percentage > 0
  );
  if (source && source.tradition !== 'editorial_assumption') {
    return source.tradition;
  }
  return book.witnessCoveragePercentages?.[0]?.tradition;
}

function getBookAccentHex(book: BookAnalysis): string {
  const tradition = getBookPrimaryTradition(book);
  if (!tradition) return '#D4AF63';
  return getCosmicTraditionHex(tradition);
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ============================================================================
// Procedural Canvas Textures (Stars, Pebbled Leather, Gold Foil, Gilded Pages)
// ============================================================================

function createStarSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.18, 'rgba(255, 252, 244, 0.92)');
    grad.addColorStop(0.42, 'rgba(220, 234, 255, 0.34)');
    grad.addColorStop(0.75, 'rgba(180, 205, 255, 0.08)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface LeatherTextureBundle {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  spineMap: THREE.CanvasTexture;
  coverBumpMap: THREE.CanvasTexture;
  coverRoughnessMap: THREE.CanvasTexture;
  spineBumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

function drawPebbledLeatherBase(
  colorCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number
) {
  const rand = seededRand(seed);

  // Rich espresso-oxblood base gradient
  const baseGrad = colorCtx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, '#2a120f');
  baseGrad.addColorStop(0.45, '#391813');
  baseGrad.addColorStop(1, '#210d0b');
  colorCtx.fillStyle = baseGrad;
  colorCtx.fillRect(0, 0, w, h);

  bumpCtx.fillStyle = '#383838';
  bumpCtx.fillRect(0, 0, w, h);

  roughCtx.fillStyle = '#c8c8c8'; // ~0.78 roughness base
  roughCtx.fillRect(0, 0, w, h);

  // Pebbled leather grain cells
  const step = 9;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const cx = x + (rand() - 0.5) * 4.8 + step * 0.5;
      const cy = y + (rand() - 0.5) * 4.8 + step * 0.5;
      const rx = 2.8 + rand() * 2.5;
      const ry = 2.4 + rand() * 2.5;
      const rot = rand() * Math.PI;
      const tone = rand();

      // Subtle oxblood/espresso pebble highlight
      colorCtx.save();
      colorCtx.translate(cx, cy);
      colorCtx.rotate(rot);
      colorCtx.beginPath();
      colorCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      colorCtx.fillStyle =
        tone > 0.65
          ? 'rgba(84, 34, 24, 0.42)'
          : tone > 0.3
            ? 'rgba(58, 22, 16, 0.38)'
            : 'rgba(24, 9, 8, 0.48)';
      colorCtx.fill();
      colorCtx.strokeStyle = 'rgba(14, 5, 4, 0.5)';
      colorCtx.lineWidth = 0.8;
      colorCtx.stroke();
      colorCtx.restore();

      // Bump pebble dome
      bumpCtx.save();
      bumpCtx.translate(cx, cy);
      bumpCtx.rotate(rot);
      const bGrad = bumpCtx.createRadialGradient(0, 0, 0.3, 0, 0, Math.max(rx, ry));
      const peak = Math.floor(155 + tone * 75);
      bGrad.addColorStop(0, `rgb(${peak},${peak},${peak})`);
      bGrad.addColorStop(0.75, 'rgb(115,115,115)');
      bGrad.addColorStop(1, 'rgb(42,42,42)');
      bumpCtx.fillStyle = bGrad;
      bumpCtx.beginPath();
      bumpCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bumpCtx.fill();
      bumpCtx.restore();

      // Satin pebble crown roughness (slightly smoother on crowns, rougher in creases)
      roughCtx.save();
      roughCtx.translate(cx, cy);
      roughCtx.rotate(rot);
      const rVal = Math.floor(155 + (1 - tone) * 45);
      roughCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      roughCtx.beginPath();
      roughCtx.ellipse(0, 0, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
      roughCtx.fill();
      roughCtx.restore();
    }
  }

  // Subtle edge burnishing vignette
  const vignette = colorCtx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    w * 0.25,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.72
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(10,3,3,0.45)');
  colorCtx.fillStyle = vignette;
  colorCtx.fillRect(0, 0, w, h);
}

function drawGoldFoilEmbossing(
  colorCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  includeFrontMedallion: boolean
) {
  const goldGrad = colorCtx.createLinearGradient(0, 0, w, h);
  goldGrad.addColorStop(0, '#c89e47');
  goldGrad.addColorStop(0.35, '#ebd082');
  goldGrad.addColorStop(0.65, '#d4af63');
  goldGrad.addColorStop(1, '#b68934');

  const pad1 = 30;
  const pad2 = 42;

  const strokeGoldLine = (
    drawPath: (ctx: CanvasRenderingContext2D) => void,
    lineWidth: number,
    colorOnly = false
  ) => {
    colorCtx.save();
    colorCtx.strokeStyle = colorOnly ? 'rgba(212, 175, 99, 0.28)' : goldGrad;
    colorCtx.lineWidth = lineWidth;
    colorCtx.beginPath();
    drawPath(colorCtx);
    colorCtx.stroke();
    colorCtx.restore();

    bumpCtx.save();
    bumpCtx.strokeStyle = 'rgb(28, 28, 28)'; // debossed groove
    bumpCtx.lineWidth = lineWidth + 2.2;
    bumpCtx.beginPath();
    drawPath(bumpCtx);
    bumpCtx.stroke();
    bumpCtx.restore();

    if (!colorOnly) {
      roughCtx.save();
      roughCtx.strokeStyle = 'rgb(58, 58, 58)'; // glossy metallic gold foil
      roughCtx.lineWidth = lineWidth + 1;
      roughCtx.beginPath();
      drawPath(roughCtx);
      roughCtx.stroke();
      roughCtx.restore();
    }
  };

  // Outer & inner double gold-foil cover rules
  strokeGoldLine((ctx) => ctx.rect(pad1, pad1, w - pad1 * 2, h - pad1 * 2), 3.4);
  strokeGoldLine((ctx) => ctx.rect(pad2, pad2, w - pad2 * 2, h - pad2 * 2), 1.6);

  // Corner fleurons / sacred geometric corner brackets
  const corners: Array<[number, number, number, number]> = [
    [pad2, pad2, 1, 1],
    [w - pad2, pad2, -1, 1],
    [pad2, h - pad2, 1, -1],
    [w - pad2, h - pad2, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    strokeGoldLine((ctx) => {
      ctx.moveTo(cx + sx * 4, cy + sy * 28);
      ctx.quadraticCurveTo(cx + sx * 8, cy + sy * 8, cx + sx * 28, cy + sy * 4);
      ctx.moveTo(cx + sx * 10, cy + sy * 18);
      ctx.arc(cx + sx * 14, cy + sy * 14, 4, 0, Math.PI * 2);
    }, 1.8);
  }

  if (includeFrontMedallion) {
    const mx = w * 0.5;
    const my = h * 0.43;

    // Sacred lozenge / cross medallion
    strokeGoldLine((ctx) => {
      ctx.arc(mx, my, 52, 0, Math.PI * 2);
    }, 2.2);
    strokeGoldLine((ctx) => {
      ctx.arc(mx, my, 42, 0, Math.PI * 2);
    }, 1.2);
    strokeGoldLine((ctx) => {
      // Latin cross inside medallion
      ctx.moveTo(mx, my - 30);
      ctx.lineTo(mx, my + 32);
      ctx.moveTo(mx - 20, my - 8);
      ctx.lineTo(mx + 20, my - 8);
    }, 3.6);

    // Subtle embossed title plate below medallion
    colorCtx.save();
    colorCtx.fillStyle = goldGrad;
    colorCtx.font = '600 22px Georgia, serif';
    colorCtx.textAlign = 'center';
    colorCtx.fillText('HOLY BIBLE', mx, my + 96);
    colorCtx.font = '500 11px Georgia, serif';
    colorCtx.fillStyle = 'rgba(229, 198, 126, 0.78)';
    colorCtx.fillText('LXVI BOOKS', mx, my + 120);
    colorCtx.restore();

    bumpCtx.save();
    bumpCtx.fillStyle = 'rgb(26,26,26)';
    bumpCtx.font = '600 22px Georgia, serif';
    bumpCtx.textAlign = 'center';
    bumpCtx.fillText('HOLY BIBLE', mx, my + 96);
    bumpCtx.restore();

    roughCtx.save();
    roughCtx.fillStyle = 'rgb(56,56,56)';
    roughCtx.font = '600 22px Georgia, serif';
    roughCtx.textAlign = 'center';
    roughCtx.fillText('HOLY BIBLE', mx, my + 96);
    roughCtx.restore();
  }
}

function createLeatherTextures(): LeatherTextureBundle {
  const w = 512;
  const h = 768;

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = w;
  frontCanvas.height = h;
  const frontCtx = frontCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bumpCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const roughCtx = roughCanvas.getContext('2d')!;

  drawPebbledLeatherBase(frontCtx, bumpCtx, roughCtx, w, h, 7713);

  // Copy clean pebbled base for back cover before adding front medallion
  const backCanvas = document.createElement('canvas');
  backCanvas.width = w;
  backCanvas.height = h;
  const backCtx = backCanvas.getContext('2d')!;
  backCtx.drawImage(frontCanvas, 0, 0);

  const backBumpDummy = document.createElement('canvas');
  backBumpDummy.width = w;
  backBumpDummy.height = h;
  const backRoughDummy = document.createElement('canvas');
  backRoughDummy.width = w;
  backRoughDummy.height = h;
  drawGoldFoilEmbossing(
    backCtx,
    backBumpDummy.getContext('2d')!,
    backRoughDummy.getContext('2d')!,
    w,
    h,
    false
  );

  // Emboss front cover with medallion
  drawGoldFoilEmbossing(frontCtx, bumpCtx, roughCtx, w, h, true);

  // Spine texture (256 x 768)
  const sw = 256;
  const spineCanvas = document.createElement('canvas');
  spineCanvas.width = sw;
  spineCanvas.height = h;
  const spineCtx = spineCanvas.getContext('2d')!;

  const spineBumpCanvas = document.createElement('canvas');
  spineBumpCanvas.width = sw;
  spineBumpCanvas.height = h;
  const spineBumpCtx = spineBumpCanvas.getContext('2d')!;

  const spineRoughDummy = document.createElement('canvas');
  spineRoughDummy.width = sw;
  spineRoughDummy.height = h;
  drawPebbledLeatherBase(
    spineCtx,
    spineBumpCtx,
    spineRoughDummy.getContext('2d')!,
    sw,
    h,
    9917
  );

  // Minimal gold-foil spine ornaments between the 5 raised ribs
  const ornamentYs = [h * 0.25, h * 0.42, h * 0.58, h * 0.75];
  spineCtx.strokeStyle = '#d4af63';
  spineCtx.fillStyle = '#e5c67e';
  for (let i = 0; i < ornamentYs.length; i++) {
    const oy = ornamentYs[i];
    if (i === 0) {
      spineCtx.font = '600 18px Georgia, serif';
      spineCtx.textAlign = 'center';
      spineCtx.fillText('BIBLIA', sw * 0.5, oy + 6);
    } else {
      spineCtx.lineWidth = 1.8;
      spineCtx.beginPath();
      spineCtx.moveTo(sw * 0.5, oy - 12);
      spineCtx.lineTo(sw * 0.5 + 12, oy);
      spineCtx.lineTo(sw * 0.5, oy + 12);
      spineCtx.lineTo(sw * 0.5 - 12, oy);
      spineCtx.closePath();
      spineCtx.stroke();
    }
  }

  const frontMap = new THREE.CanvasTexture(frontCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = 4;

  const backMap = new THREE.CanvasTexture(backCanvas);
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = 4;

  const spineMap = new THREE.CanvasTexture(spineCanvas);
  spineMap.colorSpace = THREE.SRGBColorSpace;
  spineMap.anisotropy = 4;

  const coverBumpMap = new THREE.CanvasTexture(bumpCanvas);
  const coverRoughnessMap = new THREE.CanvasTexture(roughCanvas);
  const spineBumpMap = new THREE.CanvasTexture(spineBumpCanvas);

  return {
    frontMap,
    backMap,
    spineMap,
    coverBumpMap,
    coverRoughnessMap,
    spineBumpMap,
    dispose: () => {
      frontMap.dispose();
      backMap.dispose();
      spineMap.dispose();
      coverBumpMap.dispose();
      coverRoughnessMap.dispose();
      spineBumpMap.dispose();
    },
  };
}

function createGildedPagesTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 256;
  const h = 512;
  const rand = seededRand(4409);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#d4af63';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, w, h);

  // Fine horizontal page striations across gilded edge
  for (let y = 0; y < h; y += 2) {
    const t = rand();
    ctx.fillStyle =
      t > 0.65
        ? 'rgba(244, 217, 146, 0.85)'
        : t > 0.3
          ? 'rgba(202, 158, 66, 0.78)'
          : 'rgba(155, 114, 38, 0.72)';
    ctx.fillRect(0, y, w, 1 + (rand() > 0.7 ? 1 : 0));

    const bVal = Math.floor(85 + t * 145);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, w, 1);
  }

  // Subtle vertical sheen band
  const sheen = ctx.createLinearGradient(0, 0, w, 0);
  sheen.addColorStop(0, 'rgba(90, 62, 16, 0.24)');
  sheen.addColorStop(0.5, 'rgba(255, 240, 195, 0.18)');
  sheen.addColorStop(1, 'rgba(90, 62, 16, 0.24)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

// ============================================================================
// 3D Leather Bible Sculpture Builder
// ============================================================================

interface LeatherBibleRig {
  root: THREE.Group;
  frontPivot: THREE.Group;
  backPivot: THREE.Group;
  spineGroup: THREE.Group;
  pagesMesh: THREE.Mesh;
  ribbonMesh: THREE.Mesh;
  materials: THREE.Material[];
  hitMeshes: THREE.Object3D[];
}

function createBeveledBoardGeometry(
  width: number,
  height: number,
  thickness: number,
  cornerRadius = 0.05,
  bevelSize = 0.025,
  bevelThickness = 0.028
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(cornerRadius, hw * 0.3, hh * 0.3);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geo.center();

  // Normalize planar UVs to [0,1] for crisp front/back cover texture mapping
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (pos && uv) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const spanX = Math.max(0.001, bb.max.x - bb.min.x);
    const spanY = Math.max(0.001, bb.max.y - bb.min.y);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      uv.setXY(i, (px - bb.min.x) / spanX, (py - bb.min.y) / spanY);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function buildLeatherBibleRig(
  leather: LeatherTextureBundle,
  gilded: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }
): LeatherBibleRig {
  const root = new THREE.Group();
  const materials: THREE.Material[] = [];
  const hitMeshes: THREE.Object3D[] = [];

  const W = 2.12;
  const H = 3.04;
  const D = 0.66;
  const boardThick = 0.065;

  const frontMat = new THREE.MeshStandardMaterial({
    map: leather.frontMap,
    bumpMap: leather.coverBumpMap,
    bumpScale: 0.032,
    roughnessMap: leather.coverRoughnessMap,
    roughness: 0.9,
    metalness: 0.16,
    transparent: true,
  });
  const backMat = new THREE.MeshStandardMaterial({
    map: leather.backMap,
    bumpMap: leather.coverBumpMap,
    bumpScale: 0.028,
    roughnessMap: leather.coverRoughnessMap,
    roughness: 0.9,
    metalness: 0.14,
    transparent: true,
  });
  const spineMat = new THREE.MeshStandardMaterial({
    map: leather.spineMap,
    bumpMap: leather.spineBumpMap,
    bumpScale: 0.03,
    roughness: 0.68,
    metalness: 0.15,
    side: THREE.DoubleSide,
    transparent: true,
  });
  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: '#D4AF63',
    roughness: 0.24,
    metalness: 0.85,
    transparent: true,
  });
  const endpaperMat = new THREE.MeshStandardMaterial({
    color: '#E8DEC8',
    roughness: 0.85,
    metalness: 0.02,
    transparent: true,
  });
  const gildedMat = new THREE.MeshStandardMaterial({
    color: '#E5C474',
    map: gilded.map,
    bumpMap: gilded.bumpMap,
    bumpScale: 0.022,
    roughness: 0.28,
    metalness: 0.72,
    transparent: true,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: '#7A1624',
    roughness: 0.44,
    metalness: 0.08,
    side: THREE.DoubleSide,
    transparent: true,
  });
  const headbandMat = new THREE.MeshStandardMaterial({
    color: '#8E2932',
    roughness: 0.65,
    metalness: 0.12,
    transparent: true,
  });

  materials.push(
    frontMat,
    backMat,
    spineMat,
    goldFoilMat,
    endpaperMat,
    gildedMat,
    ribbonMat,
    headbandMat
  );

  const boardGeo = createBeveledBoardGeometry(W, H, boardThick);
  const endpaperGeo = new THREE.PlaneGeometry(W - 0.14, H - 0.14);

  // Front board hinged along spine (-W/2)
  const frontPivot = new THREE.Group();
  frontPivot.position.set(-W / 2, 0, D / 2 + boardThick * 0.45);
  const frontBoard = new THREE.Mesh(boardGeo, frontMat);
  frontBoard.position.set(W / 2, 0, 0);
  const frontEndpaper = new THREE.Mesh(endpaperGeo, endpaperMat);
  frontEndpaper.position.set(W / 2 - 0.02, 0, -(boardThick * 0.5 + 0.031));
  frontEndpaper.rotation.y = Math.PI;
  frontPivot.add(frontBoard, frontEndpaper);
  hitMeshes.push(frontBoard);

  // Back board hinged along spine (-W/2)
  const backPivot = new THREE.Group();
  backPivot.position.set(-W / 2, 0, -(D / 2 + boardThick * 0.45));
  const backBoard = new THREE.Mesh(boardGeo, backMat);
  backBoard.position.set(W / 2, 0, 0);
  const backEndpaper = new THREE.Mesh(endpaperGeo, endpaperMat);
  backEndpaper.position.set(W / 2 - 0.02, 0, boardThick * 0.5 + 0.031);
  backPivot.add(backBoard, backEndpaper);
  hitMeshes.push(backBoard);

  // Curved spine + 5 raised binding ribs
  const spineGroup = new THREE.Group();
  spineGroup.position.set(-W / 2, 0, 0);

  const spineRadius = D / 2 + boardThick * 0.55;
  const spineGeo = new THREE.CylinderGeometry(
    spineRadius,
    spineRadius,
    H + 0.04,
    24,
    1,
    true,
    Math.PI,
    Math.PI
  );
  const spineMesh = new THREE.Mesh(spineGeo, spineMat);
  spineGroup.add(spineMesh);
  hitMeshes.push(spineMesh);

  // 5 raised binding ribs + flanking gold fillet bands wrapping tightly around -X spine
  const ribYs = [-0.98, -0.49, 0, 0.49, 0.98];
  const ribGeo = new THREE.TorusGeometry(spineRadius + 0.008, 0.032, 10, 22, Math.PI);
  ribGeo.rotateX(Math.PI / 2);
  ribGeo.rotateY(-Math.PI / 2);

  const filletGeo = new THREE.TorusGeometry(spineRadius + 0.004, 0.008, 8, 22, Math.PI);
  filletGeo.rotateX(Math.PI / 2);
  filletGeo.rotateY(-Math.PI / 2);

  for (const ry of ribYs) {
    const rib = new THREE.Mesh(ribGeo, spineMat);
    rib.position.y = ry;
    spineGroup.add(rib);

    const fTop = new THREE.Mesh(filletGeo, goldFoilMat);
    fTop.position.y = ry + 0.042;
    spineGroup.add(fTop);

    const fBot = new THREE.Mesh(filletGeo, goldFoilMat);
    fBot.position.y = ry - 0.042;
    spineGroup.add(fBot);
  }

  // Woven crimson headbands at spine head & tail
  const headbandGeo = new THREE.CylinderGeometry(
    spineRadius * 0.88,
    spineRadius * 0.88,
    0.05,
    16,
    1,
    false,
    Math.PI,
    Math.PI
  );
  const headCap = new THREE.Mesh(headbandGeo, headbandMat);
  headCap.position.y = H / 2 - 0.04;
  const tailCap = new THREE.Mesh(headbandGeo, headbandMat);
  tailCap.position.y = -H / 2 + 0.04;
  spineGroup.add(headCap, tailCap);

  // Gilded gold page block recessed slightly inside boards
  const pagesGeo = new THREE.BoxGeometry(W - 0.14, H - 0.16, D - 0.03);
  const pagesMesh = new THREE.Mesh(pagesGeo, gildedMat);
  pagesMesh.position.set(-0.04, 0, 0);
  hitMeshes.push(pagesMesh);

  // Dark crimson silk bookmark ribbon extending softly from bottom edge
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.22, -H / 2 + 0.12, 0.04),
    new THREE.Vector3(0.26, -H / 2 - 0.14, 0.12),
    new THREE.Vector3(0.32, -H / 2 - 0.42, 0.04),
    new THREE.Vector3(0.24, -H / 2 - 0.68, -0.06),
  ]);
  const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 18, 0.034, 6, false);
  ribbonGeo.scale(1.6, 1, 0.24);
  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);

  root.add(spineGroup, pagesMesh, frontPivot, backPivot, ribbonMesh);

  return {
    root,
    frontPivot,
    backPivot,
    spineGroup,
    pagesMesh,
    ribbonMesh,
    materials,
    hitMeshes,
  };
}

// ============================================================================
// Shared PBR Volume Textures & Procedural Intermediary Artifacts
// ============================================================================

function createCreamPageEdgesTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 128;
  const h = 256;
  const rand = seededRand(5519);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#e8dcc1';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#8e8e8e';
  bCtx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const t = rand();
    ctx.fillStyle =
      t > 0.64
        ? 'rgba(250, 243, 224, 0.85)'
        : t > 0.3
          ? 'rgba(218, 200, 165, 0.72)'
          : 'rgba(176, 152, 114, 0.66)';
    ctx.fillRect(0, y, w, 1 + (rand() > 0.72 ? 1 : 0));

    const bVal = Math.floor(85 + t * 135);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, w, 1);
  }

  const edgeVignette = ctx.createLinearGradient(0, 0, w, 0);
  edgeVignette.addColorStop(0, 'rgba(98, 72, 38, 0.28)');
  edgeVignette.addColorStop(0.5, 'rgba(255, 250, 236, 0.14)');
  edgeVignette.addColorStop(1, 'rgba(98, 72, 38, 0.28)');
  ctx.fillStyle = edgeVignette;
  ctx.fillRect(0, 0, w, h);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

function createSharedVolumeBumpMap(): THREE.CanvasTexture {
  const size = 256;
  const rand = seededRand(3311);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 6) {
    for (let x = 0; x < size; x += 6) {
      const cx = x + (rand() - 0.5) * 3 + 3;
      const cy = y + (rand() - 0.5) * 3 + 3;
      const r = 1.8 + rand() * 1.6;
      const peak = Math.floor(135 + rand() * 75);
      const grad = ctx.createRadialGradient(cx, cy, 0.2, cx, cy, r);
      grad.addColorStop(0, `rgb(${peak},${peak},${peak})`);
      grad.addColorStop(1, 'rgb(64,64,64)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// ============================================================================
// Linear Horizontal Scroll Shelf Constants, Textures & Aurora Rig for Stage 1
// ============================================================================

const SCROLL_GAP = 0.28;
const OT_NT_GAP = 0.44;
const LINE_Y = -0.36;
const EXPLODED_CAM_PITCH_DEG = 16.5;
const EXPLODED_CAM_PITCH_TAN = Math.tan(THREE.MathUtils.degToRad(EXPLODED_CAM_PITCH_DEG));
const EXPLODED_CAM_Z = 7.4;
const EXPLODED_LOOK_Y = 0.14;
const EXPLODED_CAM_Y = EXPLODED_LOOK_Y + EXPLODED_CAM_Z * EXPLODED_CAM_PITCH_TAN;
const MIN_EXPLODED_Z = 3.8;
const MAX_EXPLODED_Z = 15.0;
const ZOOM_OPEN_THRESHOLD = 4.6;
const ZOOM_CLOSE_THRESHOLD = 12.6;
const OPEN_BURST_END_Z = 3.75;
const ZOOM_OPEN_BURST_MS = 320;
const TAP_OPEN_BURST_MS = 360;

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 246, 220, 0.95)');
    grad.addColorStop(0.32, 'rgba(246, 200, 95, 0.45)');
    grad.addColorStop(0.68, 'rgba(246, 200, 95, 0.10)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createVerticalHairlineTexture(): THREE.CanvasTexture {
  const w = 16;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    vGrad.addColorStop(0.2, 'rgba(246, 200, 95, 0.45)');
    vGrad.addColorStop(0.5, 'rgba(244, 248, 255, 0.95)');
    vGrad.addColorStop(0.8, 'rgba(94, 194, 230, 0.45)');
    vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);

    // Taper horizontally so center core is sharpest
    ctx.globalCompositeOperation = 'destination-in';
    const hGrad = ctx.createLinearGradient(0, 0, w, 0);
    hGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
    hGrad.addColorStop(0.5, 'rgba(0,0,0,1)');
    hGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createScrollParchmentTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 512;
  const h = 512;
  const rand = seededRand(6601);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Warm aged parchment base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0.0, '#e8d4af');
  baseGrad.addColorStop(0.35, '#dec498');
  baseGrad.addColorStop(0.7, '#e5cfab');
  baseGrad.addColorStop(1.0, '#d2b485');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#828282';
  bCtx.fillRect(0, 0, w, h);

  // Subtle horizontal parchment fiber lines & dry-point scribal rulings
  for (let y = 0; y < h; y += 2) {
    const t = rand();
    ctx.fillStyle =
      t > 0.62
        ? 'rgba(252, 242, 220, 0.22)'
        : t > 0.28
          ? 'rgba(176, 138, 88, 0.12)'
          : 'rgba(128, 92, 52, 0.14)';
    ctx.fillRect(0, y, w, 1 + (rand() > 0.72 ? 1 : 0));

    const bVal = Math.floor(110 + t * 44);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, w, 1);
  }

  // Faint horizontal dry-point ruling lines across sheet
  ctx.strokeStyle = 'rgba(116, 84, 48, 0.11)';
  ctx.lineWidth = 1;
  for (let y = 38; y < h - 38; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Organic mottled aging & foxing freckles
  for (let i = 0; i < 420; i++) {
    const fx = rand() * w;
    const fy = rand() * h;
    const r = 1.2 + rand() * 5.2;
    const dark = rand() > 0.45;
    ctx.fillStyle = dark
      ? `rgba(118, 82, 44, ${0.04 + rand() * 0.08})`
      : `rgba(255, 246, 226, ${0.04 + rand() * 0.07})`;
    ctx.beginPath();
    ctx.ellipse(fx, fy, r * 1.4, r * 0.7, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint deckled edge darkening at top & bottom edges of rolled parchment
  const topDeckle = ctx.createLinearGradient(0, 0, 0, 34);
  topDeckle.addColorStop(0.0, 'rgba(84, 52, 24, 0.48)');
  topDeckle.addColorStop(0.45, 'rgba(112, 74, 38, 0.18)');
  topDeckle.addColorStop(1.0, 'rgba(112, 74, 38, 0)');
  ctx.fillStyle = topDeckle;
  ctx.fillRect(0, 0, w, 34);

  const botDeckle = ctx.createLinearGradient(0, h - 34, 0, h);
  botDeckle.addColorStop(0.0, 'rgba(112, 74, 38, 0)');
  botDeckle.addColorStop(0.55, 'rgba(112, 74, 38, 0.18)');
  botDeckle.addColorStop(1.0, 'rgba(84, 52, 24, 0.48)');
  ctx.fillStyle = botDeckle;
  ctx.fillRect(0, h - 34, w, 34);

  // Subtle vertical rolled overlap seam shadow along the parchment wrap (facing front-left)
  const seamX = Math.round(w * 0.16);
  const seamShadow = ctx.createLinearGradient(seamX - 24, 0, seamX + 6, 0);
  seamShadow.addColorStop(0.0, 'rgba(62, 38, 16, 0)');
  seamShadow.addColorStop(0.68, 'rgba(62, 38, 16, 0.34)');
  seamShadow.addColorStop(0.92, 'rgba(38, 22, 8, 0.62)');
  seamShadow.addColorStop(1.0, 'rgba(255, 244, 218, 0.48)');
  ctx.fillStyle = seamShadow;
  ctx.fillRect(seamX - 24, 0, 30, h);

  // Crisp rolled lip edge highlight & bump ridge right next to the overlap seam
  ctx.fillStyle = 'rgba(255, 248, 228, 0.56)';
  ctx.fillRect(seamX + 4, 0, 3, h);

  const bSeam = bCtx.createLinearGradient(seamX - 10, 0, seamX + 8, 0);
  bSeam.addColorStop(0.0, 'rgb(128,128,128)');
  bSeam.addColorStop(0.65, 'rgb(42,42,42)');
  bSeam.addColorStop(0.76, 'rgb(235,235,235)');
  bSeam.addColorStop(1.0, 'rgb(128,128,128)');
  bCtx.fillStyle = bSeam;
  bCtx.fillRect(seamX - 10, 0, 18, h);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

function createScrollSpiralCapTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const cx = size / 2;
  const cy = size / 2;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Warm parchment end-face base
  ctx.fillStyle = '#dfc89e';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#b4b4b4';
  bCtx.fillRect(0, 0, size, size);

  // Subtle concentric parchment bands
  const maxR = size * 0.48;
  const minR = size * 0.11;
  const turns = 6.2;
  const steps = 420;

  ctx.lineCap = 'round';
  bCtx.lineCap = 'round';

  // Light parchment thickness fill between spiral seams
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    bCtx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const theta = t * Math.PI * 2 * turns;
      const r = minR + t * (maxR - minR);
      const x = cx + Math.cos(theta) * r;
      const y = cy + Math.sin(theta) * r;
      if (i === 0) {
        ctx.moveTo(x, y);
        bCtx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
    }
    if (pass === 0) {
      ctx.strokeStyle = 'rgba(84, 54, 24, 0.72)';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      bCtx.strokeStyle = 'rgb(44,44,44)';
      bCtx.lineWidth = 3.4;
      bCtx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(248, 236, 208, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      bCtx.strokeStyle = 'rgb(205,205,205)';
      bCtx.lineWidth = 1.4;
      bCtx.stroke();
    }
  }

  // Dark recessed core around wooden dowel
  const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, minR + 8);
  coreGrad.addColorStop(0.0, '#1e1008');
  coreGrad.addColorStop(0.65, '#3b2212');
  coreGrad.addColorStop(1.0, 'rgba(68, 42, 18, 0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, minR + 8, 0, Math.PI * 2);
  ctx.fill();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

function createOlivewoodTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 128;
  const h = 256;
  const rand = seededRand(8123);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, '#2e180c');
  grad.addColorStop(0.45, '#4c2a16');
  grad.addColorStop(1.0, '#27140a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  for (let x = 0; x < w; x += 3) {
    const t = rand();
    ctx.strokeStyle =
      t > 0.55 ? 'rgba(94, 56, 30, 0.36)' : 'rgba(20, 10, 4, 0.42)';
    ctx.lineWidth = 1 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + (rand() - 0.5) * 8,
      h * 0.33,
      x + (rand() - 0.5) * 8,
      h * 0.66,
      x + (rand() - 0.5) * 4,
      h
    );
    ctx.stroke();

    const bv = Math.floor(95 + t * 65);
    bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, h);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

function createFinialGeometry(): THREE.LatheGeometry {
  // Turned olivewood acorn/urn finial normalized to unit dowel radius = 1.0
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.02, 0.0),
    new THREE.Vector2(1.08, 0.24),
    new THREE.Vector2(0.82, 0.44),
    new THREE.Vector2(1.44, 0.88),
    new THREE.Vector2(1.48, 1.22),
    new THREE.Vector2(1.18, 1.56),
    new THREE.Vector2(0.62, 1.84),
    new THREE.Vector2(0.0, 1.98),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

interface AuroraProjectionRig {
  group: THREE.Group;
  beamMat: THREE.ShaderMaterial;
  curtainMat: THREE.ShaderMaterial;
  sparkMat: THREE.SpriteMaterial;
  targetColorPrimary: THREE.Color;
  targetColorSecondary: THREE.Color;
  targetColorHighlight: THREE.Color;
}

function createAuroraProjectionRig(glowTex: THREE.Texture): AuroraProjectionRig {
  const group = new THREE.Group();
  group.visible = false;

  const targetColorPrimary = new THREE.Color('#42F5C5');
  const targetColorSecondary = new THREE.Color('#AE7BFF');
  const targetColorHighlight = new THREE.Color('#E8FFFF');

  // 1. Volumetric Upward Aurora Light Cone rising from the top finial
  const beamGeo = new THREE.CylinderGeometry(0.86, 0.045, 2.35, 32, 1, true);
  beamGeo.translate(0, 1.175, 0);

  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColorPrimary: { value: targetColorPrimary.clone() },
      uColorSecondary: { value: targetColorSecondary.clone() },
      uColorHighlight: { value: targetColorHighlight.clone() },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorSecondary;
      uniform vec3 uColorHighlight;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float fresnel = pow(abs(dot(n, v)), 1.65);
        float verticalFade = smoothstep(0.0, 0.11, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.32);
        float rays = 0.58 + 0.42 * sin(vUv.x * 25.1327 + uTime * 1.45 + sin(vUv.y * 5.2 - uTime * 0.8))
                          * cos(vUv.x * 12.5664 - uTime * 0.95);
        vec3 col = mix(uColorHighlight, uColorPrimary, smoothstep(0.0, 0.36, vUv.y));
        col = mix(col, uColorSecondary, smoothstep(0.32, 0.95, vUv.y));
        float alpha = uOpacity * fresnel * verticalFade * rays * 0.42;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  group.add(beamMesh);

  // 2. Floating 3D Aurora Mist Curtain undulating behind the vector hologram
  const curtainGeo = new THREE.PlaneGeometry(2.35, 1.65, 24, 10);
  const curtainMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColorPrimary: { value: targetColorPrimary.clone() },
      uColorSecondary: { value: targetColorSecondary.clone() },
      uColorHighlight: { value: targetColorHighlight.clone() },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float wave = sin(uv.x * 6.2831 + uTime * 1.15) * 0.11
                   + cos(uv.x * 9.4247 - uTime * 0.85) * 0.05;
        pos.z += wave * smoothstep(0.0, 0.85, uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorSecondary;
      uniform vec3 uColorHighlight;
      varying vec2 vUv;
      void main() {
        float edgeX = pow(sin(vUv.x * 3.14159265), 1.6);
        float edgeY = smoothstep(0.0, 0.25, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.2);
        float folds = 0.5 + 0.5 * sin(vUv.x * 16.0 + uTime * 1.1 + vUv.y * 2.4);
        float shimmer = 0.65 + 0.35 * sin(vUv.x * 29.0 - uTime * 1.7);
        vec3 col = mix(uColorPrimary, uColorSecondary, vUv.y * 0.8 + folds * 0.2);
        col = mix(col, uColorHighlight, (1.0 - vUv.y) * 0.35 * folds);
        float alpha = uOpacity * edgeX * edgeY * folds * shimmer * 0.32;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const curtainMesh = new THREE.Mesh(curtainGeo, curtainMat);
  curtainMesh.position.set(0, 1.16, -0.22);
  group.add(curtainMesh);

  // 3. Pinpoint emitter flare right at the top finial
  const sparkMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: targetColorHighlight.clone(),
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const sparkSprite = new THREE.Sprite(sparkMat);
  sparkSprite.position.set(0, 0.02, 0);
  sparkSprite.scale.set(0.36, 0.36, 1);
  group.add(sparkSprite);

  return {
    group,
    beamMat,
    curtainMat,
    sparkMat,
    targetColorPrimary,
    targetColorSecondary,
    targetColorHighlight,
  };
}

// ============================================================================
// WebGL Support Detection
// ============================================================================

function checkWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

// ============================================================================
// Component
// ============================================================================

export const CosmicBibleScene: React.FC<CosmicBibleSceneProps> = ({
  stage,
  books,
  selectedBookId,
  onChangeStage,
  onSelectBook,
  onOpenBookOverview,
  onInspectTradition,
  activeIntermediarySourceId = null,
  onOpenSourcesList,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRootRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState<boolean>(() => checkWebGLAvailable());

  // Latest prop callbacks in refs so Three.js RAF loop never restarts on prop updates
  const stageRef = useRef<CosmicStage>(stage);
  const selectedBookIdRef = useRef<string | null>(selectedBookId);
  const activeIntermediarySourceIdRef = useRef<string | null>(activeIntermediarySourceId);
  const onChangeStageRef = useRef(onChangeStage);
  const onSelectBookRef = useRef(onSelectBook);
  const onOpenBookOverviewRef = useRef(onOpenBookOverview);
  const onInspectTraditionRef = useRef(onInspectTradition);
  const onOpenSourcesListRef = useRef(onOpenSourcesList);

  stageRef.current = stage;
  selectedBookIdRef.current = selectedBookId;
  activeIntermediarySourceIdRef.current = activeIntermediarySourceId;
  onChangeStageRef.current = onChangeStage;
  onSelectBookRef.current = onSelectBook;
  onOpenBookOverviewRef.current = onOpenBookOverview;
  onInspectTraditionRef.current = onInspectTradition;
  onOpenSourcesListRef.current = onOpenSourcesList;

  const sortedBooks = useMemo(
    () => [...books].sort((a, b) => a.order - b.order),
    [books]
  );

  const middleBookIndex = useMemo(
    () => (sortedBooks.length <= 1 ? 0 : Math.floor(sortedBooks.length / 2)),
    [sortedBooks.length]
  );

  const traditionBookCounts = useMemo(() => {
    const counts = new Map<ManuscriptTradition, number>();
    for (const def of TRADITION_BEACONS) {
      let c = 0;
      for (const b of sortedBooks) {
        if (getBookTraditionConnection(b, def.tradition).connected) c += 1;
      }
      counts.set(def.tradition, c);
    }
    return counts;
  }, [sortedBooks]);

  const traditionBookCountsRef = useRef(traditionBookCounts);
  traditionBookCountsRef.current = traditionBookCounts;

  // Stage 1 focus, source constellation & tradition filter state
  const [focusedBookId, setFocusedBookId] = useState<string>(
    () => selectedBookId ?? sortedBooks[middleBookIndex]?.id ?? sortedBooks[0]?.id ?? 'genesis'
  );
  const [hologramBookId, setHologramBookId] = useState<string>(
    () => selectedBookId ?? sortedBooks[middleBookIndex]?.id ?? sortedBooks[0]?.id ?? 'genesis'
  );
  const [visibleAbbrs, setVisibleAbbrs] = useState<ProjectedAbbrMeta[]>([]);
  const [visibleBeaconPills, setVisibleBeaconPills] = useState<ProjectedBeaconPillMeta[]>([]);
  const [activeTraditionFilter, setActiveTraditionFilter] = useState<ManuscriptTradition | null>(null);
  const [highlightedTradition, setHighlightedTradition] = useState<ManuscriptTradition | null>(null);
  const [isCompactHeight, setIsCompactHeight] = useState<boolean>(false);

  const abbrDomRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const beaconDomRefs = useRef<Map<ManuscriptTradition, HTMLButtonElement>>(new Map());
  const holoStageRef = useRef<HTMLDivElement | null>(null);
  const bottomStackRef = useRef<HTMLDivElement | null>(null);
  const dividerLabelRef = useRef<HTMLDivElement | null>(null);
  const trackElRef = useRef<HTMLDivElement | null>(null);
  const trackThumbRef = useRef<HTMLDivElement | null>(null);
  const trackCounterRef = useRef<HTMLSpanElement | null>(null);

  const activeTraditionFilterRef = useRef<ManuscriptTradition | null>(activeTraditionFilter);
  const highlightedTraditionRef = useRef<ManuscriptTradition | null>(highlightedTradition);
  activeTraditionFilterRef.current = activeTraditionFilter;
  highlightedTraditionRef.current = highlightedTradition;

  const safeBoundsRef = useRef<{
    topSafePx: number;
    bottomSafePx: number;
    canvasW: number;
    canvasH: number;
  }>({
    topSafePx: 56,
    bottomSafePx: 158,
    canvasW: 390,
    canvasH: 844,
  });

  const measureSafeBounds = useCallback(() => {
    const hostEl = hostRef.current;
    if (!hostEl) return;
    const canvasW = Math.max(260, Math.round(hostEl.clientWidth));
    const canvasH = Math.max(220, Math.round(hostEl.clientHeight));

    let topSafePx = canvasH <= 520 ? 50 : 56;
    const rootEl = sceneRootRef.current?.parentElement ?? document;
    const navEl = rootEl.querySelector<HTMLElement>('[data-testid="top-nav-bar"], .top-nav-bar');
    if (navEl && navEl.offsetHeight > 0) {
      topSafePx = Math.max(48, Math.round(navEl.offsetTop + navEl.offsetHeight + 6));
    }

    let bottomSafePx = canvasH <= 520 ? 118 : 158;
    const botEl = bottomStackRef.current;
    if (botEl && botEl.offsetHeight > 0) {
      bottomSafePx = Math.max(88, Math.round(botEl.offsetHeight + 6));
    }

    safeBoundsRef.current = { topSafePx, bottomSafePx, canvasW, canvasH };
  }, []);

  const measureSafeBoundsRef = useRef(measureSafeBounds);
  measureSafeBoundsRef.current = measureSafeBounds;

  const focusedBookIdRef = useRef<string>(focusedBookId);
  const hologramBookIdRef = useRef<string>(hologramBookId);
  const hoveredBookIdRef = useRef<string | null>(null);
  const hoveredIntermediaryIdRef = useRef<string | null>(null);
  const intermediaryDragYawRef = useRef<number>(0);
  const intermediaryDragPitchRef = useRef<number>(0);
  const intermediaryDraggingRef = useRef<boolean>(false);
  const prevIntermediaryIdRef = useRef<string | null>(activeIntermediarySourceId);
  const flyingBookIdRef = useRef<string | null>(null);
  const flyTimerRef = useRef<number | null>(null);
  const openBurstDurationMsRef = useRef<number>(TAP_OPEN_BURST_MS);
  const openBurstStartMsRef = useRef<number>(0);
  const openBurstStartTRef = useRef<number>(0);
  const currentGrowOpenTRef = useRef<number>(0);

  // Imperative camera rail hooks shared between React controls & RAF loop
  const glideToBookRef = useRef<((bookId: string, immediate?: boolean) => void) | null>(null);
  const scrubToProgressRef = useRef<((t: number, immediate?: boolean) => void) | null>(null);
  const startExplodeExpandRef = useRef<((now: number) => void) | null>(null);
  const resetStage0ControlsRef = useRef<(() => void) | null>(null);
  const resumeLoopRef = useRef<(() => void) | null>(null);

  // Triggered internally to tell the Three.js loop a stage transition happened
  const stageEnteredAtRef = useRef<number>(performance.now());
  const prevStageRef = useRef<CosmicStage>(stage);
  const userInteractedStage0Ref = useRef<boolean>(false);
  const stage0AutoGlidingRef = useRef<boolean>(false);
  const stage0ReturnedFromExplodedRef = useRef<boolean>(false);
  const stage1EntryBlendRef = useRef<number>(stage === 'exploded' ? 1 : 0);

  // Hard-stop gesture gate on Stage 0 ('bible') -> Stage 1 ('exploded')
  const pendingBibleToExplodedRef = useRef<boolean>(false);
  const stage1EnteredFromBibleAtRef = useRef<number>(0);
  const stage1HardStopUntilRef = useRef<number>(0);
  const stage1MustReleaseTouchRef = useRef<boolean>(false);
  const stage1WheelBurstActiveRef = useRef<boolean>(false);
  const lastStage1WheelAtRef = useRef<number>(0);

  const focusedBook = useMemo(() => {
    return (
      sortedBooks.find((b) => b.id === focusedBookId) ??
      sortedBooks[middleBookIndex] ??
      sortedBooks[0] ??
      null
    );
  }, [sortedBooks, focusedBookId, middleBookIndex]);

  const openBookWithFlight = useCallback(
    (bookId: string, durationMs = TAP_OPEN_BURST_MS) => {
      const now = performance.now();
      if (
        stageRef.current !== 'exploded' ||
        pendingBibleToExplodedRef.current ||
        stage1MustReleaseTouchRef.current ||
        flyingBookIdRef.current !== null ||
        now - stage1EnteredFromBibleAtRef.current < 450
      ) {
        return;
      }
      if (flyTimerRef.current !== null) {
        window.clearTimeout(flyTimerRef.current);
        flyTimerRef.current = null;
      }
      void hapticMedium();

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const effectiveDuration = prefersReducedMotion ? 20 : durationMs;

      openBurstStartTRef.current = currentGrowOpenTRef.current;
      openBurstStartMsRef.current = now;
      openBurstDurationMsRef.current = effectiveDuration;

      flyingBookIdRef.current = bookId;
      focusedBookIdRef.current = bookId;
      setFocusedBookId(bookId);
      onSelectBookRef.current(bookId);

      flyTimerRef.current = window.setTimeout(() => {
        flyTimerRef.current = null;
        flyingBookIdRef.current = null;
        onOpenBookOverviewRef.current(bookId);
      }, effectiveDuration);
    },
    []
  );

  const handleOpenExploded = useCallback(() => {
    void hapticLight();
    onChangeStageRef.current('exploded');
  }, []);

  // Track stage changes for camera glide, hard-stop gesture lock & middle-of-Bible landing
  useEffect(() => {
    if (prevStageRef.current !== stage) {
      const fromStage = prevStageRef.current;
      prevStageRef.current = stage;
      const now = performance.now();
      stageEnteredAtRef.current = now;
      userInteractedStage0Ref.current = false;

      if (stage === 'bible') {
        pendingBibleToExplodedRef.current = false;
        stage1MustReleaseTouchRef.current = false;
        stage1WheelBurstActiveRef.current = false;
        stage0AutoGlidingRef.current = true;
        stage0ReturnedFromExplodedRef.current = true;
        openBurstStartTRef.current = 0;
        currentGrowOpenTRef.current = 0;
        setActiveTraditionFilter(null);
        setHighlightedTradition(null);
        resetStage0ControlsRef.current?.();
      } else if (stage === 'exploded') {
        stage0AutoGlidingRef.current = false;
        stage0ReturnedFromExplodedRef.current = false;
        openBurstStartTRef.current = 0;
        currentGrowOpenTRef.current = 0;
        if (fromStage === 'bible') {
          const alreadyArmed = pendingBibleToExplodedRef.current;
          pendingBibleToExplodedRef.current = false;

          if (!alreadyArmed) {
            stage1EntryBlendRef.current = 0;
            stage1EnteredFromBibleAtRef.current = now;
            stage1HardStopUntilRef.current = now + 1050;
            stage1WheelBurstActiveRef.current = true;
            lastStage1WheelAtRef.current = now;
            startExplodeExpandRef.current?.(now);
          }

          // Fresh zoom-in from Stage 0 lands centered in the middle of the 66-book Bible
          const targetId =
            selectedBookIdRef.current ??
            sortedBooks[middleBookIndex]?.id ??
            sortedBooks[0]?.id ??
            'genesis';
          focusedBookIdRef.current = targetId;
          setFocusedBookId(targetId);
          hologramBookIdRef.current = targetId;
          setHologramBookId(targetId);
          glideToBookRef.current?.(targetId, true);
        } else {
          pendingBibleToExplodedRef.current = false;
          stage1MustReleaseTouchRef.current = false;
          stage1WheelBurstActiveRef.current = false;
          stage1HardStopUntilRef.current = now + 350;
          stage1EntryBlendRef.current = 1;
          if (selectedBookIdRef.current) {
            focusedBookIdRef.current = selectedBookIdRef.current;
            setFocusedBookId(selectedBookIdRef.current);
            hologramBookIdRef.current = selectedBookIdRef.current;
            setHologramBookId(selectedBookIdRef.current);
            glideToBookRef.current?.(selectedBookIdRef.current, false);
          }
        }
      } else {
        pendingBibleToExplodedRef.current = false;
        setActiveTraditionFilter(null);
        setHighlightedTradition(null);
      }

      if (stage !== 'exploded') {
        if (flyTimerRef.current !== null) {
          window.clearTimeout(flyTimerRef.current);
          flyTimerRef.current = null;
        }
        flyingBookIdRef.current = null;
      }
    }
  }, [stage, sortedBooks, middleBookIndex]);

  // Resume Three.js RAF loop cleanly whenever leaving paused 'overview' stage or entering 3D artifact focus
  useEffect(() => {
    if (!webglReady) return;
    if (stage !== 'overview' || activeIntermediarySourceId) {
      resumeLoopRef.current?.();
    }
  }, [stage, activeIntermediarySourceId, webglReady]);

  // Reset highlighted source arc when focused book changes
  useEffect(() => {
    setHighlightedTradition(null);
  }, [focusedBookId]);

  // Reset hero 3D book orbit on focus change & smoothly glide camera back on exit
  useEffect(() => {
    const prevId = prevIntermediaryIdRef.current;
    prevIntermediaryIdRef.current = activeIntermediarySourceId;
    if (activeIntermediarySourceId !== prevId) {
      intermediaryDragYawRef.current = 0;
      intermediaryDragPitchRef.current = 0;
      intermediaryDraggingRef.current = false;
      hoveredIntermediaryIdRef.current = null;
      if (!activeIntermediarySourceId && stageRef.current === 'bible') {
        stage0AutoGlidingRef.current = true;
      }
    }
  }, [activeIntermediarySourceId]);

  // Keyboard Left/Right/Enter navigation in Stage 1
  useEffect(() => {
    if (stage !== 'exploded') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const idx = sortedBooks.findIndex((b) => b.id === focusedBookIdRef.current);
        if (idx === -1) return;
        const nextIdx =
          e.key === 'ArrowRight'
            ? Math.min(sortedBooks.length - 1, idx + 1)
            : Math.max(0, idx - 1);
        if (nextIdx !== idx) {
          e.preventDefault();
          glideToBookRef.current?.(sortedBooks[nextIdx].id);
        }
      } else if (e.key === 'Enter' && focusedBookIdRef.current) {
        const now = performance.now();
        if (
          now < stage1HardStopUntilRef.current ||
          stage1MustReleaseTouchRef.current ||
          pendingBibleToExplodedRef.current
        ) {
          return;
        }
        if (tag === 'BODY' || tag === 'CANVAS') {
          openBookWithFlight(focusedBookIdRef.current);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, sortedBooks, openBookWithFlight]);

  // Clear pending flight timer on unmount
  useEffect(() => {
    return () => {
      if (flyTimerRef.current !== null) {
        window.clearTimeout(flyTimerRef.current);
      }
    };
  }, []);

  // Re-measure safe top/bottom HUD bounds whenever Stage 1 dock resizes or updates
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      measureSafeBounds();
    });
    const el = bottomStackRef.current;
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => measureSafeBounds());
      ro.observe(el);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [measureSafeBounds, stage, isCompactHeight, focusedBookId, activeTraditionFilter, highlightedTradition]);

  // Stage 0 Whole-Bible Luminous Light Tendrils & Swipe-Up Sources Dock
  const landingCtaRef = useRef<HTMLButtonElement | null>(null);
  const landingDockRef = useRef<HTMLDivElement | null>(null);
  const fallbackBookRef = useRef<HTMLDivElement | null>(null);
  const landingOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [landingDockDragY, setLandingDockDragY] = useState<number>(0);
  const landingDockGestureRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    moved: boolean;
    triggered: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    moved: false,
    triggered: false,
  });

  const [landingTendrilGeom, setLandingTendrilGeom] = useState<{
    width: number;
    height: number;
    originX: number;
    originY: number;
    targetCenterX: number;
    targetY: number;
    dockWidth: number;
    ctaHalfW: number;
  } | null>(null);

  const measureLandingTendrils = useCallback(() => {
    if (stageRef.current !== 'bible' || activeIntermediarySourceIdRef.current) return;
    const rootEl = sceneRootRef.current;
    const dockEl = landingDockRef.current;
    if (!rootEl || !dockEl) return;

    const rootRect = rootEl.getBoundingClientRect();
    const deg = getActiveScreenRotation();
    const isQuarter = deg === 90 || deg === 270;
    const width = rootEl.clientWidth || Math.round(isQuarter ? rootRect.height : rootRect.width);
    const height = rootEl.clientHeight || Math.round(isQuarter ? rootRect.width : rootRect.height);
    if (width <= 0 || height <= 0) return;

    const rootCx = rootRect.left + rootRect.width * 0.5;
    const rootCy = rootRect.top + rootRect.height * 0.5;

    const toLocalBox = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const elCx = r.left + r.width * 0.5;
      const elCy = r.top + r.height * 0.5;
      const { dx, dy } = toRotatedDelta(elCx - rootCx, elCy - rootCy, deg);
      const w = el.offsetWidth || (isQuarter ? r.height : r.width);
      const h = el.offsetHeight || (isQuarter ? r.width : r.height);
      const cx = width * 0.5 + dx;
      const cy = height * 0.5 + dy;
      return { cx, cy, w, h, top: cy - h * 0.5, bottom: cy + h * 0.5 };
    };

    const dockBox = toLocalBox(dockEl);
    const targetCenterX = dockBox.cx;
    const targetY = Math.max(40, dockBox.top + 8);
    const dockWidth = Math.max(200, dockBox.w);

    const ctaEl = landingCtaRef.current;
    const ctaHalfW = ctaEl ? toLocalBox(ctaEl).w * 0.5 : 114;

    let originX = width * 0.5;
    let originY = height * (height <= 520 ? 0.53 : 0.56);

    if (webglReady && landingOriginRef.current) {
      originX = landingOriginRef.current.x;
      originY = landingOriginRef.current.y;
    } else if (!webglReady && fallbackBookRef.current) {
      const bookBox = toLocalBox(fallbackBookRef.current);
      if (bookBox.h > 0) {
        originX = bookBox.cx;
        originY = bookBox.bottom - 4;
      }
    }

    originX = Math.max(36, Math.min(width - 36, originX));
    originY = Math.max(64, Math.min(targetY - 48, originY));

    setLandingTendrilGeom((prev) => {
      if (
        prev &&
        Math.abs(prev.width - width) < 1 &&
        Math.abs(prev.height - height) < 1 &&
        Math.abs(prev.originX - originX) < 2 &&
        Math.abs(prev.originY - originY) < 2 &&
        Math.abs(prev.targetCenterX - targetCenterX) < 1 &&
        Math.abs(prev.targetY - targetY) < 1 &&
        Math.abs(prev.dockWidth - dockWidth) < 1 &&
        Math.abs(prev.ctaHalfW - ctaHalfW) < 1
      ) {
        return prev;
      }
      return {
        width,
        height,
        originX,
        originY,
        targetCenterX,
        targetY,
        dockWidth,
        ctaHalfW,
      };
    });
  }, [webglReady]);

  const measureLandingTendrilsRef = useRef(measureLandingTendrils);
  measureLandingTendrilsRef.current = measureLandingTendrils;

  useEffect(() => {
    if (stage !== 'bible' || activeIntermediarySourceId) {
      setLandingDockDragY(0);
      return;
    }

    let rafId = 0;
    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => measureLandingTendrils());
    };
    schedule();
    const timer = window.setTimeout(schedule, 80);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(schedule);
      if (sceneRootRef.current) ro.observe(sceneRootRef.current);
      if (landingDockRef.current) ro.observe(landingDockRef.current);
      if (landingCtaRef.current) ro.observe(landingCtaRef.current);
    }

    let mo: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      mo = new MutationObserver(schedule);
      mo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-screen-rotation'],
      });
    }

    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      window.removeEventListener('resize', schedule);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [stage, activeIntermediarySourceId, isCompactHeight, measureLandingTendrils]);

  const triggerLandingSourcesOpen = useCallback((isSwipe: boolean) => {
    if (isSwipe) {
      void hapticMedium();
    } else {
      void hapticLight();
    }
    onOpenSourcesListRef.current?.();
  }, []);

  const handleLandingDockPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    landingDockGestureRef.current = {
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

  const handleLandingDockPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const g = landingDockGestureRef.current;
      if (!g.active || g.triggered) return;
      const { dy: deltaY } = toRotatedDelta(
        e.clientX - g.startX,
        e.clientY - g.startY,
        getActiveScreenRotation()
      );
      if (Math.abs(deltaY) > 6) {
        g.moved = true;
      }
      if (deltaY < 0) {
        setLandingDockDragY(Math.max(-64, deltaY));
        if (deltaY <= -34) {
          g.triggered = true;
          g.active = false;
          setLandingDockDragY(0);
          triggerLandingSourcesOpen(true);
        }
      } else {
        setLandingDockDragY(0);
      }
    },
    [triggerLandingSourcesOpen]
  );

  const handleLandingDockPointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const g = landingDockGestureRef.current;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Safe fallback
      }
      setLandingDockDragY(0);
      if (g.active && !g.triggered && !g.moved) {
        g.triggered = true;
        triggerLandingSourcesOpen(false);
      }
      g.active = false;
    },
    [triggerLandingSourcesOpen]
  );

  const handleLandingDockClick = useCallback(() => {
    const g = landingDockGestureRef.current;
    if (g.moved || g.triggered) {
      g.triggered = false;
      g.moved = false;
      return;
    }
    triggerLandingSourcesOpen(false);
  }, [triggerLandingSourcesOpen]);

  const handleLandingDockKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        triggerLandingSourcesOpen(false);
      }
    },
    [triggerLandingSourcesOpen]
  );

  // ============================================================================
  // Main Three.js Scene Effect
  // ============================================================================
  useEffect(() => {
    if (!webglReady) return;
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#020308');
    scene.fog = new THREE.FogExp2('#020308', 0.0075);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 140);
    camera.position.set(0, 0.45, 6.7);

    // OrbitControls is dedicated exclusively to Stage 0 (rotating the 3D Leather Bible)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = false;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.95;
    controls.minDistance = 2.8;
    controls.maxDistance = 11.5;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    controls.target.set(0, 0, 0);
    controls.update();

    // Celestial museum studio lighting rig
    const ambientLight = new THREE.AmbientLight('#263254', 0.45);
    const hemiLight = new THREE.HemisphereLight('#d6e6ff', '#3a1a12', 0.42);
    const keyLight = new THREE.DirectionalLight('#ffd890', 2.25);
    keyLight.position.set(5.8, 6.2, 6.8);

    const rimLight = new THREE.DirectionalLight('#7db6ff', 1.85);
    rimLight.position.set(-6.5, 4.2, -5.8);

    const underFillLight = new THREE.PointLight('#e3905f', 1.25, 22);
    underFillLight.position.set(1.6, -4.4, 3.6);

    const burstGlowLight = new THREE.PointLight('#f6c85f', 0.0, 18);
    burstGlowLight.position.set(0, 0, 0);

    const foundationGlowLight = new THREE.PointLight('#d4af63', 0.85, 16);
    foundationGlowLight.position.set(0, -2.15, 2.2);

    const heroSpotLight = new THREE.PointLight('#ffe0a3', 0.0, 16);
    heroSpotLight.position.set(1.4, 2.3, 3.8);

    scene.add(
      ambientLight,
      hemiLight,
      keyLight,
      rimLight,
      underFillLight,
      burstGlowLight,
      foundationGlowLight,
      heroSpotLight
    );

    // Multi-layered 3D Starfield (parented to starGroup for subtle horizontal parallax)
    const starGroup = new THREE.Group();
    scene.add(starGroup);
    const starTexture = createStarSpriteTexture();
    const starLayers: Array<{
      points: THREE.Points;
      geo: THREE.BufferGeometry;
      mat: THREE.PointsMaterial;
      rotSpeedY: number;
      rotSpeedX: number;
    }> = [];

    const createStarLayer = (
      count: number,
      minR: number,
      maxR: number,
      size: number,
      opacity: number,
      rotSpeedY: number,
      rotSpeedX: number,
      seed: number
    ) => {
      const rand = seededRand(seed);
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const palette = [
        new THREE.Color('#FFF9EE'),
        new THREE.Color('#F7D98C'),
        new THREE.Color('#A9CEFF'),
        new THREE.Color('#FFFFFF'),
      ];

      for (let i = 0; i < count; i++) {
        const u = rand();
        const v = rand();
        const theta = 2 * Math.PI * u;
        const phi = Math.acos(2 * v - 1);
        const r = minR + rand() * (maxR - minR);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = r * Math.cos(phi);

        const c = palette[Math.floor(rand() * palette.length)];
        const brightness = 0.65 + rand() * 0.35;
        colors[i * 3] = c.r * brightness;
        colors[i * 3 + 1] = c.g * brightness;
        colors[i * 3 + 2] = c.b * brightness;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.PointsMaterial({
        size,
        map: starTexture,
        vertexColors: true,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });

      const points = new THREE.Points(geo, mat);
      starGroup.add(points);
      starLayers.push({ points, geo, mat, rotSpeedY, rotSpeedX });
    };

    createStarLayer(740, 26, 70, 0.38, 0.85, 0.008, 0.002, 101);
    createStarLayer(280, 16, 36, 0.54, 0.92, -0.012, 0.004, 202);
    createStarLayer(80, 11, 22, 0.74, 0.96, 0.016, -0.005, 303);

    // Tactile Leather-Bound Bible Rig (Stage 0)
    const leatherTextures = createLeatherTextures();
    const gildedTextures = createGildedPagesTextures();
    const bibleRig = buildLeatherBibleRig(leatherTextures, gildedTextures);
    bibleRig.root.rotation.set(0.18, -0.35, -0.08);
    scene.add(bibleRig.root);

    // 3D Scroll textures, procedural fallback geometries & 3D Aurora Projection Rig for Stage 1
    const softGlowTexture = createSoftGlowTexture();
    const hairlineTexture = createVerticalHairlineTexture();
    const scrollParchment = createScrollParchmentTextures();
    const scrollCap = createScrollSpiralCapTexture();
    const olivewood = createOlivewoodTexture();

    // 12 Historically Authentic Standalone Intermediary Artifacts (Jars, Papyrus Bundles, Uncial & Masoretic Codices, Scholarly Volumes)
    const volumeBumpMap = createSharedVolumeBumpMap();
    const creamPages = createCreamPageEdgesTextures();
    const intermediaryNodes: IntermediaryArtifactNode3D[] = INTERMEDIARY_SOURCES.map((src, idx) => {
      const node = buildIntermediaryArtifactMesh(src, idx, {
        softGlowTexture,
        volumeBumpMap,
        creamPages,
        parchment: scrollParchment,
        scrollSpiralCap: scrollCap,
        olivewood,
      });
      scene.add(node.group);
      return node;
    });

    const scrollCylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 28, 1, true);
    const scrollCapTopGeo = new THREE.CircleGeometry(0.498, 28);
    scrollCapTopGeo.rotateX(-Math.PI / 2);
    const scrollCapBottomGeo = new THREE.CircleGeometry(0.498, 28);
    scrollCapBottomGeo.rotateX(Math.PI / 2);
    const dowelShaftGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 14);
    const collarGeo = new THREE.CylinderGeometry(1.36, 1.44, 0.024, 16);
    const finialGeo = createFinialGeometry();
    const waistBandGeo = new THREE.CylinderGeometry(0.514, 0.514, 0.052, 28, 1, true);
    const waistKnotGeo = new THREE.BoxGeometry(0.05, 0.046, 0.04);
    const hitCylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 12);
    const unitHaloGeo = new THREE.PlaneGeometry(0.95, 1.45);

    const auroraRig = createAuroraProjectionRig(softGlowTexture);
    scene.add(auroraRig.group);

    // Compute data-driven scroll dimensions (Archetype + subtle Width = Length, Height = Source Age)
    const minVerseCount = sortedBooks.reduce(
      (acc, b) => Math.min(acc, b.verseCount),
      sortedBooks[0]?.verseCount ?? 13
    );
    const maxVerseCount = Math.max(
      minVerseCount + 1,
      sortedBooks.reduce((acc, b) => Math.max(acc, b.verseCount), 2461)
    );
    const minMedianAge = sortedBooks.reduce(
      (acc, b) => Math.min(acc, b.medianOldestSourceAgeYears),
      sortedBooks[0]?.medianOldestSourceAgeYears ?? 1676
    );
    const maxMedianAge = Math.max(
      minMedianAge + 1,
      sortedBooks.reduce((acc, b) => Math.max(acc, b.medianOldestSourceAgeYears), 2175)
    );

    const otCount = sortedBooks.filter((b) => b.testament === 'OT').length;

    const scrollMetrics = sortedBooks.map((book) => {
      const archetype = getScrollArchetype(book);
      const vNorm = THREE.MathUtils.clamp(
        (book.verseCount - minVerseCount) / (maxVerseCount - minVerseCount),
        0,
        1
      );
      const xzScale = 0.78 + Math.pow(vNorm, 0.48) * 0.46;

      const ageNorm = THREE.MathUtils.clamp(
        (book.medianOldestSourceAgeYears - minMedianAge) / (maxMedianAge - minMedianAge),
        0,
        1
      );
      // Normalized Blender scroll height (y in [-0.5, 0.5]) scaled cleanly to 0.74..1.14
      const yScale = 0.74 + ageNorm * 0.4;
      const scrollWidth = SCROLL_ARCHETYPE_BASE_WIDTH[archetype] * xzScale;
      const scrollHeight = yScale * 0.72;
      return { archetype, xzScale, yScale, scrollWidth, scrollHeight };
    });

    // Dynamic cumulative horizontal X positions so thick scrolls never collide
    const rawLineXs: number[] = [];
    let cursorX = 0;
    for (let i = 0; i < sortedBooks.length; i++) {
      const r = scrollMetrics[i].scrollWidth * 0.5;
      if (i === 0) {
        cursorX = 0;
      } else {
        const prevR = scrollMetrics[i - 1].scrollWidth * 0.5;
        const gap = i === otCount ? SCROLL_GAP + OT_NT_GAP : SCROLL_GAP;
        cursorX += prevR + gap + r;
      }
      rawLineXs.push(cursorX);
    }
    const totalLineSpan = rawLineXs.length > 0 ? rawLineXs[rawLineXs.length - 1] : 0;
    const centerOffsetX = -totalLineSpan * 0.5;

    const bookNodes: BookNode3D[] = sortedBooks.map((book, idx) => {
      const accentHex = getBookAccentHex(book);
      const accentColor = new THREE.Color(accentHex);
      const primaryTradition = getBookPrimaryTradition(book);
      const traditionHex = primaryTradition
        ? (TRADITION_META[primaryTradition]?.color ?? '#9C7327')
        : '#9C7327';
      const traditionColor = new THREE.Color(traditionHex);

      const { archetype, xzScale, yScale, scrollWidth, scrollHeight } = scrollMetrics[idx];
      const topTipLocalY = yScale * 0.5;
      const bottomTipLocalY = -topTipLocalY;

      const dowelRadius = THREE.MathUtils.clamp(scrollWidth * 0.145, 0.019, 0.042);
      const finialHeight = dowelRadius * 1.98;
      const protrude = Math.max(0.04, (yScale - scrollHeight) * 0.5 - finialHeight);
      const dowelShaftLen = scrollHeight + protrude * 2.0;
      const topFinialBaseY = scrollHeight * 0.5 + protrude;

      const parchmentMat = new THREE.MeshStandardMaterial({
        color: '#FFF6E8',
        map: scrollParchment.map,
        bumpMap: scrollParchment.bumpMap,
        bumpScale: 0.016,
        emissive: accentColor,
        emissiveIntensity: 0.04,
        roughness: 0.76,
        metalness: 0.04,
        transparent: true,
        opacity: 0,
      });

      const capMat = new THREE.MeshStandardMaterial({
        color: '#F5E5C6',
        map: scrollCap.map,
        bumpMap: scrollCap.bumpMap,
        bumpScale: 0.02,
        emissive: accentColor,
        emissiveIntensity: 0.03,
        roughness: 0.74,
        metalness: 0.04,
        transparent: true,
        opacity: 0,
      });

      const woodMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: olivewood.map,
        bumpMap: olivewood.bumpMap,
        bumpScale: 0.014,
        roughness: 0.56,
        metalness: 0.08,
        transparent: true,
        opacity: 0,
      });

      const brassMat = new THREE.MeshStandardMaterial({
        color: '#E0BA68',
        emissive: '#8B651E',
        emissiveIntensity: 0.12,
        roughness: 0.28,
        metalness: 0.84,
        transparent: true,
        opacity: 0,
      });

      const waistMat = new THREE.MeshStandardMaterial({
        color: traditionColor,
        emissive: traditionColor,
        emissiveIntensity: 0.18,
        roughness: 0.45,
        metalness: 0.14,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });

      const haloMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        map: softGlowTexture,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const hitMat = new THREE.MeshBasicMaterial({
        visible: false,
      });

      const group = new THREE.Group();
      const fallbackGroup = new THREE.Group();
      const glbContainer = new THREE.Group();

      const parchmentMesh = new THREE.Mesh(scrollCylGeo, parchmentMat);
      parchmentMesh.scale.set(scrollWidth, scrollHeight, scrollWidth);
      parchmentMesh.userData = { bookId: book.id };

      const topCapMesh = new THREE.Mesh(scrollCapTopGeo, capMat);
      topCapMesh.position.y = scrollHeight * 0.5 - 0.001;
      topCapMesh.scale.set(scrollWidth, 1, scrollWidth);
      topCapMesh.userData = { bookId: book.id };

      const bottomCapMesh = new THREE.Mesh(scrollCapBottomGeo, capMat);
      bottomCapMesh.position.y = -scrollHeight * 0.5 + 0.001;
      bottomCapMesh.scale.set(scrollWidth, 1, scrollWidth);
      bottomCapMesh.userData = { bookId: book.id };

      const dowelMesh = new THREE.Mesh(dowelShaftGeo, woodMat);
      dowelMesh.scale.set(dowelRadius, dowelShaftLen, dowelRadius);
      dowelMesh.userData = { bookId: book.id };

      const topCollarMesh = new THREE.Mesh(collarGeo, brassMat);
      topCollarMesh.position.y = scrollHeight * 0.5 + 0.012;
      topCollarMesh.scale.set(dowelRadius, 1, dowelRadius);
      topCollarMesh.userData = { bookId: book.id };

      const bottomCollarMesh = new THREE.Mesh(collarGeo, brassMat);
      bottomCollarMesh.position.y = -(scrollHeight * 0.5 + 0.012);
      bottomCollarMesh.scale.set(dowelRadius, 1, dowelRadius);
      bottomCollarMesh.userData = { bookId: book.id };

      const topFinialMesh = new THREE.Mesh(finialGeo, woodMat);
      topFinialMesh.position.y = topFinialBaseY;
      topFinialMesh.scale.set(dowelRadius, dowelRadius, dowelRadius);
      topFinialMesh.userData = { bookId: book.id };

      const bottomFinialMesh = new THREE.Mesh(finialGeo, woodMat);
      bottomFinialMesh.position.y = -topFinialBaseY;
      bottomFinialMesh.rotation.x = Math.PI;
      bottomFinialMesh.scale.set(dowelRadius, dowelRadius, dowelRadius);
      bottomFinialMesh.userData = { bookId: book.id };

      const waistBandMesh = new THREE.Mesh(waistBandGeo, waistMat);
      waistBandMesh.scale.set(scrollWidth, 1, scrollWidth);
      waistBandMesh.userData = { bookId: book.id };

      const waistKnotMesh = new THREE.Mesh(waistKnotGeo, waistMat);
      waistKnotMesh.position.set(0, 0, scrollWidth * 0.512);
      waistKnotMesh.rotation.z = 0.14;
      waistKnotMesh.userData = { bookId: book.id };

      fallbackGroup.add(
        parchmentMesh,
        topCapMesh,
        bottomCapMesh,
        dowelMesh,
        topCollarMesh,
        bottomCollarMesh,
        topFinialMesh,
        bottomFinialMesh,
        waistBandMesh,
        waistKnotMesh
      );

      const hitMesh = new THREE.Mesh(hitCylGeo, hitMat);
      const hitWidth = Math.max(0.28, scrollWidth * 1.24);
      hitMesh.scale.set(hitWidth, yScale * 1.08, hitWidth);
      hitMesh.userData = { bookId: book.id };

      const haloMesh = new THREE.Mesh(unitHaloGeo, haloMat);
      haloMesh.position.set(0, 0, -0.34);

      group.add(fallbackGroup, glbContainer, hitMesh, haloMesh);
      group.visible = false;
      scene.add(group);

      const lineX = rawLineXs[idx] + centerOffsetX;

      return {
        book,
        index: idx,
        archetype,
        group,
        fallbackGroup,
        glbContainer,
        hitMesh,
        haloMesh,
        fallbackMaterials: [parchmentMat, capMat, woodMat, brassMat, waistMat],
        parchmentFallbackMat: parchmentMat,
        waistFallbackMat: waistMat,
        glbMaterials: [],
        glbMaterialEntries: [],
        cordSealMaterials: [],
        haloMat,
        scrollWidth,
        scrollHeight,
        xzScale,
        yScale,
        topTipLocalY,
        bottomTipLocalY,
        lineX,
        lineY: LINE_Y,
        lineZ: 0,
        currentPos: new THREE.Vector3(0, 0, 0),
        traditionColor,
        accentColor,
        phase: idx * 0.47,
        usingGlb: false,
      };
    });

    const bookHitObjects: THREE.Object3D[] = bookNodes.map((n) => n.hitMesh);

    // Load all 3 Blender .glb scroll archetypes asynchronously and mount per book
    let glbDisposed = false;
    const gltfLoader = new GLTFLoader();
    const glbTemplates: THREE.Group[] = [];
    const sharedGlbMaterials = new Set<THREE.MeshStandardMaterial>();

    const cordTintBase = new THREE.Color('#FAF4E8');
    const sealTintBase = new THREE.Color('#F3E8D4');

    void Promise.all(
      (Object.keys(SCROLL_ARCHETYPE_URLS) as ScrollArchetype[]).map(async (archetype) => {
        const gltf = await gltfLoader.loadAsync(assetUrl(SCROLL_ARCHETYPE_URLS[archetype]));
        return [archetype, gltf.scene] as const;
      })
    )
      .then((loadedEntries) => {
        if (glbDisposed) {
          for (const [, tpl] of loadedEntries) {
            tpl.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.geometry?.dispose();
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                for (const m of mats) m?.dispose();
              }
            });
          }
          return;
        }

        const templateMap = new Map<ScrollArchetype, THREE.Group>();
        for (const [archetype, tpl] of loadedEntries) {
          templateMap.set(archetype, tpl);
          glbTemplates.push(tpl);
        }

        for (const node of bookNodes) {
          const tpl = templateMap.get(node.archetype);
          if (!tpl) continue;

          const instance = tpl.clone(true);
          instance.scale.set(node.xzScale, node.yScale, node.xzScale);
          const nodeMatMap = new Map<THREE.Material, THREE.MeshStandardMaterial>();

          instance.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            obj.userData = { bookId: node.book.id };

            const handleMat = (srcMat: THREE.Material): THREE.Material => {
              if (!(srcMat instanceof THREE.MeshStandardMaterial)) return srcMat;
              const existing = nodeMatMap.get(srcMat);
              if (existing) return existing;

              const cloned = srcMat.clone();
              const matName = srcMat.name || '';
              let role: 'parchment' | 'wood' | 'brass' | 'cord' | 'seal' = 'parchment';

              if (matName === 'CordMaterial') {
                role = 'cord';
                cloned.color.copy(cordTintBase).lerp(node.traditionColor, 0.82);
                cloned.emissive.copy(node.traditionColor).multiplyScalar(0.1);
                cloned.emissiveIntensity = 1.0;
                cloned.needsUpdate = true;
              } else if (matName === 'SealMaterial') {
                role = 'seal';
                cloned.color.copy(sealTintBase).lerp(node.traditionColor, 0.88);
                cloned.emissive.copy(node.traditionColor).multiplyScalar(0.12);
                cloned.emissiveIntensity = 1.0;
                cloned.needsUpdate = true;
              } else if (matName === 'AntiqueBrassMaterial') {
                role = 'brass';
              } else if (matName === 'WoodMaterial') {
                role = 'wood';
              }

              nodeMatMap.set(srcMat, cloned);
              sharedGlbMaterials.add(cloned);
              node.glbMaterials.push(cloned);
              node.glbMaterialEntries.push({
                mat: cloned,
                role,
                baseEmissive: cloned.emissive.clone(),
                baseEmissiveIntensity: cloned.emissiveIntensity,
              });
              if (role === 'cord' || role === 'seal') {
                node.cordSealMaterials.push({
                  mat: cloned,
                  baseEmissive: cloned.emissive.clone(),
                });
              }
              return cloned;
            };

            if (Array.isArray(obj.material)) {
              obj.material = obj.material.map(handleMat);
            } else if (obj.material) {
              obj.material = handleMat(obj.material);
            }
          });

          node.glbContainer.add(instance);
          node.usingGlb = true;
          node.fallbackGroup.visible = false;
        }
      })
      .catch((err) => {
        // Fallback procedural scrolls remain seamlessly active if GLB loading fails
        console.warn('GLB scroll model load fallback active:', err);
      });

    const minBookX = bookNodes[0]?.lineX ?? 0;
    const maxBookX = bookNodes[bookNodes.length - 1]?.lineX ?? 0;
    const lastOtNode = bookNodes[Math.max(0, otCount - 1)];
    const firstNtNode = bookNodes[Math.min(bookNodes.length - 1, otCount)];
    const dividerX =
      lastOtNode && firstNtNode
        ? (lastOtNode.lineX + firstNtNode.lineX) * 0.5
        : 0;

    // Subtle horizontal starlight rails & vertical OT | NT hairline divider
    const makeSegmentLine = (x1: number, x2: number, y: number, z: number, colorHex: string) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x1, y, z),
        new THREE.Vector3(x2, y, z),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      return { line, mat };
    };

    const otRail = makeSegmentLine(minBookX - 0.35, dividerX - 0.08, LINE_Y - 0.62, -0.18, '#F6C85F');
    const ntRail = makeSegmentLine(dividerX + 0.08, maxBookX + 0.35, LINE_Y - 0.62, -0.18, '#5EC2E6');

    const dividerGeo = new THREE.PlaneGeometry(0.022, 1.36);
    const dividerMat = new THREE.MeshBasicMaterial({
      map: hairlineTexture,
      color: '#FFFFFF',
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const dividerMesh = new THREE.Mesh(dividerGeo, dividerMat);
    dividerMesh.position.set(dividerX, LINE_Y, -0.04);
    scene.add(dividerMesh);

    // 10 Tradition Source Constellation Beacons + Weighted 3D Flow Arcs (Stage 1)
    interface BeaconNode3D {
      def: TraditionBeaconDef;
      index: number;
      group: THREE.Group;
      coreMesh: THREE.Mesh;
      coreMat: THREE.MeshStandardMaterial;
      ringMesh: THREE.Mesh;
      ringMat: THREE.MeshBasicMaterial;
      haloSprite: THREE.Sprite;
      haloMat: THREE.SpriteMaterial;
      hitMesh: THREE.Mesh;
      color: THREE.Color;
      worldPos: THREE.Vector3;
      screenX: number;
      screenY: number;
      isActive: boolean;
    }

    interface FlowArcEntry {
      tradition: ManuscriptTradition;
      tubeMesh: THREE.Mesh;
      tubeMat: THREE.MeshStandardMaterial;
      beadMesh: THREE.Mesh;
      beadMat: THREE.MeshBasicMaterial;
      curve: THREE.CatmullRomCurve3;
      speed: number;
      phase: number;
      baseOpacity: number;
      baseBeadOpacity: number;
    }

    const constellationGroup = new THREE.Group();
    constellationGroup.visible = false;
    scene.add(constellationGroup);

    const flowGroup = new THREE.Group();
    flowGroup.visible = false;
    scene.add(flowGroup);

    const beaconCoreGeo = new THREE.OctahedronGeometry(0.064, 0);
    const beaconRingGeo = new THREE.RingGeometry(0.092, 0.11, 24);
    const beaconHitGeo = new THREE.SphereGeometry(0.26, 8, 8);
    const sharedBeadGeo = new THREE.SphereGeometry(1, 10, 10);

    const beaconNodes: BeaconNode3D[] = TRADITION_BEACONS.map((def, index) => {
      const hex = getCosmicTraditionHex(def.tradition);
      const color = new THREE.Color(hex);
      const group = new THREE.Group();

      const coreMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.35,
        transparent: true,
        opacity: 0.85,
      });
      const coreMesh = new THREE.Mesh(beaconCoreGeo, coreMat);

      const ringMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(beaconRingGeo, ringMat);

      const haloMat = new THREE.SpriteMaterial({
        map: softGlowTexture,
        color,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.scale.set(0.36, 0.36, 1);

      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(beaconHitGeo, hitMat);
      hitMesh.userData = { tradition: def.tradition };

      group.add(coreMesh, ringMesh, haloSprite, hitMesh);
      constellationGroup.add(group);

      return {
        def,
        index,
        group,
        coreMesh,
        coreMat,
        ringMesh,
        ringMat,
        haloSprite,
        haloMat,
        hitMesh,
        color,
        worldPos: new THREE.Vector3(0, 2.5, -1.25),
        screenX: 0,
        screenY: 0,
        isActive: false,
      };
    });

    const beaconByTradition = new Map<ManuscriptTradition, BeaconNode3D>(
      beaconNodes.map((b) => [b.def.tradition, b])
    );
    const beaconHitObjects: THREE.Object3D[] = beaconNodes.map((b) => b.hitMesh);

    let activeFlowArcs: FlowArcEntry[] = [];
    let flowBuiltForBookId: string | null = null;
    let flowBuiltForTradition: ManuscriptTradition | null = null;
    let flowBuiltCamX = Number.NaN;
    let flowBuiltViewportKey = '';
    let lastFlowRebuildAt = 0;

    const clearFlowArcs = () => {
      for (const arc of activeFlowArcs) {
        arc.tubeMesh.geometry.dispose();
        arc.tubeMat.dispose();
        arc.beadMat.dispose();
        flowGroup.remove(arc.tubeMesh);
        flowGroup.remove(arc.beadMesh);
      }
      activeFlowArcs = [];
      flowBuiltForBookId = null;
      flowBuiltForTradition = null;
      flowBuiltCamX = Number.NaN;
      flowBuiltViewportKey = '';
    };

    const rebuildFlowArcs = (
      focusNode: BookNode3D | null,
      traditionFilter: ManuscriptTradition | null,
      camX: number,
      viewportKey: string,
      cullSpan: number
    ) => {
      clearFlowArcs();
      flowBuiltCamX = camX;
      flowBuiltViewportKey = viewportKey;
      lastFlowRebuildAt = performance.now();

      if (traditionFilter) {
        const beacon = beaconByTradition.get(traditionFilter);
        if (!beacon) return;
        flowBuiltForTradition = traditionFilter;

        const startPt = beacon.worldPos.clone().add(new THREE.Vector3(0, -0.08, 0.04));
        const color = beacon.color;
        let arcIdx = 0;

        for (const node of bookNodes) {
          if (Math.abs(node.lineX - camX) > cullSpan + 3.0) continue;
          const conn = getBookTraditionConnection(node.book, traditionFilter);
          if (!conn.connected) continue;

          const endPt = new THREE.Vector3(
            node.currentPos.x,
            node.currentPos.y + node.topTipLocalY * Math.max(0.85, node.group.scale.y) + 0.04,
            node.currentPos.z
          );
          const dx = startPt.x - endPt.x;
          const p1 = startPt.clone().lerp(endPt, 0.28);
          p1.y += 0.24;
          p1.x += dx * 0.08;
          p1.z += 0.22;
          const p2 = startPt.clone().lerp(endPt, 0.72);
          p2.y += 0.42;
          p2.z += 0.18;

          const curve = new THREE.CatmullRomCurve3([startPt, p1, p2, endPt]);
          const normWeight = THREE.MathUtils.clamp(conn.weight / 100, 0.06, 1);
          const radius = conn.isSecondary
            ? 0.008 + normWeight * 0.01
            : 0.012 + normWeight * 0.022;
          const opacity = conn.isSecondary
            ? 0.28 + normWeight * 0.2
            : 0.44 + normWeight * 0.38;

          const tubeGeo = new THREE.TubeGeometry(curve, 20, radius, 6, false);
          const tubeMat = new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: conn.isSecondary ? 0.28 : 0.48,
            roughness: 0.35,
            metalness: 0.08,
            transparent: true,
            opacity,
            depthWrite: false,
          });
          const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
          flowGroup.add(tubeMesh);

          const beadOpacity = Math.min(0.96, opacity + 0.25);
          const beadMat = new THREE.MeshBasicMaterial({
            color: '#FFF9EA',
            transparent: true,
            opacity: beadOpacity,
          });
          const beadMesh = new THREE.Mesh(sharedBeadGeo, beadMat);
          const beadScale = radius * 2.1;
          beadMesh.scale.set(beadScale, beadScale, beadScale);
          beadMesh.position.copy(startPt);
          flowGroup.add(beadMesh);

          activeFlowArcs.push({
            tradition: traditionFilter,
            tubeMesh,
            tubeMat,
            beadMesh,
            beadMat,
            curve,
            speed: conn.isSecondary ? 0.21 : 0.28 + normWeight * 0.14,
            phase: (arcIdx * 0.13) % 1,
            baseOpacity: opacity,
            baseBeadOpacity: beadOpacity,
          });
          arcIdx += 1;
        }
        return;
      }

      if (!focusNode) return;
      flowBuiltForBookId = focusNode.book.id;

      const connections = getBookSourceConnections(focusNode.book);
      if (connections.length === 0) return;

      const bookTop = new THREE.Vector3(
        focusNode.currentPos.x,
        focusNode.currentPos.y + focusNode.topTipLocalY * Math.max(1.0, focusNode.group.scale.y) + 0.05,
        focusNode.currentPos.z
      );

      connections.forEach((conn, idx) => {
        const beacon = beaconByTradition.get(conn.tradition);
        if (!beacon) return;

        const startPt = beacon.worldPos.clone().add(new THREE.Vector3(0, -0.08, 0.04));
        const endPt = bookTop.clone();
        const dx = startPt.x - endPt.x;

        const p1 = startPt.clone().lerp(endPt, 0.28);
        p1.y += 0.16;
        p1.x += dx * 0.12;
        p1.z += 0.22;
        const p2 = startPt.clone().lerp(endPt, 0.72);
        p2.y += 0.44;
        p2.x += dx * 0.06;
        p2.z += 0.26;

        const curve = new THREE.CatmullRomCurve3([startPt, p1, p2, endPt]);
        const normWeight = THREE.MathUtils.clamp(conn.weight / 100, 0.05, 1);
        const radius = conn.isSecondary
          ? 0.009 + normWeight * 0.011
          : 0.014 + normWeight * 0.028;
        const opacity = conn.isSecondary
          ? 0.28 + normWeight * 0.18
          : 0.46 + normWeight * 0.42;

        const tubeGeo = new THREE.TubeGeometry(curve, 28, radius, 7, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: beacon.color,
          emissive: beacon.color,
          emissiveIntensity: conn.isSecondary ? 0.3 : 0.56,
          roughness: 0.34,
          metalness: 0.06,
          transparent: true,
          opacity,
          depthWrite: false,
        });
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        flowGroup.add(tubeMesh);

        const beadOpacity = Math.min(0.98, opacity + 0.24);
        const beadMat = new THREE.MeshBasicMaterial({
          color: '#FFF9EA',
          transparent: true,
          opacity: beadOpacity,
        });
        const beadMesh = new THREE.Mesh(sharedBeadGeo, beadMat);
        const beadScale = radius * 2.15;
        beadMesh.scale.set(beadScale, beadScale, beadScale);
        beadMesh.position.copy(startPt);
        flowGroup.add(beadMesh);

        activeFlowArcs.push({
          tradition: conn.tradition,
          tubeMesh,
          tubeMat,
          beadMesh,
          beadMat,
          curve,
          speed: conn.isSecondary ? 0.2 : 0.26 + normWeight * 0.2,
          phase: (idx * 0.27) % 1,
          baseOpacity: opacity,
          baseBeadOpacity: beadOpacity,
        });
      });
    };

    // Stage 1 horizontal rail camera state (defaults to middle of the 66-book Bible)
    const middleBookNode =
      bookNodes[bookNodes.length <= 1 ? 0 : Math.floor(bookNodes.length / 2)] ?? bookNodes[0];
    const initialFocusId = selectedBookIdRef.current ?? middleBookNode?.book.id ?? 'genesis';
    const initialFocusNode =
      bookNodes.find((n) => n.book.id === initialFocusId) ?? middleBookNode ?? bookNodes[0];

    let railCamX = initialFocusNode ? initialFocusNode.lineX : 0;
    let railCamZ = EXPLODED_CAM_Z;
    let railTargetZ = EXPLODED_CAM_Z;
    let railVelX = 0;
    let railGlideX: number | null = null;
    let userZoomedInExploded = false;

    const entryStartCamPos = new THREE.Vector3(0, 0.45, 6.7);
    const entryStartLookTarget = new THREE.Vector3(0, 0, 0);
    const targetBibleCamPos = new THREE.Vector3(0, 0.45, 6.7);
    const EXPLODE_EXPAND_MS = 850;
    const EXPLODE_COLLAPSE_MS = 480;
    let explodeProgress = stageRef.current === 'bible' ? 0 : 1;
    let explodeAnimMode: 'idle' | 'expanding' | 'collapsing' = 'idle';
    let explodeAnimStartMs = 0;
    let explodeAnimFrom = explodeProgress;

    if (stageRef.current === 'exploded') {
      camera.position.set(railCamX, EXPLODED_CAM_Y, railCamZ);
      camera.lookAt(railCamX, EXPLODED_LOOK_Y, 0);
    }

    // Expose imperative glide & scrub methods to React UI
    glideToBookRef.current = (bookId: string, immediate = false) => {
      const target = bookNodes.find((n) => n.book.id === bookId);
      if (!target) return;
      railVelX = 0;
      userZoomedInExploded = false;
      railTargetZ = EXPLODED_CAM_Z;
      if (immediate) {
        railGlideX = null;
        railCamX = target.lineX;
      } else {
        railGlideX = target.lineX;
      }
    };

    scrubToProgressRef.current = (t: number, immediate = false) => {
      const clampedT = THREE.MathUtils.clamp(t, 0, 1);
      const rawTargetX = THREE.MathUtils.lerp(minBookX, maxBookX, clampedT);
      let nearestNode = bookNodes[0];
      let bestDist = Infinity;
      for (const n of bookNodes) {
        const d = Math.abs(n.lineX - rawTargetX);
        if (d < bestDist) {
          bestDist = d;
          nearestNode = n;
        }
      }
      railVelX = 0;
      dragVelX = 0;
      railGlideX = null;
      userZoomedInExploded = false;
      railTargetZ = EXPLODED_CAM_Z;
      stage1EntryBlendRef.current = 1;
      railCamX = immediate ? rawTargetX : (nearestNode?.lineX ?? rawTargetX);
    };

    startExplodeExpandRef.current = (now: number) => {
      entryStartCamPos.copy(camera.position);
      entryStartLookTarget.copy(controls.target);
      explodeAnimMode = 'expanding';
      explodeAnimStartMs = now;
      explodeAnimFrom = explodeProgress;
      stage1EntryBlendRef.current = 0;
    };

    const flushStage0ControlsMomentum = () => {
      const savedPos = camera.position.clone();
      controls.enableDamping = false;
      controls.target.set(0, 0, 0);
      controls.update();
      controls.enableDamping = true;
      camera.position.copy(savedPos);
    };

    resetStage0ControlsRef.current = () => {
      flushStage0ControlsMomentum();
    };

    // Raycaster & pointer/touch gesture state
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const activePointers = new Map<number, { x: number; y: number }>();
    const stage1OwnedPointers = new Set<number>();

    let dragStartX = 0;
    let dragStartY = 0;
    let dragLastX = 0;
    let dragLastY = 0;
    let dragLastTime = 0;
    let dragVelX = 0;
    let dragMoved = false;
    let pointerDownTime = 0;
    let pinchStartDist = 0;
    let pinchStartZ = EXPLODED_CAM_Z;
    let stage1PinchArmed = false;
    let gestureMaxPointers = 0;
    let lastBookTapAt = 0;
    let lastBookTapId: string | null = null;
    let lastStage1WheelZoomAt = 0;

    const triggerEnterExplodedFromBible = (now: number) => {
      if (pendingBibleToExplodedRef.current || stageRef.current !== 'bible') return;
      pendingBibleToExplodedRef.current = true;
      userInteractedStage0Ref.current = false;
      stage0AutoGlidingRef.current = false;

      // Capture exact Stage 0 camera framing BEFORE disabling & flushing OrbitControls
      entryStartCamPos.copy(camera.position);
      entryStartLookTarget.copy(controls.target);
      controls.enabled = false;
      flushStage0ControlsMomentum();

      // Hard-stop: zero all scroll/zoom velocities & lock Stage 1 until gesture release + settle
      railVelX = 0;
      dragVelX = 0;
      railGlideX = null;
      userZoomedInExploded = false;
      railTargetZ = EXPLODED_CAM_Z;
      railCamZ = EXPLODED_CAM_Z;
      pinchStartDist = 0;
      pinchStartZ = EXPLODED_CAM_Z;
      stage1PinchArmed = false;
      gestureMaxPointers = 0;
      stage1OwnedPointers.clear();
      flyingBookIdRef.current = null;
      lastStage1WheelZoomAt = 0;
      openBurstStartTRef.current = 0;
      currentGrowOpenTRef.current = 0;

      stage1EnteredFromBibleAtRef.current = now;
      stage1HardStopUntilRef.current = now + 1050;
      stage1MustReleaseTouchRef.current = activePointers.size > 0;
      stage1WheelBurstActiveRef.current = true;
      lastStage1WheelAtRef.current = now;

      // Initialize centered on selectedBookId (if any) or middle of the 66-book Bible
      const targetNode =
        (selectedBookIdRef.current
          ? bookNodes.find((n) => n.book.id === selectedBookIdRef.current)
          : undefined) ?? middleBookNode;
      if (targetNode) {
        railCamX = targetNode.lineX;
        focusedBookIdRef.current = targetNode.book.id;
        setFocusedBookId(targetNode.book.id);
        hologramBookIdRef.current = targetNode.book.id;
        setHologramBookId(targetNode.book.id);
      }

      explodeAnimMode = 'expanding';
      explodeAnimStartMs = now;
      explodeAnimFrom = explodeProgress;
      stage1EntryBlendRef.current = 0;

      void hapticLight();
      onChangeStageRef.current('exploded');
    };

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const { u, v } = clientPointToNormalizedLocal(
        clientX,
        clientY,
        rect,
        getActiveScreenRotation()
      );
      pointerNdc.x = u * 2 - 1;
      pointerNdc.y = -(v * 2 - 1);
    };

    const getWorldUnitsPerPixel = (zDist: number) => {
      const canvasW = Math.max(1, renderer.domElement.clientWidth || width);
      const halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const visW = 2 * zDist * halfV * camera.aspect;
      return visW / canvasW;
    };

    const handleControlsStart = () => {
      if (pendingBibleToExplodedRef.current || stageRef.current !== 'bible') return;
      userInteractedStage0Ref.current = true;
      stage0AutoGlidingRef.current = false;
    };
    controls.addEventListener('start', handleControlsStart);

    const handleWheel = (e: WheelEvent) => {
      if (activeIntermediarySourceIdRef.current) return;
      const now = performance.now();
      if (pendingBibleToExplodedRef.current) {
        e.preventDefault();
        lastStage1WheelAtRef.current = now;
        return;
      }

      const curStage = stageRef.current;
      if (curStage === 'bible') {
        userInteractedStage0Ref.current = true;
        stage0AutoGlidingRef.current = false;
        return;
      }
      if (curStage !== 'exploded') return;

      e.preventDefault();

      // Hard-stop wheel momentum & pinch-zoom carryover from Stage 0
      if (now < stage1HardStopUntilRef.current) {
        lastStage1WheelAtRef.current = now;
        return;
      }
      if (stage1WheelBurstActiveRef.current) {
        if (now - lastStage1WheelAtRef.current < 240) {
          lastStage1WheelAtRef.current = now;
          return;
        }
        stage1WheelBurstActiveRef.current = false;
      }

      if (flyingBookIdRef.current !== null) {
        return;
      }

      stage1EntryBlendRef.current = 1;

      if (e.ctrlKey || e.metaKey) {
        // Fresh deliberate trackpad pinch or Ctrl+wheel zoom in Stage 1
        railTargetZ = THREE.MathUtils.clamp(
          railTargetZ + e.deltaY * 0.026,
          MIN_EXPLODED_Z,
          MAX_EXPLODED_Z
        );
        userZoomedInExploded = true;
        lastStage1WheelZoomAt = now;
      } else {
        // Map BOTH deltaX and deltaY to smooth horizontal panning
        const modeScale = e.deltaMode === 1 ? 26 : e.deltaMode === 2 ? 260 : 1;
        const rawDelta = (e.deltaX + e.deltaY) * modeScale;
        const worldPerPx = getWorldUnitsPerPixel(railCamZ);
        const base = railGlideX ?? railCamX;
        railGlideX = THREE.MathUtils.clamp(
          base + rawDelta * worldPerPx * 1.15,
          minBookX,
          maxBookX
        );
        railVelX = 0;
      }
    };
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });

    const handlePointerDown = (e: PointerEvent) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = performance.now();
      pointerDownTime = now;

      if (activeIntermediarySourceIdRef.current) {
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        dragLastX = e.clientX;
        dragLastY = e.clientY;
        dragMoved = false;
        if (activePointers.size === 1) {
          intermediaryDraggingRef.current = true;
          renderer.domElement.style.cursor = 'grabbing';
        }
        return;
      }

      if (pendingBibleToExplodedRef.current || stageRef.current !== 'exploded') {
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        return;
      }

      if (stage1MustReleaseTouchRef.current || flyingBookIdRef.current !== null) {
        return;
      }

      stage1OwnedPointers.add(e.pointerId);
      gestureMaxPointers = Math.max(gestureMaxPointers, activePointers.size);
      if (now >= stage1HardStopUntilRef.current) {
        stage1EntryBlendRef.current = 1;
      }

      if (activePointers.size === 1) {
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        dragLastX = e.clientX;
        dragLastY = e.clientY;
        dragLastTime = now;
        dragVelX = 0;
        dragMoved = false;
        railGlideX = null;
        railVelX = 0;
        stage1PinchArmed = false;
      } else if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        pinchStartDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        pinchStartZ = railCamZ;
        railTargetZ = railCamZ;
        dragMoved = true;
        railVelX = 0;
        stage1PinchArmed =
          now >= stage1HardStopUntilRef.current &&
          !stage1MustReleaseTouchRef.current &&
          stage1OwnedPointers.size >= 2;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const curIntermediaryId = activeIntermediarySourceIdRef.current;
      if (curIntermediaryId) {
        if (activePointers.has(e.pointerId)) {
          activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (activePointers.size === 1) {
            const { dx, dy } = toRotatedDelta(
              e.clientX - dragLastX,
              e.clientY - dragLastY,
              getActiveScreenRotation()
            );
            if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 4) {
              dragMoved = true;
            }
            intermediaryDragYawRef.current += dx * 0.011;
            intermediaryDragPitchRef.current = THREE.MathUtils.clamp(
              intermediaryDragPitchRef.current + dy * 0.0085,
              -0.75,
              0.75
            );
            dragLastX = e.clientX;
            dragLastY = e.clientY;
          }
        } else if (e.pointerType === 'mouse') {
          renderer.domElement.style.cursor = 'grab';
        }
        return;
      }

      const curStage = stageRef.current;
      if (pendingBibleToExplodedRef.current) {
        if (activePointers.has(e.pointerId)) {
          activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        return;
      }

      if (curStage === 'exploded' && activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (
          stage1MustReleaseTouchRef.current ||
          !stage1OwnedPointers.has(e.pointerId) ||
          flyingBookIdRef.current !== null
        ) {
          return;
        }

        const now = performance.now();
        if (activePointers.size === 1 && gestureMaxPointers <= 1) {
          if (now - stage1EnteredFromBibleAtRef.current < 650) {
            dragLastX = e.clientX;
            dragLastY = e.clientY;
            dragLastTime = now;
            return;
          }

          const { dx } = toRotatedDelta(
            e.clientX - dragLastX,
            e.clientY - dragLastY,
            getActiveScreenRotation()
          );
          if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 5) {
            dragMoved = true;
          }

          const worldPerPx = getWorldUnitsPerPixel(railCamZ);
          const outOfBounds = railCamX < minBookX || railCamX > maxBookX;
          const resistance = outOfBounds ? 0.32 : 1.0;
          const deltaWorld = -dx * worldPerPx * resistance;
          railCamX += deltaWorld;

          const dtMove = Math.max(0.005, (now - dragLastTime) / 1000);
          const instVel = deltaWorld / dtMove;
          dragVelX = dragVelX * 0.45 + instVel * 0.55;
          dragLastX = e.clientX;
          dragLastY = e.clientY;
          dragLastTime = now;
        } else if (activePointers.size === 2 && stage1PinchArmed) {
          const pts = Array.from(activePointers.values());
          const curDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
          railTargetZ = THREE.MathUtils.clamp(
            pinchStartZ * (pinchStartDist / curDist),
            MIN_EXPLODED_Z,
            MAX_EXPLODED_Z
          );
          userZoomedInExploded = true;
          lastStage1WheelZoomAt = 0;
        }
        return;
      }

      if (e.pointerType !== 'mouse') {
        hoveredBookIdRef.current = null;
        hoveredIntermediaryIdRef.current = null;
        return;
      }

      if (curStage === 'bible') {
        hoveredIntermediaryIdRef.current = null;
        hoveredBookIdRef.current = null;
        updateNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, camera);
        const bibleHits = raycaster.intersectObjects(bibleRig.hitMeshes, false);
        renderer.domElement.style.cursor = bibleHits.length > 0 ? 'pointer' : 'grab';
        return;
      }

      if (curStage !== 'exploded') {
        hoveredBookIdRef.current = null;
        hoveredIntermediaryIdRef.current = null;
        return;
      }
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const beaconHits = raycaster.intersectObjects(beaconHitObjects, false);
      if (beaconHits.length > 0) {
        hoveredBookIdRef.current = null;
        hoveredIntermediaryIdRef.current = null;
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      const hits = raycaster.intersectObjects(bookHitObjects, false);
      const hitBookId = (hits[0]?.object?.userData?.bookId as string | undefined) ?? null;
      hoveredBookIdRef.current = hitBookId;
      hoveredIntermediaryIdRef.current = null;
      renderer.domElement.style.cursor = hitBookId ? 'pointer' : 'grab';
    };

    const handlePointerUp = (e: PointerEvent) => {
      const wasTracked = activePointers.has(e.pointerId);
      activePointers.delete(e.pointerId);
      const wasOwnedInStage1 = stage1OwnedPointers.delete(e.pointerId);

      if (activeIntermediarySourceIdRef.current) {
        if (activePointers.size === 0) {
          intermediaryDraggingRef.current = false;
          renderer.domElement.style.cursor = 'grab';
        }
        return;
      }

      if (pendingBibleToExplodedRef.current) {
        if (activePointers.size === 0) {
          stage1MustReleaseTouchRef.current = false;
          dragVelX = 0;
          railVelX = 0;
          dragMoved = false;
          gestureMaxPointers = 0;
          stage1PinchArmed = false;
        }
        return;
      }

      const curStage = stageRef.current;

      if (curStage === 'bible') {
        if (!wasTracked) return;
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        const dist = Math.hypot(dx, dy);
        const elapsed = performance.now() - pointerDownTime;
        if (dist > 10 || elapsed > 480) return;

        updateNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(bibleRig.hitMeshes, false);
        if (hits.length > 0) {
          triggerEnterExplodedFromBible(performance.now());
        }
        return;
      }

      if (curStage === 'exploded' && stage1MustReleaseTouchRef.current) {
        if (activePointers.size === 0) {
          stage1MustReleaseTouchRef.current = false;
          dragVelX = 0;
          railVelX = 0;
          dragMoved = false;
          gestureMaxPointers = 0;
          stage1PinchArmed = false;
          stage1OwnedPointers.clear();
        }
        return;
      }

      if (curStage === 'exploded' && wasTracked) {
        const now = performance.now();
        const stageAgeNow = now - stageEnteredAtRef.current;

        // If a 2-finger pinch ends (dropping below 2 pointers), evaluate threshold or spring back
        if (stage1PinchArmed && activePointers.size < 2) {
          stage1PinchArmed = false;
          if (
            userZoomedInExploded &&
            now >= stage1HardStopUntilRef.current &&
            stageAgeNow > 1050 &&
            !flyingBookIdRef.current
          ) {
            if (railTargetZ <= ZOOM_OPEN_THRESHOLD || railCamZ <= ZOOM_OPEN_THRESHOLD) {
              userZoomedInExploded = false;
              if (focusedBookIdRef.current) {
                openBookWithFlight(focusedBookIdRef.current, ZOOM_OPEN_BURST_MS);
              }
            } else if (railTargetZ >= ZOOM_CLOSE_THRESHOLD || railCamZ >= ZOOM_CLOSE_THRESHOLD) {
              userZoomedInExploded = false;
              railTargetZ = EXPLODED_CAM_Z;
              void hapticLight();
              onSelectBookRef.current(null);
              onChangeStageRef.current('bible');
            } else {
              // Released pinch before crossing open/close threshold -> spring back to resting size
              userZoomedInExploded = false;
              railTargetZ = EXPLODED_CAM_Z;
            }
          } else {
            userZoomedInExploded = false;
            railTargetZ = EXPLODED_CAM_Z;
          }
        }

        if (activePointers.size > 0) {
          return;
        }

        const wasSinglePointerGesture = gestureMaxPointers <= 1;
        gestureMaxPointers = 0;
        stage1PinchArmed = false;
        stage1OwnedPointers.clear();

        if (!wasOwnedInStage1 || flyingBookIdRef.current !== null) return;

        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        const dist = Math.hypot(dx, dy);
        const elapsed = now - pointerDownTime;

        if (!dragMoved && wasSinglePointerGesture && dist <= 10 && elapsed <= 450) {
          if (now < stage1HardStopUntilRef.current) {
            return;
          }
          updateNdc(e.clientX, e.clientY);
          raycaster.setFromCamera(pointerNdc, camera);
          const beaconHits = raycaster.intersectObjects(beaconHitObjects, false);
          const hitTradition = beaconHits[0]?.object?.userData?.tradition as
            | ManuscriptTradition
            | undefined;
          if (hitTradition) {
            void hapticSelection();
            setHighlightedTradition(null);
            setActiveTraditionFilter((prev) => (prev === hitTradition ? null : hitTradition));
            return;
          }

          const hits = raycaster.intersectObjects(bookHitObjects, false);
          const hitBookId = hits[0]?.object?.userData?.bookId as string | undefined;
          if (hitBookId) {
            const hitNode = bookNodes.find((n) => n.book.id === hitBookId);
            const isAlreadyCentered =
              hitBookId === focusedBookIdRef.current &&
              hitNode !== undefined &&
              Math.abs(hitNode.lineX - railCamX) < Math.max(0.24, hitNode.scrollWidth + SCROLL_GAP) * 0.56;
            const isDoubleTap = now - lastBookTapAt < 360 && lastBookTapId === hitBookId;

            lastBookTapAt = now;
            lastBookTapId = hitBookId;

            if (isAlreadyCentered || isDoubleTap) {
              openBookWithFlight(hitBookId, TAP_OPEN_BURST_MS);
            } else if (hitNode) {
              void hapticSelection();
              railVelX = 0;
              railGlideX = hitNode.lineX;
            }
          }
        } else if (dragMoved && wasSinglePointerGesture) {
          // Release into silky inertial momentum
          const staleMs = now - dragLastTime;
          railVelX = staleMs > 90 ? 0 : THREE.MathUtils.clamp(dragVelX, -26, 26);
        }
      }
    };

    const handlePointerLeave = () => {
      hoveredBookIdRef.current = null;
      hoveredIntermediaryIdRef.current = null;
      intermediaryDraggingRef.current = false;
      renderer.domElement.style.cursor =
        activeIntermediarySourceIdRef.current || stageRef.current === 'exploded' ? 'grab' : 'default';
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    setIsCompactHeight(height <= 520);
    measureSafeBoundsRef.current();

    // ResizeObserver for clean responsive sizing
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      setIsCompactHeight(h <= 520);
      measureSafeBoundsRef.current();
    });
    resizeObserver.observe(container);

    // Pre-compile shaders at startup so opening the 66-book shelf has zero frame hitch
    if (bookNodes[0]) {
      bookNodes[0].group.visible = true;
      renderer.compile(scene, camera);
      bookNodes[0].group.visible = stageRef.current !== 'bible';
    }

    // Animation loop state
    let rafId = 0;
    let lastTime = performance.now();
    let scrollDimProgress =
      stageRef.current === 'scroll' || stageRef.current === 'overview' ? 1 : 0;
    let intermediaryFocusBlend = activeIntermediarySourceIdRef.current ? 1 : 0;
    let heroAutoYaw = 0;
    let lastAbbrSignature = '';
    let lastBeaconSignature = '';
    let auroraSnapNeeded = true;
    let currentExplodedLookY = EXPLODED_LOOK_Y;
    let currentExplodedCamY = EXPLODED_CAM_Y;

    const tempVec = new THREE.Vector3();
    const camForward = new THREE.Vector3();
    const zeroVec = new THREE.Vector3(0, 0, 0);
    const scratchTargetScale = new THREE.Vector3();
    const scratchDesiredCam = new THREE.Vector3();
    const scratchAuroraPos = new THREE.Vector3();
    const goldRimColor = new THREE.Color('#F6C85F');

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const animate = (now: number) => {
      const rawStage = stageRef.current;
      const curIntermediaryId = activeIntermediarySourceIdRef.current;
      const isIntermediaryFocus = Boolean(curIntermediaryId);
      if (rawStage === 'overview' && !isIntermediaryFocus) {
        rafId = 0;
        return;
      }

      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsedSec = now * 0.001;

      const curStage: CosmicStage =
        pendingBibleToExplodedRef.current && rawStage === 'bible' ? 'exploded' : rawStage;
      const curSelectedId = selectedBookIdRef.current;
      const curFlyingId = flyingBookIdRef.current;

      // Clear Stage 0 -> Stage 1 wheel burst gate automatically once quiet window elapses
      if (
        stage1WheelBurstActiveRef.current &&
        now >= stage1HardStopUntilRef.current &&
        now - lastStage1WheelAtRef.current >= 240
      ) {
        stage1WheelBurstActiveRef.current = false;
      }

      const activeCanvasW = Math.max(260, renderer.domElement.clientWidth || width);
      const activeCanvasH = Math.max(220, renderer.domElement.clientHeight || height);
      const { topSafePx, bottomSafePx } = safeBoundsRef.current;
      const openTop = THREE.MathUtils.clamp(topSafePx, 40, Math.max(48, activeCanvasH * 0.25));
      const openBottom = Math.max(
        openTop + 108,
        activeCanvasH - THREE.MathUtils.clamp(bottomSafePx, 88, activeCanvasH * 0.52)
      );
      const openBandH = openBottom - openTop;

      const halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const effectiveDefaultCamZ =
        openBandH < 320
          ? THREE.MathUtils.lerp(
              8.9,
              EXPLODED_CAM_Z,
              THREE.MathUtils.clamp((openBandH - 200) / 120, 0, 1)
            )
          : EXPLODED_CAM_Z;
      if (!userZoomedInExploded && !curFlyingId && curStage === 'exploded') {
        railTargetZ = effectiveDefaultCamZ;
      }

      // If wheel-zoom pauses before crossing open/close threshold, smoothly spring back to resting size
      if (
        curStage === 'exploded' &&
        userZoomedInExploded &&
        !stage1PinchArmed &&
        activePointers.size < 2 &&
        lastStage1WheelZoomAt > 0 &&
        now - lastStage1WheelZoomAt > 380 &&
        !curFlyingId
      ) {
        if (railTargetZ <= ZOOM_OPEN_THRESHOLD) {
          if (
            !stage1MustReleaseTouchRef.current &&
            !stage1WheelBurstActiveRef.current &&
            now >= stage1HardStopUntilRef.current &&
            now - stageEnteredAtRef.current > 1050 &&
            focusedBookIdRef.current
          ) {
            userZoomedInExploded = false;
            lastStage1WheelZoomAt = 0;
            openBookWithFlight(focusedBookIdRef.current, ZOOM_OPEN_BURST_MS);
          }
        } else if (railTargetZ >= ZOOM_CLOSE_THRESHOLD) {
          if (
            !stage1MustReleaseTouchRef.current &&
            !stage1WheelBurstActiveRef.current &&
            now >= stage1HardStopUntilRef.current &&
            now - stageEnteredAtRef.current > 1050
          ) {
            userZoomedInExploded = false;
            lastStage1WheelZoomAt = 0;
            railTargetZ = effectiveDefaultCamZ;
            void hapticLight();
            onSelectBookRef.current(null);
            onChangeStageRef.current('bible');
          }
        } else {
          userZoomedInExploded = false;
          lastStage1WheelZoomAt = 0;
          railTargetZ = effectiveDefaultCamZ;
        }
      }

      const camPitchOffsetY = railCamZ * EXPLODED_CAM_PITCH_TAN;
      const camDistToLine = Math.hypot(camPitchOffsetY, railCamZ);
      const cosPitch = railCamZ / Math.max(0.01, camDistToLine);

      const focusZDist = Math.max(2.5, camDistToLine - 0.44 * cosPitch);
      const focusVisH = 2 * focusZDist * halfFovTan;
      const estScrollHalfPx = (0.58 / Math.max(0.1, focusVisH)) * activeCanvasH;
      const pillClearancePx =
        openBandH > 310
          ? Math.round(THREE.MathUtils.clamp(openBandH * 0.135, 36, 74))
          : 22;
      const desiredScrollScreenY = Math.max(
        openTop + openBandH * 0.52,
        openBottom - pillClearancePx - estScrollHalfPx
      );
      const targetNdcY = 1 - 2 * (desiredScrollScreenY / activeCanvasH);
      const halfVisHAtLine = Math.max(1, camDistToLine) * halfFovTan;
      const targetExplodedLookY = LINE_Y - (targetNdcY * halfVisHAtLine) / Math.max(0.5, cosPitch);
      const targetExplodedCamY = targetExplodedLookY + camPitchOffsetY;

      if (stage1EntryBlendRef.current < 0.02) {
        currentExplodedLookY = targetExplodedLookY;
        currentExplodedCamY = targetExplodedCamY;
      } else {
        const camYBlend = 1 - Math.exp(-12 * dt);
        currentExplodedLookY += (targetExplodedLookY - currentExplodedLookY) * camYBlend;
        currentExplodedCamY += (targetExplodedCamY - currentExplodedCamY) * camYBlend;
      }

      // 1. Starfield slow cosmic drift + subtle horizontal parallax
      for (const layer of starLayers) {
        layer.points.rotation.y += layer.rotSpeedY * dt;
        layer.points.rotation.x += layer.rotSpeedX * dt;
      }

      // 2. Smooth 850ms cubic/quintic scroll fan-out & intermediary focus progress
      if (curStage === 'bible') {
        if (explodeProgress > 0.001) {
          if (explodeAnimMode !== 'collapsing') {
            explodeAnimMode = 'collapsing';
            explodeAnimStartMs = now;
            explodeAnimFrom = explodeProgress;
          }
          const dur = prefersReducedMotion ? 120 : EXPLODE_COLLAPSE_MS;
          const rawT = THREE.MathUtils.clamp((now - explodeAnimStartMs) / dur, 0, 1);
          const eased = 1 - Math.pow(1 - rawT, 3);
          explodeProgress = THREE.MathUtils.lerp(explodeAnimFrom, 0, eased);
          if (rawT >= 1) {
            explodeProgress = 0;
            explodeAnimMode = 'idle';
          }
        } else {
          explodeProgress = 0;
          explodeAnimMode = 'idle';
        }
      } else if (explodeAnimMode === 'expanding') {
        const dur = prefersReducedMotion ? 160 : EXPLODE_EXPAND_MS;
        const rawT = THREE.MathUtils.clamp((now - explodeAnimStartMs) / dur, 0, 1);
        const eased = 1 - Math.pow(1 - rawT, 3.6);
        explodeProgress = THREE.MathUtils.lerp(explodeAnimFrom, 1, eased);
        stage1EntryBlendRef.current = eased;
        if (rawT >= 1) {
          explodeProgress = 1;
          stage1EntryBlendRef.current = 1;
          explodeAnimMode = 'idle';
        }
      } else if (explodeProgress < 0.999) {
        explodeProgress += (1 - explodeProgress) * (1 - Math.exp(-9.0 * dt));
        if (explodeProgress > 0.995) explodeProgress = 1;
      }

      const targetScrollDim = curStage === 'scroll' || curStage === 'overview' ? 1 : 0;
      scrollDimProgress += (targetScrollDim - scrollDimProgress) * (1 - Math.exp(-5.0 * dt));

      const targetFocus = isIntermediaryFocus ? 1 : 0;
      intermediaryFocusBlend += (targetFocus - intermediaryFocusBlend) * (1 - Math.exp(-7.5 * dt));

      // 3. Camera behavior by stage & standalone intermediary focus
      const stageAgeMs = now - stageEnteredAtRef.current;
      let growOpenT = 0;

      if (isIntermediaryFocus) {
        controls.enabled = false;
        const focusCamX = curStage === 'bible' ? 0 : railCamX;
        scratchDesiredCam.set(focusCamX, 0, 5.2);
        camera.position.lerp(scratchDesiredCam, 1 - Math.exp(-7.8 * dt));
        camera.lookAt(focusCamX, 0, 0);
      } else if (curStage === 'bible') {
        controls.enabled = true;
        if (stage0AutoGlidingRef.current) {
          camera.position.lerp(targetBibleCamPos, 1 - Math.exp(-5.2 * dt));
          controls.target.lerp(zeroVec, 1 - Math.exp(-5.8 * dt));
          if (camera.position.distanceTo(targetBibleCamPos) < 0.08) {
            stage0AutoGlidingRef.current = false;
          }
        }
        controls.update();

        const camDist = camera.position.distanceTo(controls.target);
        const minStage0DwellMs = stage0ReturnedFromExplodedRef.current ? 550 : 120;
        if (userInteractedStage0Ref.current && stageAgeMs > minStage0DwellMs && camDist < 4.25) {
          triggerEnterExplodedFromBible(now);
        }
      } else {
        controls.enabled = false;

        if (curStage === 'exploded') {
          const flyingTargetNode = curFlyingId
            ? bookNodes.find((n) => n.book.id === curFlyingId) ?? null
            : null;
          const zoomLockedNode =
            flyingTargetNode ??
            (userZoomedInExploded && railTargetZ < effectiveDefaultCamZ
              ? bookNodes.find((n) => n.book.id === focusedBookIdRef.current) ?? null
              : null);

          // Update horizontal rail X
          if (flyingTargetNode) {
            railGlideX = null;
            railVelX = 0;
            railCamX += (flyingTargetNode.lineX - railCamX) * (1 - Math.exp(-14.0 * dt));
          } else if (railGlideX !== null) {
            railCamX += (railGlideX - railCamX) * (1 - Math.exp(-11.0 * dt));
            if (Math.abs(railGlideX - railCamX) < 0.004) {
              railCamX = railGlideX;
              railGlideX = null;
            }
          } else if (zoomLockedNode) {
            railVelX = 0;
            railCamX += (zoomLockedNode.lineX - railCamX) * (1 - Math.exp(-10.5 * dt));
          } else if (activePointers.size === 0 || stage1MustReleaseTouchRef.current) {
            railCamX += railVelX * dt;
            railVelX *= Math.exp(-3.8 * dt);
            if (Math.abs(railVelX) < 0.02) railVelX = 0;

            // Rubber-band clamp beyond Genesis / Revelation
            if (railCamX < minBookX) {
              railCamX += (minBookX - railCamX) * (1 - Math.exp(-12 * dt));
              railVelX *= 0.72;
            } else if (railCamX > maxBookX) {
              railCamX += (maxBookX - railCamX) * (1 - Math.exp(-12 * dt));
              railVelX *= 0.72;
            } else if (railVelX === 0 && bookNodes.length > 0) {
              // Subtle gentle magnetic settle onto centered scroll
              let nearestX = railCamX;
              let bestDist = Infinity;
              for (const n of bookNodes) {
                const d = Math.abs(n.lineX - railCamX);
                if (d < bestDist) {
                  bestDist = d;
                  nearestX = n.lineX;
                }
              }
              if (bestDist < (SCROLL_GAP + 0.22) * 0.45) {
                railCamX += (nearestX - railCamX) * (1 - Math.exp(-3.8 * dt));
              }
            }
          }

          // Compute unified grow-bigger-and-open progress (0 = resting Stage 1, 1 = opened into Reading Mode)
          if (curFlyingId) {
            const dur = Math.max(16, openBurstDurationMsRef.current);
            const rawBurst = THREE.MathUtils.clamp((now - openBurstStartMsRef.current) / dur, 0, 1);
            const easedBurst =
              rawBurst < 0.5
                ? 4 * rawBurst * rawBurst * rawBurst
                : 1 - Math.pow(-2 * rawBurst + 2, 3) / 2;
            growOpenT = THREE.MathUtils.lerp(openBurstStartTRef.current, 1, easedBurst);
            const targetBurstZ = THREE.MathUtils.lerp(
              effectiveDefaultCamZ,
              OPEN_BURST_END_Z,
              growOpenT
            );
            railTargetZ = targetBurstZ;
            railCamZ += (targetBurstZ - railCamZ) * (1 - Math.exp(-18.0 * dt));
          } else {
            const zLerpRate = stage1PinchArmed ? 14.0 : 10.5;
            railCamZ += (railTargetZ - railCamZ) * (1 - Math.exp(-zLerpRate * dt));

            if (
              userZoomedInExploded &&
              !stage1MustReleaseTouchRef.current &&
              !stage1WheelBurstActiveRef.current &&
              now >= stage1HardStopUntilRef.current &&
              stageAgeMs > 1050
            ) {
              const zoomSpan = Math.max(1.2, effectiveDefaultCamZ - ZOOM_OPEN_THRESHOLD);
              const zoomFrac = THREE.MathUtils.clamp(
                (effectiveDefaultCamZ - railCamZ) / zoomSpan,
                0,
                1
              );
              growOpenT = zoomFrac * 0.72;
            }
          }

          const focusCenterY = zoomLockedNode?.lineY ?? LINE_Y;
          const openCamLookY = THREE.MathUtils.lerp(
            currentExplodedLookY,
            focusCenterY + 0.16,
            growOpenT * 0.85
          );
          const openCamPosY = THREE.MathUtils.lerp(
            currentExplodedCamY,
            focusCenterY + 0.34,
            growOpenT * 0.85
          );

          if (stage1EntryBlendRef.current < 0.996) {
            const p = THREE.MathUtils.clamp(stage1EntryBlendRef.current, 0, 1);
            camera.position.set(
              THREE.MathUtils.lerp(entryStartCamPos.x, railCamX, p),
              THREE.MathUtils.lerp(entryStartCamPos.y, openCamPosY, p),
              THREE.MathUtils.lerp(entryStartCamPos.z, railCamZ, p)
            );
            camera.lookAt(
              THREE.MathUtils.lerp(entryStartLookTarget.x, railCamX, p),
              THREE.MathUtils.lerp(entryStartLookTarget.y, openCamLookY, p),
              THREE.MathUtils.lerp(entryStartLookTarget.z, 0, p)
            );
          } else if (intermediaryFocusBlend > 0.02) {
            scratchDesiredCam.set(railCamX, openCamPosY, railCamZ);
            camera.position.lerp(scratchDesiredCam, 1 - Math.exp(-9.0 * dt));
            camera.lookAt(camera.position.x, openCamLookY, 0);
          } else {
            camera.position.set(railCamX, openCamPosY, railCamZ);
            camera.lookAt(camera.position.x, openCamLookY, 0);
          }

          // Check fresh deliberate pinch/wheel-to-zoom thresholds in Stage 1 AFTER hard-stop settle + release
          if (
            userZoomedInExploded &&
            !stage1MustReleaseTouchRef.current &&
            !stage1WheelBurstActiveRef.current &&
            now >= stage1HardStopUntilRef.current &&
            stageAgeMs > 1050 &&
            !curFlyingId &&
            Math.abs(railCamZ - effectiveDefaultCamZ) > 1.7
          ) {
            if (railCamZ <= ZOOM_OPEN_THRESHOLD) {
              userZoomedInExploded = false;
              lastStage1WheelZoomAt = 0;
              if (focusedBookIdRef.current) {
                currentGrowOpenTRef.current = growOpenT;
                openBookWithFlight(focusedBookIdRef.current, ZOOM_OPEN_BURST_MS);
              }
            } else if (railCamZ >= ZOOM_CLOSE_THRESHOLD) {
              userZoomedInExploded = false;
              lastStage1WheelZoomAt = 0;
              railTargetZ = effectiveDefaultCamZ;
              void hapticLight();
              onSelectBookRef.current(null);
              onChangeStageRef.current('bible');
            }
          }
        } else {
          // Stage 2 ('scroll'): gentle pullback for ambient starfield backdrop
          scratchDesiredCam.set(railCamX, currentExplodedCamY + 0.15, railCamZ + 2.4);
          camera.position.lerp(scratchDesiredCam, 1 - Math.exp(-4.8 * dt));
          camera.lookAt(camera.position.x, currentExplodedLookY, 0);
        }
      }

      currentGrowOpenTRef.current = growOpenT;

      // Keep starfield parallax & hero studio lights synced
      starGroup.position.x = camera.position.x * 0.72;
      underFillLight.position.x = camera.position.x + 1.6;
      foundationGlowLight.intensity = 0;
      heroSpotLight.position.set(camera.position.x + 1.5, 2.35, 3.8);
      heroSpotLight.intensity = intermediaryFocusBlend * 2.55;

      // 4. Determine auto-focused center scroll & hovered scroll in Stage 1
      let activeFocusNode: BookNode3D | null = null;
      let hoveredNode: BookNode3D | null = null;
      const curHoveredId = hoveredBookIdRef.current;

      if (bookNodes.length > 0) {
        let bestDist = Infinity;
        const refX = curStage === 'exploded' ? railCamX : camera.position.x;
        for (const n of bookNodes) {
          const d = Math.abs(n.lineX - refX);
          if (d < bestDist) {
            bestDist = d;
            activeFocusNode = n;
          }
          if (curHoveredId && n.book.id === curHoveredId) {
            hoveredNode = n;
          }
        }
        if (
          curStage === 'exploded' &&
          !isIntermediaryFocus &&
          activeFocusNode &&
          !curFlyingId &&
          !userZoomedInExploded &&
          activeFocusNode.book.id !== focusedBookIdRef.current
        ) {
          focusedBookIdRef.current = activeFocusNode.book.id;
          setFocusedBookId(activeFocusNode.book.id);
        }
      }

      // Sync bottom horizontal canon progress track at 60fps
      if (curStage === 'exploded' && !isIntermediaryFocus && maxBookX > minBookX) {
        const progress = THREE.MathUtils.clamp(
          (railCamX - minBookX) / (maxBookX - minBookX),
          0,
          1
        );
        if (trackThumbRef.current) {
          trackThumbRef.current.style.left = `${(progress * 100).toFixed(2)}%`;
        }
        if (trackCounterRef.current && activeFocusNode) {
          trackCounterRef.current.textContent = `${activeFocusNode.index + 1}/${bookNodes.length}`;
        }
      }

      // 5. Leather-Bound Bible Rig Animation & Parting Transition
      const bibleOpacity =
        THREE.MathUtils.clamp(1 - explodeProgress * 2.1, 0, 1) *
        Math.max(0, 1 - intermediaryFocusBlend * 1.8);
      bibleRig.root.visible = bibleOpacity > 0.015 && intermediaryFocusBlend <= 0.55;
      const bibleBaseY = activeCanvasH <= 520 ? 0.28 : 0.42;
      const bibleBaseScale = activeCanvasH <= 520 ? 0.6 : 0.74;
      if (bibleRig.root.visible) {
        bibleRig.root.position.y = bibleBaseY + Math.sin(elapsedSec * 1.15) * 0.065;
        bibleRig.root.position.z = -intermediaryFocusBlend * 3.6;
        bibleRig.root.rotation.y = -0.35 + elapsedSec * 0.22;
        bibleRig.root.rotation.x = 0.18 + Math.sin(elapsedSec * 0.7) * 0.04;

        const openAngle = Math.min(1, explodeProgress * 1.5) * 1.15;
        bibleRig.frontPivot.rotation.y = -openAngle;
        bibleRig.backPivot.rotation.y = openAngle;
        bibleRig.root.scale.setScalar(
          bibleBaseScale * (1 + explodeProgress * 0.35) * (1 - intermediaryFocusBlend * 0.22)
        );

        bibleRig.ribbonMesh.rotation.z = Math.sin(elapsedSec * 1.8) * 0.05;
        bibleRig.ribbonMesh.rotation.x = Math.cos(elapsedSec * 1.3) * 0.04;

        const bibleTransparent = bibleOpacity < 0.99;
        for (const mat of bibleRig.materials) {
          mat.transparent = bibleTransparent;
          mat.depthWrite = !bibleTransparent;
          mat.opacity = bibleOpacity;
        }

        if (curStage === 'bible' && !isIntermediaryFocus) {
          tempVec.set(
            bibleRig.root.position.x,
            bibleBaseY - 1.12 * bibleBaseScale,
            bibleRig.root.position.z
          );
          tempVec.project(camera);
          if (tempVec.z > -1 && tempVec.z < 1) {
            const ox = (tempVec.x * 0.5 + 0.5) * activeCanvasW;
            const oy = (-tempVec.y * 0.5 + 0.5) * activeCanvasH;
            const prev = landingOriginRef.current;
            if (!prev || Math.hypot(ox - prev.x, oy - prev.y) >= 2) {
              landingOriginRef.current = { x: ox, y: oy };
              measureLandingTendrilsRef.current();
            }
          }
        }
      }

      // Burst light peak mid-explosion
      const burstPeak = Math.sin(THREE.MathUtils.clamp(explodeProgress, 0, 1) * Math.PI);
      burstGlowLight.intensity =
        (burstPeak * 2.8 + growOpenT * 1.35) * (1 - intermediaryFocusBlend);

      // Linear shelf hairline rails & OT | NT divider opacity (gently fade during grow-open zoom)
      const uiGrowFade = 1 - THREE.MathUtils.smoothstep(growOpenT, 0.12, 0.72);
      const railOpacity =
        explodeProgress *
        (1 - scrollDimProgress * 0.85) *
        (1 - intermediaryFocusBlend) *
        uiGrowFade;
      otRail.mat.opacity = railOpacity * 0.16;
      ntRail.mat.opacity = railOpacity * 0.18;
      dividerMat.opacity = railOpacity * 0.56;

      // 6. Update all 66 Sculpted 3D Scrolls in ONE Clean Horizontal Line
      camera.getWorldDirection(camForward);

      interface CandidateAbbr {
        node: BookNode3D;
        sx: number;
        sy: number;
        distFromCenter: number;
      }
      const abbrCandidates: CandidateAbbr[] = [];

      const curTradFilter = activeTraditionFilterRef.current;
      const curHighlightTrad = highlightedTraditionRef.current;
      const filterBeaconColor = curTradFilter ? beaconByTradition.get(curTradFilter)?.color : undefined;

      const booksVisible = explodeProgress > 0.03;
      const focusNodeForAnim = curFlyingId
        ? bookNodes.find((n) => n.book.id === curFlyingId) ?? activeFocusNode
        : activeFocusNode;
      const focusIdx = focusNodeForAnim?.index ?? middleBookNode?.index ?? 0;
      const partT = THREE.MathUtils.smoothstep(growOpenT, 0.7, 1.0);
      const rimPulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6.5);

      const visibleCullSpan = Math.max(6.8, railCamZ * Math.max(0.8, camera.aspect) * 0.72);
      for (let i = 0; i < bookNodes.length; i++) {
        const node = bookNodes[i];
        const isFlying = curFlyingId === node.book.id;
        const approxX = node.lineX * explodeProgress;
        const inHorizView = isFlying || Math.abs(approxX - camera.position.x) < visibleCullSpan;
        node.group.visible = booksVisible && inHorizView;
        if (!node.group.visible) continue;

        const isFocused =
          curStage === 'exploded'
            ? focusNodeForAnim?.book.id === node.book.id
            : curSelectedId === node.book.id;
        const isHovered = !isIntermediaryFocus && curHoveredId === node.book.id;
        const isZoomHero = (isFocused || isFlying) && curStage === 'exploded' && !isIntermediaryFocus;

        const isTradMatch = curTradFilter
          ? getBookTraditionConnection(node.book, curTradFilter).connected
          : true;

        // Smooth center-outward fan-out from Bible core (x=0) during Bible -> Exploded
        const distIdx = Math.min(26, Math.abs(i - focusIdx));
        const stagger = (distIdx / 26) * 0.16;
        const localT = THREE.MathUtils.clamp(
          (explodeProgress - stagger * (1 - explodeProgress)) / (1 - stagger * 0.28),
          0,
          1
        );
        const springT =
          localT < 0.001 ? 0 : localT + Math.sin(localT * Math.PI) * 0.035 * (1 - localT);

        // Very gentle zero-gravity vertical bob
        const floatY = Math.sin(elapsedSec * 1.15 + node.phase) * 0.032 * springT;

        if (isZoomHero && (growOpenT > 0.001 || isFlying)) {
          // Unified continuous grow-bigger-and-open animation toward the viewer
          const growScale = THREE.MathUtils.lerp(1.16, 1.75, growOpenT);
          const scaleX = growScale * (1 + 0.15 * partT);
          const scaleY = growScale * (1 + 0.03 * partT);
          const scaleZ = growScale * (1 - 0.06 * partT);

          const tx = node.lineX;
          const ty =
            THREE.MathUtils.lerp(node.lineY + 0.035, node.lineY + 0.16, growOpenT) +
            floatY * (1 - growOpenT * 0.75);
          const tz = THREE.MathUtils.lerp(0.44, 1.15, growOpenT);

          node.currentPos.lerp(tempVec.set(tx, ty, tz), 1 - Math.exp(-18 * dt));
          node.group.position.copy(node.currentPos);

          node.group.rotation.set(
            THREE.MathUtils.lerp(0.34, 0.06, growOpenT),
            THREE.MathUtils.lerp(-0.22, 0.0, growOpenT),
            0
          );

          scratchTargetScale.set(scaleX, scaleY, scaleZ);
          node.group.scale.lerp(scratchTargetScale, 1 - Math.exp(-20 * dt));
        } else {
          // Neighboring scrolls gently spread outward to frame the growing centered scroll
          const sideDir = i > focusIdx ? 1 : -1;
          const distWeight = Math.exp(-Math.abs(i - focusIdx) * 0.28);
          const neighborSpreadX =
            !isFocused && curStage === 'exploded' && growOpenT > 0.001
              ? growOpenT * sideDir * (0.28 + 0.24 * distWeight)
              : 0;
          const neighborRecedeZ =
            !isFocused && curStage === 'exploded' && growOpenT > 0.001
              ? -growOpenT * 0.55
              : 0;

          const focusPushZ = isFocused && curStage === 'exploded' ? 0.44 : isHovered ? 0.22 : 0;
          const focusLiftY = isFocused && curStage === 'exploded' ? 0.035 : isHovered ? 0.025 : 0;
          const scrollBackZ =
            scrollDimProgress * (isFocused ? -0.6 : -1.4) - intermediaryFocusBlend * 3.2;

          const arcLift = Math.sin(localT * Math.PI) * (0.22 + (distIdx / 26) * 0.16);
          const tx = node.lineX * springT + neighborSpreadX;
          const ty =
            THREE.MathUtils.lerp(bibleBaseY * 0.45, node.lineY + focusLiftY, springT) +
            arcLift +
            floatY;
          const tz = (node.lineZ + focusPushZ + scrollBackZ + neighborRecedeZ) * springT;

          if (explodeProgress < 0.992) {
            node.currentPos.set(tx, ty, tz);
          } else {
            node.currentPos.lerp(tempVec.set(tx, ty, tz), 1 - Math.exp(-16 * dt));
          }
          node.group.position.copy(node.currentPos);

          // Graceful museum 3/4 sculptural tilt
          const targetRotY = isFocused
            ? -0.22
            : isHovered
              ? -0.28
              : -0.35 + Math.sin(elapsedSec * 0.48 + node.phase) * 0.04;
          const targetRotX = isFocused ? 0.34 : isHovered ? 0.36 : 0.38;
          node.group.rotation.set(
            targetRotX * springT,
            targetRotY + (1 - springT) * 1.2,
            0
          );

          const scaleMul =
            (isFocused ? 1.16 : isHovered ? 1.09 : 1.0) * (0.22 + 0.78 * springT);
          if (explodeProgress < 0.992) {
            node.group.scale.setScalar(scaleMul);
          } else {
            scratchTargetScale.set(scaleMul, scaleMul, scaleMul);
            node.group.scale.lerp(scratchTargetScale, 1 - Math.exp(-12 * dt));
          }
        }

        const baseAlpha = THREE.MathUtils.clamp(explodeProgress * 1.65, 0, 1);
        const scrollAlpha = curSelectedId === node.book.id ? 0.3 : 0.14;
        const neighborZoomFade =
          !isZoomHero && curStage === 'exploded' && growOpenT > 0.001
            ? (1 - growOpenT * 0.68) * (1 - partT * 0.45)
            : 1;
        const tradFilterFade = curTradFilter && !isTradMatch && !isZoomHero ? 0.32 : 1;
        const finalOpacity =
          THREE.MathUtils.lerp(baseAlpha, scrollAlpha, scrollDimProgress) *
          (1 - intermediaryFocusBlend * 0.92) *
          neighborZoomFade *
          tradFilterFade;
        const useTransparent = finalOpacity < 0.99;

        const goldStrength =
          isZoomHero && growOpenT > 0.001 ? growOpenT * (0.72 + 0.28 * rimPulse) : 0;

        if (node.usingGlb && node.glbMaterialEntries.length > 0) {
          for (const entry of node.glbMaterialEntries) {
            const m = entry.mat;
            if (m.transparent !== useTransparent || m.opacity !== finalOpacity) {
              m.transparent = useTransparent;
              m.depthWrite = !useTransparent;
              m.opacity = finalOpacity;
            }
            if (goldStrength > 0.005) {
              if (entry.role === 'parchment') {
                m.emissive.copy(entry.baseEmissive).lerp(goldRimColor, goldStrength * 0.35);
                m.emissiveIntensity = entry.baseEmissiveIntensity + goldStrength * 0.16;
              } else if (entry.role === 'brass') {
                m.emissive.copy(entry.baseEmissive).lerp(goldRimColor, goldStrength * 0.6);
                m.emissiveIntensity = entry.baseEmissiveIntensity + goldStrength * 0.32;
              } else if (entry.role === 'cord' || entry.role === 'seal') {
                m.emissive.copy(entry.baseEmissive);
                m.emissiveIntensity = entry.baseEmissiveIntensity + goldStrength * 0.85;
              } else {
                m.emissive.copy(entry.baseEmissive).lerp(goldRimColor, goldStrength * 0.2);
                m.emissiveIntensity = entry.baseEmissiveIntensity + goldStrength * 0.08;
              }
            } else if (m.emissiveIntensity !== entry.baseEmissiveIntensity) {
              m.emissive.copy(entry.baseEmissive);
              m.emissiveIntensity = entry.baseEmissiveIntensity;
            }
          }
        } else {
          for (const m of node.fallbackMaterials) {
            m.transparent = useTransparent;
            m.depthWrite = !useTransparent;
            m.opacity = finalOpacity;
          }
          node.parchmentFallbackMat.emissiveIntensity =
            (isFocused || isHovered || isFlying ? 0.16 : 0.04) + goldStrength * 0.18;
          node.waistFallbackMat.emissiveIntensity =
            (isFocused || isHovered || isFlying ? 0.85 : 0.25) + goldStrength * 0.65;
        }

        const expansionPulse =
          explodeProgress < 0.99
            ? Math.sin(localT * Math.PI) * 0.28 * Math.max(0.25, 1 - distIdx / 20)
            : 0;
        const goldenHaloBoost = isZoomHero ? growOpenT * (0.3 + 0.12 * rimPulse) : 0;
        const tradMatchGlow = curTradFilter && isTradMatch ? 0.3 : 0;
        node.haloMat.color
          .copy(filterBeaconColor && curTradFilter && isTradMatch && !isZoomHero ? filterBeaconColor : node.accentColor)
          .lerp(goldRimColor, isZoomHero ? THREE.MathUtils.clamp(growOpenT * 1.15, 0, 1) : 0);
        node.haloMat.opacity = Math.min(
          0.86,
          ((isFocused || isHovered || isFlying ? 0.44 : tradMatchGlow) +
            expansionPulse +
            goldenHaloBoost) *
            finalOpacity
        );
        node.haloMesh.scale.setScalar(
          isZoomHero ? 1 + growOpenT * 0.55 + partT * 0.25 : 1
        );
        if (node.haloMat.opacity > 0.01) {
          node.haloMesh.lookAt(camera.position);
        }

        // Collect neighbor abbreviation label candidates BELOW non-focused scrolls so the sky stays pure for holograms
        if (
          curStage === 'exploded' &&
          !isIntermediaryFocus &&
          explodeProgress > 0.65 &&
          growOpenT < 0.6 &&
          !isFocused &&
          isTradMatch
        ) {
          node.group.updateMatrixWorld();
          tempVec.set(0, node.bottomTipLocalY, 0);
          node.group.localToWorld(tempVec);
          tempVec.y -= 0.1;
          tempVec.project(camera);

          if (tempVec.z > -1 && tempVec.z < 1 && Math.abs(tempVec.x) < 0.88) {
            const sx = (tempVec.x * 0.5 + 0.5) * activeCanvasW;
            const sy = (-tempVec.y * 0.5 + 0.5) * activeCanvasH;
            abbrCandidates.push({
              node,
              sx,
              sy,
              distFromCenter: Math.abs(tempVec.x),
            });
          }
        }
      }

      // 6b. Standalone Focus Mode for the Selected Intermediary Source 3D Volume
      // (All 12 volumes remain hidden in Stage 0 & Stage 1 to keep outer space pure)
      if (isIntermediaryFocus && !intermediaryDraggingRef.current) {
        heroAutoYaw += dt * 0.24;
      } else if (!isIntermediaryFocus) {
        heroAutoYaw = 0;
      }

      const heroCamX = curStage === 'bible' ? 0 : railCamX;
      const heroWorldZ = 1.0;
      const heroDist = 5.2 - heroWorldZ;
      const heroHalfVisH = heroDist * halfFovTan;
      const baseHeroScreenFrac = activeCanvasH <= 520 ? 0.215 : 0.245;
      const baseHeroScale =
        activeCanvasH <= 520
          ? 0.84
          : THREE.MathUtils.clamp(activeCanvasW / 350, 0.96, 1.18);

      for (let i = 0; i < intermediaryNodes.length; i++) {
        const node = intermediaryNodes[i];
        const isHero = curIntermediaryId === node.source.id;
        const nodeAlpha = isHero ? intermediaryFocusBlend : 0;

        node.group.visible = nodeAlpha > 0.02;
        if (!node.group.visible) continue;

        const formScaleFactor =
          node.artifactForm === 'papyrus-scroll-bundle'
            ? 0.88
            : node.artifactForm === 'jar-scrolls'
              ? 0.92
              : 1.0;
        const formScreenFrac =
          node.artifactForm === 'papyrus-scroll-bundle' || node.artifactForm === 'jar-scrolls'
            ? baseHeroScreenFrac - 0.005
            : baseHeroScreenFrac;
        const nodeHeroScale = baseHeroScale * formScaleFactor;
        const heroWorldY = (1 - 2 * formScreenFrac) * heroHalfVisH;

        const ty = heroWorldY + Math.sin(elapsedSec * 1.25 + node.phase) * 0.016;
        if (intermediaryFocusBlend < 0.08) {
          node.currentPos.set(heroCamX, heroWorldY - 0.14, heroWorldZ - 0.5);
          node.group.scale.setScalar(nodeHeroScale * 0.86);
        } else {
          node.currentPos.lerp(tempVec.set(heroCamX, ty, heroWorldZ), 1 - Math.exp(-10.5 * dt));
          scratchTargetScale.set(nodeHeroScale, nodeHeroScale, nodeHeroScale);
          node.group.scale.lerp(scratchTargetScale, 1 - Math.exp(-10.5 * dt));
        }
        node.group.position.copy(node.currentPos);

        const heroRotY = -0.36 + heroAutoYaw + intermediaryDragYawRef.current;
        const heroRotX = 0.2 + intermediaryDragPitchRef.current;
        node.group.rotation.set(heroRotX, heroRotY, 0);

        const useTrans = nodeAlpha < 0.99;
        for (const m of node.materials) {
          m.transparent = useTrans;
          m.depthWrite = !useTrans;
          m.opacity = nodeAlpha;
        }
        for (const cm of node.coverMaterials) {
          cm.emissiveIntensity = 0.14;
        }

        node.haloMat.opacity = 0.34 * intermediaryFocusBlend;
        if (node.haloMat.opacity > 0.01) {
          node.haloMesh.lookAt(camera.position);
        }
      }

      // 7. Compute focused scroll screen X so neighbor pills stay clear of the active scroll
      let focusedScreenX = activeCanvasW * 0.5;
      if (curStage === 'exploded' && !isIntermediaryFocus && activeFocusNode) {
        tempVec.set(
          activeFocusNode.group.position.x,
          activeFocusNode.lineY,
          activeFocusNode.group.position.z
        );
        tempVec.project(camera);
        focusedScreenX = (tempVec.x * 0.5 + 0.5) * activeCanvasW;
      }

      // 8. Position Neighbor Abbreviation Pills cleanly inside the safe open band
      const pillGrowFade = 1 - THREE.MathUtils.smoothstep(growOpenT, 0.08, 0.58);
      if (
        curStage === 'exploded' &&
        !isIntermediaryFocus &&
        abbrCandidates.length > 0 &&
        pillGrowFade > 0.02
      ) {
        abbrCandidates.sort((a, b) => a.distFromCenter - b.distFromCenter);
        const picked: CandidateAbbr[] = [];
        const minGapX = 56;
        const maxPillY = Math.max(openTop + 14, openBottom - 22);

        for (const cand of abbrCandidates) {
          if (picked.length >= 10) break;
          if (cand.sx < 28 || cand.sx > activeCanvasW - 28) continue;
          if (cand.sy < openTop + 8 || cand.sy > openBottom + 18) continue;
          // Keep immediate space under active focused scroll clean
          if (Math.abs(cand.sx - focusedScreenX) < 42) continue;
          const overlaps = picked.some((p) => Math.abs(p.sx - cand.sx) < minGapX);
          if (!overlaps) {
            picked.push(cand);
          }
        }

        const sig = picked.map((p) => p.node.book.id).join('|');
        if (sig !== lastAbbrSignature) {
          lastAbbrSignature = sig;
          setVisibleAbbrs(
            picked.map((p) => ({
              id: p.node.book.id,
              abbr: p.node.book.abbreviation,
              name: p.node.book.name,
              color: `#${p.node.accentColor.getHexString()}`,
            }))
          );
        }

        for (const p of picked) {
          const el = abbrDomRefs.current.get(p.node.book.id);
          if (el) {
            const edgeFade =
              THREE.MathUtils.clamp(1.18 - p.distFromCenter * 0.9, 0.35, 0.95) * pillGrowFade;
            const pillY = Math.round(THREE.MathUtils.clamp(p.sy + 4, openTop + 6, maxPillY));
            const pillX = Math.round(THREE.MathUtils.clamp(p.sx, 28, activeCanvasW - 28));
            el.style.transform = `translate3d(${pillX}px, ${pillY}px, 0) translate(-50%, 0)`;
            el.style.opacity = edgeFade.toFixed(2);
          }
        }
      } else if (lastAbbrSignature !== '') {
        lastAbbrSignature = '';
        setVisibleAbbrs([]);
      }

      // 8b. Update 10 Tradition Source Constellation Beacons, Projected Pills & Weighted 3D Flow Arcs
      const isNarrowPortrait = activeCanvasW < 520;
      const constellationReservePx = activeCanvasH <= 520 ? 48 : isNarrowPortrait ? 92 : 76;
      const holoOpenTop = Math.min(openBottom - 70, openTop + constellationReservePx);

      const constellationAlpha =
        curStage === 'exploded' && !isIntermediaryFocus
          ? THREE.MathUtils.clamp((explodeProgress - 0.45) / 0.38, 0, 1) * pillGrowFade
          : 0;

      if (constellationAlpha > 0.02) {
        constellationGroup.visible = true;
        flowGroup.visible = true;

        const focusBookForFlow = focusNodeForAnim?.book ?? null;
        const connsByTradition = new Map<ManuscriptTradition, BookSourceConnection>();
        if (focusBookForFlow) {
          for (const c of getBookSourceConnections(focusBookForFlow)) {
            connsByTradition.set(c.tradition, c);
          }
        }

        const pillNodes: Array<{
          beacon: BeaconNode3D;
          conn: BookSourceConnection | undefined;
          row: 0 | 1;
          sx: number;
          sy: number;
        }> = [];

        camera.updateMatrixWorld();

        const marginX = isNarrowPortrait
          ? Math.max(54, activeCanvasW * 0.14)
          : Math.max(64, activeCanvasW * 0.085);
        const row0Y = openTop + (activeCanvasH <= 520 ? 10 : 12);
        const row1Y = row0Y + (activeCanvasH <= 520 ? 22 : 32);
        const midY = (row0Y + row1Y) * 0.5;
        let activeTierCounter = 0;

        for (let i = 0; i < beaconNodes.length; i++) {
          const beacon = beaconNodes[i];
          const conn = connsByTradition.get(beacon.def.tradition);
          const isFilterSelected = curTradFilter === beacon.def.tradition;
          const isConnected = curTradFilter ? isFilterSelected : Boolean(conn);
          const isEmphasized = isFilterSelected || curHighlightTrad === beacon.def.tradition;

          const showPill = isNarrowPortrait
            ? curTradFilter
              ? isFilterSelected
              : Boolean(conn)
            : true;

          const t = i / (beaconNodes.length - 1);
          const baseSx = THREE.MathUtils.lerp(marginX, activeCanvasW - marginX, t);
          const archOffset = Math.sin(t * Math.PI) * (activeCanvasH <= 520 ? -2 : -5);

          let row: 0 | 1 = (i % 2) as 0 | 1;
          let targetSy = midY + archOffset;
          if (showPill) {
            if (isNarrowPortrait) {
              row = (activeTierCounter % 2) as 0 | 1;
              activeTierCounter += 1;
            }
            targetSy = (row === 0 ? row0Y : row1Y) + archOffset;
          }

          // Unproject screen position onto 3D plane z = -1.25
          const ndcX = (baseSx / activeCanvasW) * 2 - 1;
          const ndcY = 1 - (targetSy / activeCanvasH) * 2;
          tempVec.set(ndcX, ndcY, 0.5).unproject(camera);
          tempVec.sub(camera.position).normalize();
          const zPlane = -1.25;
          const denomZ = Math.abs(tempVec.z) < 0.0001 ? -1 : tempVec.z;
          const tPlane = (zPlane - camera.position.z) / denomZ;
          beacon.worldPos.copy(camera.position).addScaledVector(tempVec, tPlane);
          beacon.group.position.copy(beacon.worldPos);

          beacon.coreMesh.rotation.y += dt * (isConnected ? 0.95 : 0.35);
          beacon.coreMesh.rotation.x = 0.25 + Math.sin(elapsedSec * 1.1 + i) * 0.12;
          beacon.ringMesh.lookAt(camera.position);

          const targetScale = isEmphasized ? 1.42 : isConnected ? 1.16 : 0.72;
          beacon.group.scale.setScalar(targetScale);

          const hasDimmingFocus = Boolean(curTradFilter) || Boolean(curHighlightTrad);
          const orbOpacity =
            (isEmphasized ? 1.0 : isConnected ? (hasDimmingFocus ? 0.55 : 0.92) : 0.42) *
            constellationAlpha;
          beacon.coreMat.opacity = orbOpacity;
          beacon.coreMat.emissiveIntensity = isEmphasized ? 0.95 : isConnected ? 0.62 : 0.28;
          beacon.ringMat.opacity =
            (isEmphasized ? 0.85 : isConnected ? 0.46 : 0.16) * constellationAlpha;
          beacon.haloMat.opacity =
            (isEmphasized ? 0.64 : isConnected ? 0.42 : 0.16) * constellationAlpha;

          beacon.screenX = baseSx;
          beacon.screenY = targetSy;
          beacon.isActive = isConnected;

          if (showPill) {
            pillNodes.push({
              beacon,
              conn,
              row,
              sx: baseSx,
              sy: targetSy,
            });
          }
        }

        // Width-aware 1D non-overlap horizontal relaxation per row tier (0.0px bounding-box overlap)
        const countsMap = traditionBookCountsRef.current;
        const measurePillWidth = (p: {
          beacon: BeaconNode3D;
          conn: BookSourceConnection | undefined;
        }): number => {
          const domEl = beaconDomRefs.current.get(p.beacon.def.tradition);
          if (domEl && domEl.offsetWidth > 0) {
            return domEl.offsetWidth;
          }
          const isFilterSel = curTradFilter === p.beacon.def.tradition;
          const badgeStr = isFilterSel
            ? `${countsMap.get(p.beacon.def.tradition) ?? 0} books`
            : p.conn?.percentage !== null && p.conn?.percentage !== undefined
              ? formatBasisPct(p.conn.percentage)
              : p.conn?.isSecondary
                ? 'Witness'
                : '';
          const charCount = p.beacon.def.shortLabel.length + badgeStr.length;
          return Math.max(70, Math.ceil(charCount * 6.2 + (badgeStr ? 32 : 20)));
        };

        const edgePad = 12;
        const rightBound = activeCanvasW - edgePad;
        for (const r of [0, 1] as const) {
          const rowItems = pillNodes.filter((p) => p.row === r).sort((a, b) => a.sx - b.sx);
          if (rowItems.length === 0) continue;
          const halfWidths = rowItems.map((item) => measurePillWidth(item) * 0.5);
          const sumWidths = halfWidths.reduce((sum, hw) => sum + hw * 2, 0);
          const gaps = Math.max(1, rowItems.length - 1);
          const maxAvailFor10 = rightBound - (isNarrowPortrait && r === 0 && activeCanvasH > 520 ? 54 : edgePad);
          const leftClear =
            isNarrowPortrait && r === 0 && activeCanvasH > 520 && sumWidths + gaps * 10 <= maxAvailFor10
              ? 54
              : edgePad;
          const availSpan = Math.max(40, rightBound - leftClear);
          const gutterPx =
            sumWidths + gaps * 10 <= availSpan
              ? 10
              : Math.max(4, Math.floor((availSpan - sumWidths) / gaps));

          rowItems[0].sx = Math.max(rowItems[0].sx, leftClear + halfWidths[0]);
          for (let j = 1; j < rowItems.length; j++) {
            const reqDist = halfWidths[j - 1] + halfWidths[j] + gutterPx;
            if (rowItems[j].sx - rowItems[j - 1].sx < reqDist) {
              rowItems[j].sx = rowItems[j - 1].sx + reqDist;
            }
          }
          const lastIdx = rowItems.length - 1;
          if (rowItems[lastIdx].sx + halfWidths[lastIdx] > rightBound) {
            rowItems[lastIdx].sx = rightBound - halfWidths[lastIdx];
            for (let j = lastIdx - 1; j >= 0; j--) {
              const reqDist = halfWidths[j] + halfWidths[j + 1] + gutterPx;
              if (rowItems[j + 1].sx - rowItems[j].sx < reqDist) {
                rowItems[j].sx = rowItems[j + 1].sx - reqDist;
              }
            }
          }
          for (let j = 0; j < rowItems.length; j++) {
            rowItems[j].sx = THREE.MathUtils.clamp(
              rowItems[j].sx,
              leftClear + halfWidths[j],
              rightBound - halfWidths[j]
            );
          }
        }

        const beaconSig = pillNodes
          .map((p) => {
            const pct =
              p.conn?.percentage !== null && p.conn?.percentage !== undefined
                ? formatBasisPct(p.conn.percentage)
                : p.conn?.isSecondary
                  ? 'w'
                  : 'n';
            const f = curTradFilter === p.beacon.def.tradition ? 'f' : '0';
            return `${p.beacon.def.tradition}:${pct}:${f}`;
          })
          .join('|');

        if (beaconSig !== lastBeaconSignature) {
          lastBeaconSignature = beaconSig;
          setVisibleBeaconPills(
            pillNodes.map((p) => ({
              tradition: p.beacon.def.tradition,
              label: p.beacon.def.label,
              shortLabel: p.beacon.def.shortLabel,
              color: `#${p.beacon.color.getHexString()}`,
              percentage: p.conn?.percentage ?? null,
              isSecondary: Boolean(p.conn?.isSecondary),
              isFilterActive: curTradFilter === p.beacon.def.tradition,
              bookCount: countsMap.get(p.beacon.def.tradition) ?? 0,
            }))
          );
        }

        for (const p of pillNodes) {
          const el = beaconDomRefs.current.get(p.beacon.def.tradition);
          if (!el) continue;
          const isFilterMatch = curTradFilter === p.beacon.def.tradition;
          const isHigh = curHighlightTrad === p.beacon.def.tradition;
          const isActivePill = isFilterMatch || Boolean(p.conn);
          const pillOpacity =
            (isFilterMatch || isHigh
              ? 1.0
              : isActivePill
                ? curHighlightTrad
                  ? 0.56
                  : 0.96
                : curTradFilter
                  ? 0.34
                  : 0.58) * constellationAlpha;
          el.style.transform = `translate3d(${p.sx.toFixed(1)}px, ${(p.sy + 9).toFixed(1)}px, 0) translate(-50%, 0)`;
          el.style.opacity = pillOpacity.toFixed(2);
        }

        // Rebuild weighted 3D CatmullRom flow arcs when book/filter/viewport settles or moves
        const viewportKey = `${Math.round(activeCanvasW / 40)}x${Math.round(activeCanvasH / 40)}`;
        const camMovedDelta = Number.isNaN(flowBuiltCamX)
          ? Infinity
          : Math.abs(camera.position.x - flowBuiltCamX);
        const settled = railVelX === 0 && railGlideX === null;
        const needsRebuild =
          curTradFilter !== flowBuiltForTradition ||
          (!curTradFilter && focusNodeForAnim?.book.id !== flowBuiltForBookId) ||
          viewportKey !== flowBuiltViewportKey ||
          (camMovedDelta > 0.24 && now - lastFlowRebuildAt > 90) ||
          (settled && camMovedDelta > 0.015 && now - lastFlowRebuildAt > 120);

        if (needsRebuild) {
          rebuildFlowArcs(
            focusNodeForAnim,
            curTradFilter,
            camera.position.x,
            viewportKey,
            visibleCullSpan
          );
        }

        // Animate traveling light beads & highlight emphasis along every 3D flow arc
        for (const arc of activeFlowArcs) {
          const tBead = (elapsedSec * arc.speed + arc.phase) % 1;
          arc.curve.getPointAt(tBead, tempVec);
          arc.beadMesh.position.copy(tempVec);

          const isHighlightedArc = curHighlightTrad === arc.tradition;
          const isDimmedArc = curHighlightTrad !== null && !isHighlightedArc;
          const highlightMul = isHighlightedArc ? 1.38 : isDimmedArc ? 0.2 : 1.0;

          arc.tubeMat.opacity = Math.min(0.95, arc.baseOpacity * highlightMul * constellationAlpha);
          arc.beadMat.opacity = Math.min(
            0.98,
            arc.baseBeadOpacity * (isDimmedArc ? 0.24 : 1.0) * constellationAlpha
          );
        }
      } else {
        constellationGroup.visible = false;
        flowGroup.visible = false;
        if (lastBeaconSignature !== '') {
          lastBeaconSignature = '';
          setVisibleBeaconPills([]);
        }
        if (activeFlowArcs.length > 0) {
          clearFlowArcs();
        }
      }

      // 9. Update 3D Aurora Projection Beam & Floating Northern-Lights Hologram Overlay
      const holoGrowFade = 1 - THREE.MathUtils.smoothstep(growOpenT, 0.18, 0.68);
      const holoTargetNode =
        curStage === 'exploded' &&
        !isIntermediaryFocus &&
        explodeProgress > 0.45 &&
        holoGrowFade > 0.02
          ? (hoveredNode ?? focusNodeForAnim)
          : null;

      if (holoTargetNode) {
        if (holoTargetNode.book.id !== hologramBookIdRef.current) {
          hologramBookIdRef.current = holoTargetNode.book.id;
          setHologramBookId(holoTargetNode.book.id);
        }

        const holoArt = getBookHologram(holoTargetNode.book.id);
        if (holoArt) {
          auroraRig.targetColorPrimary.set(holoArt.palette[0]);
          auroraRig.targetColorSecondary.set(holoArt.palette[1]);
          auroraRig.targetColorHighlight.set(holoArt.palette[2]);
        } else {
          auroraRig.targetColorPrimary.set('#42F5C5');
          auroraRig.targetColorSecondary.set('#AE7BFF');
          auroraRig.targetColorHighlight.set('#E8FFFF');
        }

        const colorLerp = 1 - Math.exp(-8.5 * dt);
        (auroraRig.beamMat.uniforms.uColorPrimary.value as THREE.Color).lerp(
          auroraRig.targetColorPrimary,
          colorLerp
        );
        (auroraRig.beamMat.uniforms.uColorSecondary.value as THREE.Color).lerp(
          auroraRig.targetColorSecondary,
          colorLerp
        );
        (auroraRig.beamMat.uniforms.uColorHighlight.value as THREE.Color).lerp(
          auroraRig.targetColorHighlight,
          colorLerp
        );
        (auroraRig.curtainMat.uniforms.uColorPrimary.value as THREE.Color).copy(
          auroraRig.beamMat.uniforms.uColorPrimary.value as THREE.Color
        );
        (auroraRig.curtainMat.uniforms.uColorSecondary.value as THREE.Color).copy(
          auroraRig.beamMat.uniforms.uColorSecondary.value as THREE.Color
        );
        (auroraRig.curtainMat.uniforms.uColorHighlight.value as THREE.Color).copy(
          auroraRig.beamMat.uniforms.uColorHighlight.value as THREE.Color
        );
        auroraRig.sparkMat.color.copy(
          auroraRig.beamMat.uniforms.uColorHighlight.value as THREE.Color
        );

        // Exact world-space top finial tip of the tilted Blender scroll
        holoTargetNode.group.updateMatrixWorld();
        scratchAuroraPos.set(0, holoTargetNode.topTipLocalY, 0);
        holoTargetNode.group.localToWorld(scratchAuroraPos);

        if (auroraSnapNeeded) {
          auroraRig.group.position.copy(scratchAuroraPos);
          auroraSnapNeeded = false;
        } else {
          auroraRig.group.position.lerp(scratchAuroraPos, 1 - Math.exp(-15 * dt));
        }

        const holoAlpha = THREE.MathUtils.clamp((explodeProgress - 0.5) / 0.32, 0, 1) * holoGrowFade;
        auroraRig.group.visible = holoAlpha > 0.02;
        auroraRig.beamMat.uniforms.uTime.value = elapsedSec;
        auroraRig.beamMat.uniforms.uOpacity.value = holoAlpha;
        auroraRig.curtainMat.uniforms.uTime.value = elapsedSec;
        auroraRig.curtainMat.uniforms.uOpacity.value = holoAlpha;
        auroraRig.sparkMat.opacity = holoAlpha * (0.68 + 0.22 * Math.sin(elapsedSec * 3.1));

        tempVec.copy(scratchAuroraPos).project(camera);
        const sx = (tempVec.x * 0.5 + 0.5) * activeCanvasW;
        const sy = (-tempVec.y * 0.5 + 0.5) * activeCanvasH;
        const availableHeightAboveScroll = Math.max(58, sy - 6 - holoOpenTop);
        const maxHoloH = availableHeightAboveScroll * 0.88;
        const maxHoloWFromHeight = maxHoloH * (240 / 200);
        const holoW = Math.round(
          THREE.MathUtils.clamp(
            Math.min(maxHoloWFromHeight, activeCanvasW * 0.56, 220),
            76,
            220
          )
        );
        const holoH = holoW * (200 / 240);

        auroraRig.group.scale.setScalar(THREE.MathUtils.clamp(holoW / 220, 0.56, 1.0));

        if (holoStageRef.current) {
          const minBottomY = holoOpenTop + holoH;
          const clampedX = Math.round(
            THREE.MathUtils.clamp(
              sx,
              holoW * 0.5 + 10,
              Math.max(holoW * 0.5 + 10, activeCanvasW - holoW * 0.5 - 10)
            )
          );
          const clampedY = Math.round(Math.max(minBottomY, sy - 6));

          holoStageRef.current.style.width = `${holoW}px`;
          holoStageRef.current.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`;
          holoStageRef.current.style.opacity = holoAlpha.toFixed(2);
        }
      } else {
        auroraSnapNeeded = true;
        auroraRig.group.visible = false;
        if (holoStageRef.current) {
          holoStageRef.current.style.opacity = '0';
        }
      }

      // 10. Position OT | NT Divider Pill cleanly inside the safe band when visible
      if (
        curStage === 'exploded' &&
        !isIntermediaryFocus &&
        explodeProgress > 0.65 &&
        dividerLabelRef.current &&
        pillGrowFade > 0.02
      ) {
        tempVec.set(dividerX, LINE_Y - 0.68, -0.04);
        tempVec.project(camera);
        if (tempVec.z > -1 && tempVec.z < 1 && Math.abs(tempVec.x) < 0.85) {
          const sx = (tempVec.x * 0.5 + 0.5) * activeCanvasW;
          const rawSy = (-tempVec.y * 0.5 + 0.5) * activeCanvasH;
          const sy = THREE.MathUtils.clamp(rawSy, openTop + 8, Math.max(openTop + 12, openBottom - 22));
          const fade = THREE.MathUtils.clamp(1.1 - Math.abs(tempVec.x) * 1.1, 0, 1) * pillGrowFade;
          dividerLabelRef.current.style.transform = `translate3d(${sx.toFixed(
            1
          )}px, ${sy.toFixed(1)}px, 0) translate(-50%, 0)`;
          dividerLabelRef.current.style.opacity = fade.toFixed(2);
        } else {
          dividerLabelRef.current.style.opacity = '0';
        }
      } else if (dividerLabelRef.current) {
        dividerLabelRef.current.style.opacity = '0';
      }

      renderer.render(scene, camera);
    };

    resumeLoopRef.current = () => {
      if (rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };

    if (!(stageRef.current === 'overview' && !activeIntermediarySourceIdRef.current)) {
      rafId = window.requestAnimationFrame(animate);
    }

    // Clean Three.js disposal on unmount
    return () => {
      glbDisposed = true;
      resumeLoopRef.current = null;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      controls.dispose();

      glideToBookRef.current = null;
      scrubToProgressRef.current = null;
      clearFlowArcs();
      sharedBeadGeo.dispose();
      beaconCoreGeo.dispose();
      beaconRingGeo.dispose();
      beaconHitGeo.dispose();

      starTexture.dispose();
      leatherTextures.dispose();
      gildedTextures.dispose();
      softGlowTexture.dispose();
      hairlineTexture.dispose();
      scrollParchment.dispose();
      scrollCap.dispose();
      olivewood.dispose();
      volumeBumpMap.dispose();
      creamPages.dispose();
      for (const node of intermediaryNodes) {
        for (const tex of node.textures) {
          tex.dispose();
        }
      }
      scene.environment = null;
      envRT.dispose();

      for (const m of sharedGlbMaterials) {
        m.map?.dispose();
        m.normalMap?.dispose();
        m.roughnessMap?.dispose();
        m.metalnessMap?.dispose();
        m.dispose();
      }

      for (const tpl of glbTemplates) {
        tpl.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (!m) continue;
              if (m instanceof THREE.MeshStandardMaterial) {
                m.map?.dispose();
                m.normalMap?.dispose();
                m.roughnessMap?.dispose();
                m.metalnessMap?.dispose();
              }
              m.dispose();
            }
          }
        });
      }

      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Points ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.Sprite
        ) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) m.dispose();
          } else {
            obj.material?.dispose();
          }
        }
      });

      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [webglReady, sortedBooks, openBookWithFlight]);

  // Interactive canon scrubber track handler
  const handleTrackPointer = useCallback(
    (clientX: number, clientY: number, immediate: boolean) => {
      const track = trackElRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const { u } = clientPointToNormalizedLocal(
        clientX,
        clientY,
        rect,
        getActiveScreenRotation()
      );
      const t = THREE.MathUtils.clamp(u, 0, 1);
      scrubToProgressRef.current?.(t, immediate);
    },
    []
  );

  const handleTrackPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Safe fallback
      }
      void hapticSelection();
      handleTrackPointer(e.clientX, e.clientY, false);
    },
    [handleTrackPointer]
  );

  const handleTrackPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      if ((e.buttons & 1) === 0 && e.pointerType === 'mouse') return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        handleTrackPointer(e.clientX, e.clientY, true);
      }
    },
    [handleTrackPointer]
  );

  const handleTrackPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      handleTrackPointer(e.clientX, e.clientY, false);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Safe fallback
      }
    },
    [handleTrackPointer]
  );

  // ============================================================================
  // Render (WebGL Canvas + Stage Overlays OR CSS 3D Graceful Fallback)
  // ============================================================================
  const isIntermediaryFocus = Boolean(activeIntermediarySourceId);
  const isPassive = (stage === 'scroll' || stage === 'overview') && !isIntermediaryFocus;

  const activeHologramBook = useMemo(() => {
    return (
      sortedBooks.find((b) => b.id === hologramBookId) ??
      focusedBook ??
      null
    );
  }, [sortedBooks, hologramBookId, focusedBook]);

  const activeHologramArt = useMemo(
    () => (activeHologramBook ? getBookHologram(activeHologramBook.id) : undefined),
    [activeHologramBook]
  );

  const holoEchoSvg = useMemo(
    () => (activeHologramArt ? buildScopedHologramSvgString(activeHologramArt, 'echo') : ''),
    [activeHologramArt]
  );

  const holoFgSvg = useMemo(
    () => (activeHologramArt ? buildScopedHologramSvgString(activeHologramArt, 'fg') : ''),
    [activeHologramArt]
  );

  const holoStyleVars = useMemo(() => {
    const p0 = activeHologramArt?.palette[0] ?? '#42F5C5';
    const p1 = activeHologramArt?.palette[1] ?? '#AE7BFF';
    const hexToRgb = (hex: string) => {
      const clean = hex.replace('#', '');
      const full =
        clean.length === 3
          ? clean
              .split('')
              .map((c) => c + c)
              .join('')
          : clean.padEnd(6, '0').slice(0, 6);
      const n = parseInt(full, 16);
      return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
    };
    return {
      opacity: 0,
      '--holo-glow': `rgba(${hexToRgb(p0)}, 0.44)`,
      '--holo-mist': `rgba(${hexToRgb(p1)}, 0.28)`,
    } as React.CSSProperties;
  }, [activeHologramArt]);

  const landingTendrilPaths = useMemo(() => {
    if (!landingTendrilGeom) return [];
    const specs = [
      { id: 'indigo-l', color: '#93A8D6', weight: 0.48 },
      { id: 'sapphire-l', color: '#5EC2E6', weight: 0.7 },
      { id: 'rose-l', color: '#DC6E7C', weight: 0.8 },
      { id: 'gold-l', color: '#F6C85F', weight: 0.96 },
      { id: 'amber-r', color: '#EC944A', weight: 0.92 },
      { id: 'gold-r', color: '#F6C85F', weight: 0.96 },
      { id: 'sapphire-r', color: '#5EC2E6', weight: 0.7 },
      { id: 'indigo-r', color: '#93A8D6', weight: 0.48 },
    ];
    const { width, originX, originY, targetCenterX, targetY, dockWidth, ctaHalfW } =
      landingTendrilGeom;
    const dy = Math.max(48, targetY - originY);
    const dockHalfW = Math.min(dockWidth * 0.44, 174);
    const minClearX = ctaHalfW + 10;

    return specs.map((spec, idx) => {
      const side = idx < 4 ? -1 : 1;
      const rank = idx < 4 ? 3 - idx : idx - 4;
      const x0 = originX + side * (5 + rank * 7);
      const y0 = originY;

      let x1: number;
      if (dockHalfW > minClearX + 12) {
        const laneSpan = dockHalfW - minClearX;
        x1 = targetCenterX + side * (minClearX + (rank / 3) * laneSpan);
      } else {
        x1 = targetCenterX + side * (dockHalfW * (0.55 + (rank / 3) * 0.38));
      }
      x1 = Math.max(14, Math.min(width - 14, x1));

      const clearOffset = Math.min(width * 0.47, minClearX + 10 + rank * 11);
      const clearX = Math.max(10, Math.min(width - 10, targetCenterX + side * clearOffset));

      const cx1 = x0 + (clearX - x0) * 0.44;
      const cy1 = y0 + dy * 0.34;
      const cx2 = clearX;
      const cy2 = y0 + dy * 0.72;

      const d = `M ${x0.toFixed(1)} ${y0.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${x1.toFixed(1)} ${targetY.toFixed(1)}`;
      return {
        ...spec,
        idx,
        d,
        x1,
        y1: targetY,
      };
    });
  }, [landingTendrilGeom]);

  return (
    <div
      ref={sceneRootRef}
      className={`cosmic-scene-root${isPassive ? ' cosmic-scene-root--passive' : ''}${
        isCompactHeight ? ' cosmic-scene-root--compact' : ''
      }${isIntermediaryFocus ? ' cosmic-scene-root--intermediary-focus' : ''}`}
      data-stage={stage}
      data-intermediary-focus={isIntermediaryFocus ? 'true' : undefined}
    >
      {webglReady ? (
        <div ref={hostRef} className="cosmic-webgl-host" aria-hidden={isPassive} />
      ) : (
        /* Graceful WebGL Fallback */
        <div className="cosmic-fallback-stage" aria-hidden={isPassive}>
          <div className="cosmic-fallback-stars" />
          {stage === 'bible' && !isIntermediaryFocus && (
            <div className="cosmic-fallback-bible-wrap">
              <div
                ref={fallbackBookRef}
                className="cosmic-fallback-book"
                role="button"
                tabIndex={0}
                aria-label="Explore 66 Books of the Bible"
                onClick={handleOpenExploded}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') handleOpenExploded();
                }}
              >
                <div className="cosmic-fallback-spine">
                  <div className="cosmic-fallback-rib" />
                  <div className="cosmic-fallback-rib" />
                  <div className="cosmic-fallback-rib" />
                  <div className="cosmic-fallback-rib" />
                  <div className="cosmic-fallback-rib" />
                </div>
                <div className="cosmic-fallback-cover">
                  <span
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '20px',
                      letterSpacing: '0.12em',
                      color: '#E5C67E',
                      fontWeight: 600,
                    }}
                  >
                    HOLY BIBLE
                  </span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '9px',
                      letterSpacing: '0.18em',
                      color: 'rgba(229,198,126,0.72)',
                      marginTop: '8px',
                    }}
                  >
                    LXVI BOOKS
                  </span>
                </div>
                <div className="cosmic-fallback-ribbon" />
              </div>
            </div>
          )}

          {stage === 'exploded' && !isIntermediaryFocus && (
            <div className="cosmic-fallback-grid-wrap no-scrollbar">
              {sortedBooks.map((book) => {
                const accent = getBookAccentHex(book);
                const isSelected = selectedBookId === book.id;
                return (
                  <button
                    key={book.id}
                    type="button"
                    data-book-id={book.id}
                    className={`cosmic-fallback-book-tile${
                      isSelected ? ' cosmic-fallback-book-tile--selected' : ''
                    }`}
                    onClick={() => openBookWithFlight(book.id)}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '13px',
                        fontWeight: 600,
                      }}
                    >
                      <span
                        className="cosmic-book-label-dot"
                        style={{ backgroundColor: accent, color: accent }}
                      />
                      {book.name}
                    </span>
                    <span className="mono-meta" style={{ fontSize: '10px', opacity: 0.62 }}>
                      {book.testament} · {book.chapterCount} ch
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="cosmic-space-vignette" />

      {/* Projected Tradition Source Constellation, Hologram, Neighbor Abbreviations & OT|NT Divider (Stage 1) */}
      {webglReady && stage === 'exploded' && !isIntermediaryFocus && (
        <div className="cosmic-labels-layer" aria-label="Linear 66-Scroll Shelf and Source Constellation">
          {visibleBeaconPills.map((pill) => {
            const isHighlighted = highlightedTradition === pill.tradition;
            const badgeText = pill.isFilterActive
              ? `${pill.bookCount} books`
              : pill.percentage !== null
                ? formatBasisPct(pill.percentage)
                : pill.isSecondary
                  ? 'Witness'
                  : null;
            return (
              <button
                key={pill.tradition}
                ref={(el) => {
                  if (el) {
                    beaconDomRefs.current.set(pill.tradition, el);
                  } else {
                    beaconDomRefs.current.delete(pill.tradition);
                  }
                }}
                type="button"
                data-tradition={pill.tradition}
                data-testid={`tradition-pill-${pill.tradition}`}
                aria-pressed={pill.isFilterActive}
                aria-label={`${pill.label}${
                  pill.percentage !== null
                    ? ` (${formatBasisPct(pill.percentage)} source basis)`
                    : pill.isSecondary
                      ? ' (ancient witness)'
                      : ''
                } — tap to highlight supported books`}
                className={`cosmic-tradition-pill${badgeText ? ' is-active' : ' is-quiet'}${
                  pill.isFilterActive ? ' is-filter-active' : ''
                }${isHighlighted ? ' is-highlighted' : ''}`}
                style={
                  {
                    opacity: 0,
                    '--trad-color': pill.color,
                  } as React.CSSProperties
                }
                onClick={(e) => {
                  e.stopPropagation();
                  void hapticSelection();
                  setHighlightedTradition(null);
                  setActiveTraditionFilter((prev) =>
                    prev === pill.tradition ? null : pill.tradition
                  );
                }}
              >
                <span
                  className="cosmic-tradition-pill-dot"
                  style={{ backgroundColor: pill.color, color: pill.color }}
                />
                <span className="cosmic-tradition-pill-label">{pill.shortLabel}</span>
                {badgeText && (
                  <span className="cosmic-tradition-pill-badge mono-meta">{badgeText}</span>
                )}
              </button>
            );
          })}

          {activeHologramBook && activeHologramArt && (
            <div
              ref={holoStageRef}
              className="cosmic-holo-stage"
              data-book-id={activeHologramBook.id}
              data-testid="aurora-hologram-stage"
              style={holoStyleVars}
            >
              <div key={activeHologramArt.bookId} className="cosmic-holo-frame">
                <div className="cosmic-holo-rays" aria-hidden="true" />
                <div
                  className="cosmic-holo-echo"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: holoEchoSvg }}
                />
                <div
                  className="cosmic-holo-foreground"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: holoFgSvg }}
                />
              </div>
            </div>
          )}

          {visibleAbbrs.map((lbl) => (
            <button
              key={lbl.id}
              ref={(el) => {
                if (el) {
                  abbrDomRefs.current.set(lbl.id, el);
                } else {
                  abbrDomRefs.current.delete(lbl.id);
                }
              }}
              type="button"
              data-book-id={lbl.id}
              aria-label={`Center ${lbl.name}`}
              className="cosmic-book-abbr"
              style={{ opacity: 0 }}
              onClick={() => {
                void hapticSelection();
                glideToBookRef.current?.(lbl.id);
              }}
            >
              <span
                className="cosmic-book-label-dot"
                style={{ backgroundColor: lbl.color, color: lbl.color }}
              />
              <span>{lbl.abbr}</span>
            </button>
          ))}

          <div ref={dividerLabelRef} className="cosmic-divider-pill" style={{ opacity: 0 }}>
            <span className="cosmic-divider-pill-ot">Old Testament</span>
            <span style={{ opacity: 0.45 }}>|</span>
            <span className="cosmic-divider-pill-nt">New Testament</span>
          </div>
        </div>
      )}

      {/* Stage 0 Overlay: Floating Leather-Bound Bible + Luminous Light Tendrils + Swipe-Up Sources Dock */}
      {stage === 'bible' && !isIntermediaryFocus && (
        <>
          {landingTendrilGeom && landingTendrilPaths.length > 0 && (
            <svg
              className="landing-tendrils-svg"
              viewBox={`0 0 ${landingTendrilGeom.width} ${landingTendrilGeom.height}`}
              preserveAspectRatio="none"
              aria-hidden="true"
              data-testid="landing-tendrils-overlay"
              data-tendril-count={landingTendrilPaths.length}
            >
              <defs>
                <radialGradient id="landingOriginHalo" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFF7DE" stopOpacity="0.95" />
                  <stop offset="45%" stopColor="#F6C85F" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#F6C85F" stopOpacity="0" />
                </radialGradient>
              </defs>

              <circle
                className="tendril-origin-halo"
                cx={landingTendrilGeom.originX}
                cy={landingTendrilGeom.originY}
                r={12}
                fill="url(#landingOriginHalo)"
              />

              {landingTendrilPaths.map(({ id, color, weight, idx, d, x1, y1 }) => {
                const coreWidth = 1.2 + weight * 1.15;
                const auraWidth = 4.5 + weight * 3.4;
                const duration = `${(2.3 + (idx % 4) * 0.35).toFixed(2)}s`;
                const delay = `${(idx * 0.22).toFixed(2)}s`;

                return (
                  <g key={id} data-landing-tendril={id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={color}
                      strokeWidth={auraWidth}
                      strokeOpacity={0.18}
                      strokeLinecap="round"
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke={color}
                      strokeWidth={coreWidth}
                      strokeOpacity={0.86}
                      strokeLinecap="round"
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke="#FFF9E8"
                      strokeWidth={coreWidth * 0.85}
                      strokeOpacity={0.64}
                      strokeLinecap="round"
                      strokeDasharray="9 55"
                      className="tendril-flow-pulse"
                      style={{ animationDuration: duration, animationDelay: delay }}
                    />
                    {idx >= 1 && idx <= 6 && (
                      <circle r={2.1} fill="#FFF8E2" opacity={0.92}>
                        <animateMotion
                          dur={`${(2.6 + (idx % 4) * 0.38).toFixed(2)}s`}
                          repeatCount="indefinite"
                          path={d}
                        />
                      </circle>
                    )}
                    <circle cx={x1} cy={y1} r={2.5} fill={color} opacity={0.88} />
                  </g>
                );
              })}
            </svg>
          )}

          <header className="cosmic-stage0-header">
            <h1
              className="cosmic-title sources-wordmark"
              data-testid="sources-niqqud-title"
              aria-label="SOURCES Bible"
              title="SOURCES Bible"
            >
              <span className="sources-sr-only">SOURCES Bible</span>
              <span className="sources-wordmark-visual" aria-hidden="true">
                <span className="sources-consonants">
                  <span className="sources-cons">S</span>
                  <span className="sources-gap sources-gap--ou">
                    <span className="sources-vowel sources-vowel--o">o</span>
                    <span className="sources-vowel sources-vowel--u">u</span>
                  </span>
                  <span className="sources-cons">R</span>
                  <span className="sources-gap sources-gap--rc" />
                  <span className="sources-cons">C</span>
                  <span className="sources-gap sources-gap--e">
                    <span className="sources-vowel sources-vowel--e">e</span>
                  </span>
                  <span className="sources-cons">S</span>
                </span>
                <span className="sources-bible">Bible</span>
              </span>
            </h1>
            <p className="cosmic-subtitle">
              66 books · 31,102 verses · earliest scrolls
            </p>
          </header>

          <footer className="cosmic-stage0-footer">
            <button
              ref={landingCtaRef}
              type="button"
              className="cosmic-primary-cta"
              onClick={handleOpenExploded}
              data-testid="zoom-open-66-books"
            >
              <BookOpen size={15} />
              <span>Explore 66 Books</span>
              <span aria-hidden="true">→</span>
            </button>

            <div
              ref={landingDockRef}
              className="landing-sources-dock"
              data-testid="landing-sources-dock"
              role="button"
              tabIndex={0}
              aria-label={`Swipe up or tap to open ${INTERMEDIARY_SOURCES.length} codices, scrolls and lexicons`}
              style={
                landingDockDragY < 0
                  ? { transform: `translateY(${landingDockDragY}px)`, transition: 'none' }
                  : undefined
              }
              onPointerDown={handleLandingDockPointerDown}
              onPointerMove={handleLandingDockPointerMove}
              onPointerUp={handleLandingDockPointerEnd}
              onPointerCancel={handleLandingDockPointerEnd}
              onClick={handleLandingDockClick}
              onKeyDown={handleLandingDockKeyDown}
            >
              <div className="landing-dock-handle" aria-hidden="true" />
              <div className="landing-dock-dots-row" aria-hidden="true">
                {['#F6C85F', '#EC944A', '#DC6E7C', '#5EC2E6', '#93A8D6', '#F6C85F'].map(
                  (dotColor, idx) => (
                    <span
                      key={`${dotColor}-${idx}`}
                      className="landing-dock-dot"
                      style={{
                        backgroundColor: dotColor,
                        boxShadow: `0 0 8px ${dotColor}`,
                      }}
                    />
                  )
                )}
                <span className="landing-dock-count mono-meta">
                  {INTERMEDIARY_SOURCES.length} sources
                </span>
              </div>
              <div className="landing-dock-cta">
                <ChevronUp size={14} className="landing-dock-chevron" aria-hidden="true" />
                <span>Swipe up · Codices, Scrolls &amp; Lexicons</span>
              </div>
            </div>
          </footer>
        </>
      )}

      {/* Stage 1 Overlay: Streamlined 2-Tier PreBookSourceDock + Active Tradition Filter Pill */}
      {stage === 'exploded' && !isIntermediaryFocus && (
        <div
          ref={bottomStackRef}
          className={`cosmic-bottom-stack${
            isCompactHeight ? ' cosmic-bottom-stack--compact' : ''
          }`}
          data-testid="prebook-source-dock"
          data-tour="stage1-dock"
        >
          {activeTraditionFilter && (
            <div
              className="cosmic-tradition-filter-pill"
              data-testid="tradition-filter-pill"
              role="status"
            >
              <span
                className="cosmic-tradition-filter-dot"
                style={{ backgroundColor: getCosmicTraditionHex(activeTraditionFilter) }}
                aria-hidden="true"
              />
              <span className="cosmic-tradition-filter-text">
                <strong>
                  {TRADITION_META[activeTraditionFilter]?.label ?? activeTraditionFilter}
                </strong>
                <span aria-hidden="true"> · </span>
                <span className="mono-meta">
                  {traditionBookCounts.get(activeTraditionFilter) ?? 0} books
                </span>
              </span>
              {onInspectTradition && (
                <button
                  type="button"
                  className="cosmic-tradition-filter-about"
                  onClick={() => onInspectTradition(activeTraditionFilter)}
                  data-testid="tradition-filter-about-btn"
                >
                  <span>About</span>
                  <span aria-hidden="true">↗</span>
                </button>
              )}
              <button
                type="button"
                className="cosmic-tradition-filter-clear"
                aria-label="Clear tradition filter"
                onClick={() => {
                  void hapticLight();
                  setActiveTraditionFilter(null);
                }}
              >
                <X size={12} />
              </button>
            </div>
          )}

          {/* Tier 1: Focused Book Source Preview Card */}
          {focusedBook && (
            <div
              className="cosmic-prebook-card"
              data-book-id={focusedBook.id}
              data-scroll-archetype={getScrollArchetype(focusedBook)}
              data-testid="focused-book-nameplate"
            >
              <div className="cosmic-prebook-header">
                <div className="cosmic-prebook-meta">
                  <div className="cosmic-prebook-eyebrow mono-meta">
                    #{focusedBook.order} · {focusedBook.testament} · {focusedBook.category}
                  </div>
                  <div className="cosmic-prebook-title-row">
                    <span className="cosmic-prebook-title">{focusedBook.name}</span>
                    <span className="cosmic-prebook-sub mono-meta">
                      Oldest ~{Math.round(focusedBook.oldestSourceAgeYears).toLocaleString()} yrs ·{' '}
                      {focusedBook.chapterCount} ch
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  className="cosmic-focused-open-btn"
                  data-testid="open-focused-book-btn"
                  aria-label={`Open ${focusedBook.name}`}
                  onClick={() => openBookWithFlight(focusedBook.id)}
                >
                  <span>Open Book</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>

              {/* Visual Source Basis Strip */}
              <div className="cosmic-source-basis">
                <div className="cosmic-source-basis-head">
                  <span className="cosmic-source-basis-label">Source Basis</span>
                  <span className="cosmic-source-basis-median mono-meta">
                    {highlightedTradition && onInspectTradition ? (
                      <button
                        type="button"
                        className="cosmic-source-inspect-btn"
                        data-testid="inspect-highlighted-tradition-btn"
                        onClick={() => onInspectTradition(highlightedTradition)}
                      >
                        <span>
                          About {TRADITION_META[highlightedTradition]?.shortLabel ?? highlightedTradition}
                        </span>
                        <span aria-hidden="true">↗</span>
                      </button>
                    ) : (
                      `Median ~${Math.round(focusedBook.medianOldestSourceAgeYears).toLocaleString()} yrs`
                    )}
                  </span>
                </div>

                <div
                  className="cosmic-source-bar"
                  role="img"
                  aria-label={`Source basis breakdown for ${focusedBook.name}`}
                >
                  {focusedBook.sourcePercentages.map((item) => {
                    if (item.percentage <= 0) return null;
                    const color = getCosmicTraditionHex(item.tradition);
                    const isDimmed =
                      highlightedTradition !== null && item.tradition !== highlightedTradition;
                    return (
                      <div
                        key={item.key}
                        className="cosmic-source-bar-seg"
                        style={{
                          width: `${item.percentage}%`,
                          backgroundColor: color,
                          opacity: isDimmed ? 0.32 : 1,
                        }}
                        title={`${item.label}: ${formatBasisPct(item.percentage)}`}
                      />
                    );
                  })}
                </div>

                <div
                  className="cosmic-source-chips no-scrollbar"
                  role="list"
                  aria-label="Contributing source traditions"
                >
                  {focusedBook.sourcePercentages.map((item) => {
                    if (item.percentage <= 0) return null;
                    const isTradition = item.tradition !== 'editorial_assumption';
                    const shortName = TRADITION_META[item.tradition]?.shortLabel ?? item.label;
                    const color = getCosmicTraditionHex(item.tradition);
                    const isSelected = isTradition && highlightedTradition === item.tradition;
                    const pctLabel = formatBasisPct(item.percentage);

                    if (!isTradition) {
                      return (
                        <span key={item.key} className="cosmic-source-chip is-static" role="listitem">
                          <span
                            className="cosmic-source-chip-dot"
                            style={{ backgroundColor: color }}
                          />
                          <span>{shortName}</span>
                          <strong className="mono-meta">{pctLabel}</strong>
                        </span>
                      );
                    }

                    const tradition = item.tradition as ManuscriptTradition;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="listitem"
                        aria-pressed={isSelected}
                        data-testid={`source-chip-${tradition}`}
                        className={`cosmic-source-chip${isSelected ? ' is-selected' : ''}`}
                        style={isSelected ? { borderColor: color } : undefined}
                        onClick={() => {
                          void hapticSelection();
                          setActiveTraditionFilter(null);
                          setHighlightedTradition((prev) =>
                            prev === tradition ? null : tradition
                          );
                        }}
                      >
                        <span
                          className="cosmic-source-chip-dot"
                          style={{ backgroundColor: color }}
                        />
                        <span>{shortName}</span>
                        <strong className="mono-meta">{pctLabel}</strong>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tier 2: Slim Canon Scrubber */}
          <div className="cosmic-canon-track-row">
            <span className="cosmic-canon-edge-label">Gen</span>
            <div
              ref={trackElRef}
              className="cosmic-canon-track"
              role="slider"
              aria-label="Canon horizontal position from Genesis to Revelation"
              aria-valuemin={1}
              aria-valuemax={sortedBooks.length}
              aria-valuenow={focusedBook ? focusedBook.order : middleBookIndex + 1}
              onPointerDown={handleTrackPointerDown}
              onPointerMove={handleTrackPointerMove}
              onPointerUp={handleTrackPointerUp}
              onPointerCancel={handleTrackPointerUp}
            >
              <div className="cosmic-canon-rail">
                <div className="cosmic-canon-ot-nt-tick" />
              </div>
              <div ref={trackThumbRef} className="cosmic-canon-thumb" />
            </div>
            <span className="cosmic-canon-edge-label">Rev</span>
            <span ref={trackCounterRef} className="cosmic-canon-counter mono-meta">
              {`${focusedBook ? focusedBook.order : middleBookIndex + 1}/${sortedBooks.length}`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
