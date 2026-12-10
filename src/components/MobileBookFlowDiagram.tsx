import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, ExternalLink, RotateCcw } from 'lucide-react';
import type {
  BookAnalysis,
  FlowLink,
  FlowNode,
  Manuscript,
  ManuscriptTradition,
} from '../types/bible';
import {
  getCollectionForManuscript,
  getTraditionColor,
  getTraditionLabel,
} from '../constants/traditions';

export interface MobileBookFlowDiagramProps {
  book: BookAnalysis;
  manuscriptsById: Map<string, Manuscript>;
  onSelectManuscript: (manuscriptId: string) => void;
}

interface PositionedNode {
  node: FlowNode;
  effectiveTradition?: ManuscriptTradition | 'editorial_assumption' | 'translation';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

interface PositionedLink {
  link: FlowLink;
  sourceNode: PositionedNode;
  targetNode: PositionedNode;
  sy0: number;
  sy1: number;
  ty0: number;
  ty1: number;
  color: string;
}

interface VerticalRibbon {
  key: string;
  link: FlowLink;
  sourceNode: FlowNode;
  targetNode: FlowNode;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  strokeWidth: number;
  color: string;
  isAssumption: boolean;
}

const STAGE_HEADERS: Array<{
  stage: 1 | 2 | 3 | 4;
  title: string;
  mobileTitle: string;
  subtitle: string;
}> = [
  {
    stage: 1,
    title: '1. Ancient Scrolls & Codices',
    mobileTitle: '1. Ancient Scrolls & Codices',
    subtitle: 'Extant physical witnesses',
  },
  {
    stage: 2,
    title: '2. Critical Text & Assumptions',
    mobileTitle: '2. Critical Text & Editorial Choices',
    subtitle: 'Consolidated base & variants',
  },
  {
    stage: 3,
    title: '3. Translation Lineage',
    mobileTitle: '3. Translation Lineage',
    subtitle: 'Historical English chain',
  },
  {
    stage: 4,
    title: '4. Modern English Text',
    mobileTitle: '4. Modern English Text',
    subtitle: 'Published rendering & notes',
  },
];

const SVG_WIDTH = 1040;
const HEADER_HEIGHT = 54;
const BOTTOM_PAD = 22;
const NODE_WIDTH = 204;
const STAGE_X: Record<1 | 2 | 3 | 4, number> = {
  1: 18,
  2: 284,
  3: 550,
  4: 816,
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ',
  h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ',
  o: 'ᵒ', p: 'ᵖ', q: 'ᵠ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ',
  v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
  A: 'ᴬ', B: 'ᴮ', D: 'ᴰ', E: 'ᴱ', G: 'ᴳ', H: 'ᴴ', I: 'ᴵ',
  J: 'ᴶ', K: 'ᴷ', L: 'ᴸ', M: 'ᴹ', N: 'ᴺ', O: 'ᴼ', P: 'ᴾ',
  R: 'ᴿ', T: 'ᵀ', U: 'ᵁ', V: 'ⱽ', W: 'ᵂ',
};

function formatSuperscripts(text: string): string {
  return text.replace(/\^([a-zA-Z])(?![a-zA-Z])/g, (_, ch) => SUPERSCRIPT_MAP[ch] ?? `^${ch}`);
}

function wrapSvgLines(text: string, maxChars = 25, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word.slice(0, maxChars - 1) + '…');
        current = '';
      }
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current.length > maxChars ? `${current.slice(0, maxChars - 1)}…` : current);
  }
  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < text.trim().length && !lines[maxLines - 1].endsWith('…')) {
      const last = lines[maxLines - 1];
      lines[maxLines - 1] =
        last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
    }
  }
  return lines.length > 0 ? lines : [text];
}

function buildAdjacency(links: FlowLink[]): {
  forward: Record<string, string[]>;
  backward: Record<string, string[]>;
} {
  const forward: Record<string, string[]> = {};
  const backward: Record<string, string[]> = {};
  for (const link of links) {
    if (!forward[link.source]) forward[link.source] = [];
    forward[link.source].push(link.target);
    if (!backward[link.target]) backward[link.target] = [];
    backward[link.target].push(link.source);
  }
  return { forward, backward };
}

function collectConnectedNodes(
  startId: string,
  forward: Record<string, string[]>,
  backward: Record<string, string[]>
): Set<string> {
  const visited = new Set<string>([startId]);
  const walk = (id: string, adj: Record<string, string[]>) => {
    for (const next of adj[id] ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        walk(next, adj);
      }
    }
  };
  walk(startId, forward);
  walk(startId, backward);
  return visited;
}

function getModernStageLabel(rawLabel: string): string {
  if (/^esv\b/i.test(rawLabel.trim())) {
    return rawLabel.replace(/^ESV\s+/i, 'Modern English · ').replace(/\s*\([^)]*\)$/, '');
  }
  return rawLabel;
}

function formatFlowNodeDisplay(
  node: FlowNode,
  ms: Manuscript | undefined
): { title: string; sublabel: string | undefined } {
  if (node.stage === 4) {
    return {
      title: formatSuperscripts(getModernStageLabel(node.label)),
      sublabel: node.sublabel ? formatSuperscripts(node.sublabel) : undefined,
    };
  }
  if (node.stage === 1 && ms) {
    const shortSiglum =
      ms.id === 'leningrad-codex'
        ? 'B19ᴬ'
        : ms.siglum.replace(/\s*\([^)]*\)\s*$/, '').trim();
    return {
      title: formatSuperscripts(ms.name),
      sublabel: formatSuperscripts(`${shortSiglum} · ${ms.dateDisplay}`),
    };
  }
  // Fallback for any nested parens even if ms wasn't found
  const cleanTitle = node.label.replace(/\s*\([^()]*\([^()]*\)[^()]*\)\s*$/, '').trim();
  return {
    title: formatSuperscripts(cleanTitle || node.label),
    sublabel: node.sublabel ? formatSuperscripts(node.sublabel) : undefined,
  };
}

export const MobileBookFlowDiagram: React.FC<MobileBookFlowDiagramProps> = ({
  book,
  manuscriptsById,
  onSelectManuscript,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const verticalStageRef = useRef<HTMLDivElement | null>(null);
  const nodeButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : true
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedLinkKey, setSelectedLinkKey] = useState<string | null>(null);
  const [verticalSvgSize, setVerticalSvgSize] = useState<{ w: number; h: number }>({
    w: 360,
    h: 480,
  });
  const [verticalRibbons, setVerticalRibbons] = useState<VerticalRibbon[]>([]);

  useEffect(() => {
    setSelectedNodeId(null);
    setSelectedLinkKey(null);
  }, [book.id]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setIsPortrait(entry.contentRect.width < 640);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const nodesById = useMemo(() => {
    const map = new Map<string, FlowNode>();
    for (const node of book.flowDiagram.nodes) {
      map.set(node.id, node);
    }
    return map;
  }, [book.flowDiagram.nodes]);

  const nodesByStage = useMemo(() => {
    const grouped: Record<1 | 2 | 3 | 4, FlowNode[]> = { 1: [], 2: [], 3: [], 4: [] };
    for (const node of book.flowDiagram.nodes) {
      grouped[node.stage].push(node);
    }
    return grouped;
  }, [book.flowDiagram.nodes]);

  const adjacency = useMemo(
    () => buildAdjacency(book.flowDiagram.links),
    [book.flowDiagram.links]
  );

  // Horizontal Sankey layout for >= 640px
  const horizontalLayout = useMemo(() => {
    const rawNodes = book.flowDiagram.nodes;
    const rawLinks = book.flowDiagram.links;

    const stageGap = 13;
    const computeNodeHeight = (node: FlowNode, stageCount: number): number => {
      const ms = node.manuscriptId ? manuscriptsById.get(node.manuscriptId) : undefined;
      const disp = formatFlowNodeDisplay(node, ms);
      const lineCount = wrapSvgLines(disp.title, 25, 2).length;
      const baseScale = stageCount <= 2 ? 1.5 : stageCount <= 4 ? 1.05 : 0.72;
      const weighted = 38 + Math.min(72, Math.max(0, node.weight) * 0.75) * baseScale;
      const minH = lineCount > 1 ? (node.manuscriptId ? 66 : 58) : node.manuscriptId ? 56 : 48;
      return Math.round(Math.max(minH, Math.min(122, weighted)));
    };

    const columnHeights: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const nodeHeights = new Map<string, number>();

    ([1, 2, 3, 4] as const).forEach((stage) => {
      const list = nodesByStage[stage];
      let total = 0;
      list.forEach((node, idx) => {
        const h = computeNodeHeight(node, list.length);
        nodeHeights.set(node.id, h);
        total += h + (idx > 0 ? stageGap : 0);
      });
      columnHeights[stage] = total;
    });

    const maxColHeight = Math.max(240, ...Object.values(columnHeights));
    const svgHeight = HEADER_HEIGHT + maxColHeight + BOTTOM_PAD;

    const positionedById: Record<string, PositionedNode> = {};
    const positionedNodes: PositionedNode[] = [];

    ([1, 2, 3, 4] as const).forEach((stage) => {
      const list = nodesByStage[stage];
      const colHeight = columnHeights[stage];
      let currentY = HEADER_HEIGHT + Math.max(0, (maxColHeight - colHeight) / 2);

      for (const node of list) {
        const height = nodeHeights.get(node.id) ?? 52;
        const ms = node.manuscriptId ? manuscriptsById.get(node.manuscriptId) : undefined;
        const effectiveTradition = ms?.tradition ?? node.tradition;
        const color = node.isAssumption ? '#B34B3A' : getTraditionColor(effectiveTradition);
        const placed: PositionedNode = {
          node,
          effectiveTradition,
          x: STAGE_X[stage],
          y: currentY,
          width: NODE_WIDTH,
          height,
          color,
        };
        positionedById[node.id] = placed;
        positionedNodes.push(placed);
        currentY += height + stageGap;
      }
    });

    const outgoingSum: Record<string, number> = {};
    const incomingSum: Record<string, number> = {};
    for (const link of rawLinks) {
      const w = Math.max(1, link.value);
      outgoingSum[link.source] = (outgoingSum[link.source] ?? 0) + w;
      incomingSum[link.target] = (incomingSum[link.target] ?? 0) + w;
    }

    const outOffset: Record<string, number> = {};
    const inOffset: Record<string, number> = {};

    const sortedLinks = [...rawLinks].sort((a, b) => {
      const sa = positionedById[a.source];
      const sb = positionedById[b.source];
      const ta = positionedById[a.target];
      const tb = positionedById[b.target];
      return (sa?.y ?? 0) - (sb?.y ?? 0) || (ta?.y ?? 0) - (tb?.y ?? 0);
    });

    const positionedLinks: PositionedLink[] = [];
    for (const link of sortedLinks) {
      const sourceNode = positionedById[link.source];
      const targetNode = positionedById[link.target];
      if (!sourceNode || !targetNode) continue;

      const w = Math.max(1, link.value);
      const srcTotal = Math.max(1, outgoingSum[link.source] ?? w);
      const tgtTotal = Math.max(1, incomingSum[link.target] ?? w);

      const srcBandPadding = Math.min(8, sourceNode.height * 0.14);
      const tgtBandPadding = Math.min(8, targetNode.height * 0.14);
      const srcUsable = Math.max(12, sourceNode.height - srcBandPadding * 2);
      const tgtUsable = Math.max(12, targetNode.height - tgtBandPadding * 2);

      const srcThickness = Math.max(3, (w / srcTotal) * srcUsable);
      const tgtThickness = Math.max(3, (w / tgtTotal) * tgtUsable);

      const sStart = sourceNode.y + srcBandPadding + (outOffset[link.source] ?? 0);
      const tStart = targetNode.y + tgtBandPadding + (inOffset[link.target] ?? 0);

      outOffset[link.source] = (outOffset[link.source] ?? 0) + srcThickness;
      inOffset[link.target] = (inOffset[link.target] ?? 0) + tgtThickness;

      const color =
        link.isAssumption || sourceNode.node.isAssumption || targetNode.node.isAssumption
          ? '#B34B3A'
          : sourceNode.color;

      positionedLinks.push({
        link,
        sourceNode,
        targetNode,
        sy0: sStart,
        sy1: Math.min(sourceNode.y + sourceNode.height - 2, sStart + srcThickness),
        ty0: tStart,
        ty1: Math.min(targetNode.y + targetNode.height - 2, tStart + tgtThickness),
        color,
      });
    }

    return {
      svgHeight,
      positionedNodes,
      positionedLinks,
      positionedById,
      hasData: rawNodes.length > 0,
    };
  }, [book.flowDiagram.links, book.flowDiagram.nodes, manuscriptsById, nodesByStage]);

  // Measure vertical card coordinates so SVG cubic-Bézier ribbons align pixel-for-pixel
  const measureVerticalRibbons = useCallback(() => {
    if (!isPortrait) return;
    const stageEl = verticalStageRef.current;
    if (!stageEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    if (stageRect.width <= 0 || stageRect.height <= 0) return;

    const scaleX = stageEl.offsetWidth > 0 ? stageRect.width / stageEl.offsetWidth : 1;
    const scaleY = stageEl.offsetHeight > 0 ? stageRect.height / stageEl.offsetHeight : 1;

    const rectById = new Map<string, { left: number; top: number; width: number; height: number }>();
    for (const node of book.flowDiagram.nodes) {
      const btn = nodeButtonRefs.current[node.id];
      if (!btn) continue;
      const r = btn.getBoundingClientRect();
      rectById.set(node.id, {
        left: (r.left - stageRect.left) / scaleX,
        top: (r.top - stageRect.top) / scaleY,
        width: r.width / scaleX,
        height: r.height / scaleY,
      });
    }

    const outgoingCount: Record<string, number> = {};
    const incomingCount: Record<string, number> = {};
    for (const link of book.flowDiagram.links) {
      outgoingCount[link.source] = (outgoingCount[link.source] ?? 0) + 1;
      incomingCount[link.target] = (incomingCount[link.target] ?? 0) + 1;
    }

    const outSeen: Record<string, number> = {};
    const inSeen: Record<string, number> = {};

    const nextRibbons: VerticalRibbon[] = [];
    book.flowDiagram.links.forEach((link, idx) => {
      const src = nodesById.get(link.source);
      const dst = nodesById.get(link.target);
      const sr = rectById.get(link.source);
      const dr = rectById.get(link.target);
      if (!src || !dst || !sr || !dr) return;

      const outTotal = outgoingCount[link.source] ?? 1;
      const inTotal = incomingCount[link.target] ?? 1;
      const outIdx = outSeen[link.source] ?? 0;
      const inIdx = inSeen[link.target] ?? 0;
      outSeen[link.source] = outIdx + 1;
      inSeen[link.target] = inIdx + 1;

      const outFrac = (outIdx + 1) / (outTotal + 1);
      const inFrac = (inIdx + 1) / (inTotal + 1);

      const sx = sr.left + sr.width * (0.2 + outFrac * 0.6);
      const sy = sr.top + sr.height;
      const tx = dr.left + dr.width * (0.2 + inFrac * 0.6);
      const ty = dr.top;

      const ms = src.manuscriptId ? manuscriptsById.get(src.manuscriptId) : undefined;
      const effTradition = ms?.tradition ?? src.tradition;
      const isAssumption = Boolean(link.isAssumption || src.isAssumption || dst.isAssumption);
      const color = isAssumption ? '#B34B3A' : getTraditionColor(effTradition);
      const strokeWidth = Math.max(2, Math.min(8.5, 1.6 + (Math.max(1, link.value) / 100) * 7.5));

      nextRibbons.push({
        key: `${link.source}->${link.target}-${idx}`,
        link,
        sourceNode: src,
        targetNode: dst,
        sx,
        sy,
        tx,
        ty,
        strokeWidth,
        color,
        isAssumption,
      });
    });

    setVerticalSvgSize({
      w: Math.max(280, Math.round(stageEl.offsetWidth)),
      h: Math.max(240, Math.round(stageEl.offsetHeight)),
    });
    setVerticalRibbons(nextRibbons);
  }, [book.flowDiagram.links, book.flowDiagram.nodes, isPortrait, manuscriptsById, nodesById]);

  useLayoutEffect(() => {
    measureVerticalRibbons();
  }, [measureVerticalRibbons]);

  useEffect(() => {
    if (!isPortrait) return;
    const stageEl = verticalStageRef.current;
    if (!stageEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      measureVerticalRibbons();
    });
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, [isPortrait, measureVerticalRibbons]);

  const highlightedNodeIds = useMemo(() => {
    if (selectedNodeId) {
      return collectConnectedNodes(selectedNodeId, adjacency.forward, adjacency.backward);
    }
    if (selectedLinkKey) {
      const idx = book.flowDiagram.links.findIndex(
        (l, i) => `${l.source}->${l.target}-${i}` === selectedLinkKey
      );
      if (idx >= 0) {
        const l = book.flowDiagram.links[idx];
        return new Set([l.source, l.target]);
      }
    }
    return null;
  }, [adjacency, book.flowDiagram.links, selectedLinkKey, selectedNodeId]);

  const activeNode = selectedNodeId ? nodesById.get(selectedNodeId) ?? null : null;
  const activeNodeMs = activeNode?.manuscriptId
    ? manuscriptsById.get(activeNode.manuscriptId) ?? null
    : null;
  const activeNodeTradition = activeNodeMs?.tradition ?? activeNode?.tradition;
  const activeNodeCollection = activeNode?.manuscriptId
    ? getCollectionForManuscript(activeNode.manuscriptId)
    : null;

  const activeLink = useMemo(() => {
    if (!selectedLinkKey) return null;
    const found = book.flowDiagram.links.find(
      (l, idx) => `${l.source}->${l.target}-${idx}` === selectedLinkKey
    );
    if (!found) return null;
    const src = nodesById.get(found.source);
    const dst = nodesById.get(found.target);
    if (!src || !dst) return null;
    const srcMs = src.manuscriptId ? manuscriptsById.get(src.manuscriptId) : undefined;
    const isAssumption = Boolean(found.isAssumption || src.isAssumption || dst.isAssumption);
    const color = isAssumption
      ? '#B34B3A'
      : getTraditionColor(srcMs?.tradition ?? src.tradition);
    return { link: found, src, dst, color, isAssumption };
  }, [book.flowDiagram.links, manuscriptsById, nodesById, selectedLinkKey]);

  const activeBranches = useMemo(() => {
    const traditions: ManuscriptTradition[] = [];
    const seenTrad = new Set<ManuscriptTradition>();
    const collections: Array<{ id: string; label: string; color: string }> = [];
    const seenCol = new Set<string>();

    for (const node of nodesByStage[1]) {
      const ms = node.manuscriptId ? manuscriptsById.get(node.manuscriptId) : undefined;
      const trad = ms?.tradition ?? node.tradition;
      if (
        trad &&
        trad !== 'editorial_assumption' &&
        trad !== 'translation' &&
        !seenTrad.has(trad)
      ) {
        seenTrad.add(trad);
        traditions.push(trad);
      }
      if (ms) {
        const col = getCollectionForManuscript(ms.id);
        if (col && !seenCol.has(col.id)) {
          seenCol.add(col.id);
          collections.push({
            id: col.id,
            label: col.shortLabel,
            color: getTraditionColor(ms.tradition),
          });
        }
      }
    }

    const hasAssumptions = book.flowDiagram.nodes.some((n) => n.isAssumption) ||
      book.flowDiagram.links.some((l) => l.isAssumption);

    return { traditions, collections, hasAssumptions };
  }, [book.flowDiagram.links, book.flowDiagram.nodes, manuscriptsById, nodesByStage]);

  const handleTapNode = (nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedLinkKey(null);
    setSelectedNodeId((prev) => (prev === nodeId ? null : nodeId));
  };

  const handleTapLink = (linkKey: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedNodeId(null);
    setSelectedLinkKey((prev) => (prev === linkKey ? null : linkKey));
  };

  const clearSelection = () => {
    setSelectedNodeId(null);
    setSelectedLinkKey(null);
  };

  const truncate = (text: string, max: number) =>
    text.length > max ? `${text.slice(0, max - 1)}…` : text;

  return (
    <div
      ref={containerRef}
      className="mbf-root"
      data-tour="overview-flow"
      data-testid="mobile-book-flow"
    >
      {/* Legend Strip */}
      <div className="mbf-legend-strip" aria-label="Witness traditions in this book">
        {activeBranches.traditions.map((trad) => (
          <span key={trad} className="mbf-legend-pill">
            <span
              className="archival-legend-swatch"
              style={{ backgroundColor: getTraditionColor(trad) }}
            />
            <span>{getTraditionLabel(trad)}</span>
          </span>
        ))}
        {activeBranches.collections.map((col) => (
          <span
            key={col.id}
            className="mbf-legend-pill is-collection"
            style={{ borderColor: col.color }}
          >
            <span>{col.label}</span>
          </span>
        ))}
        {activeBranches.hasAssumptions && (
          <span className="mbf-legend-pill is-assumption">
            <span className="mbf-legend-dash" aria-hidden="true" />
            <span>Textual decision / variant</span>
          </span>
        )}
      </div>

      {/* Responsive Interactive Diagram */}
      {isPortrait ? (
        <div
          ref={verticalStageRef}
          className="mbf-vertical-stage"
          onClick={clearSelection}
          role="region"
          aria-label={`Four-stage vertical manuscript and translation flow for ${book.name}`}
        >
          {/* SVG Cubic-Bézier Ribbon Layer connecting stages top-to-bottom */}
          <svg
            className="mbf-vertical-svg"
            viewBox={`0 0 ${verticalSvgSize.w} ${verticalSvgSize.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {verticalRibbons.map((rb) => {
              const midY = (rb.sy + rb.ty) / 2;
              const d = `M ${rb.sx.toFixed(1)} ${rb.sy.toFixed(1)} C ${rb.sx.toFixed(1)} ${midY.toFixed(1)}, ${rb.tx.toFixed(1)} ${midY.toFixed(1)}, ${rb.tx.toFixed(1)} ${rb.ty.toFixed(1)}`;
              const isExact = selectedLinkKey === rb.key;
              const isConnected =
                isExact ||
                (highlightedNodeIds !== null &&
                  highlightedNodeIds.has(rb.link.source) &&
                  highlightedNodeIds.has(rb.link.target));
              const isDimmed =
                (selectedNodeId !== null || selectedLinkKey !== null) && !isConnected;

              return (
                <g key={rb.key}>
                  <path
                    d={d}
                    fill="none"
                    stroke={rb.color}
                    strokeWidth={isConnected ? rb.strokeWidth + 1.2 : rb.strokeWidth}
                    strokeOpacity={isConnected ? 0.85 : isDimmed ? 0.1 : 0.36}
                    strokeDasharray={rb.isAssumption ? '5 4' : undefined}
                    strokeLinecap="round"
                    style={{ transition: 'stroke-opacity 160ms ease, stroke-width 160ms ease' }}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={16}
                    style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
                    onClick={(e) => handleTapLink(rb.key, e)}
                  />
                </g>
              );
            })}
          </svg>

          {/* 4 Stacked Stage Bands */}
          <div className="mbf-vertical-bands">
            {STAGE_HEADERS.map((hdr) => {
              const stageNodes = nodesByStage[hdr.stage];
              const colClass =
                stageNodes.length <= 1
                  ? 'cols-1'
                  : stageNodes.length === 2
                    ? 'cols-2'
                    : 'cols-multi';
              return (
                <div key={hdr.stage} className="mbf-stage-band">
                  <div className="mbf-stage-band-head">
                    <span className="mbf-stage-band-title">{hdr.mobileTitle}</span>
                    <span className="mbf-stage-band-sub">{hdr.subtitle}</span>
                  </div>

                  <div className={`mbf-stage-nodes ${colClass}`}>
                    {stageNodes.map((node) => {
                      const ms = node.manuscriptId
                        ? manuscriptsById.get(node.manuscriptId)
                        : undefined;
                      const effectiveTradition = ms?.tradition ?? node.tradition;
                      const accent = node.isAssumption
                        ? '#B34B3A'
                        : getTraditionColor(effectiveTradition);
                      const isHighlighted =
                        highlightedNodeIds === null || highlightedNodeIds.has(node.id);
                      const isSelected = selectedNodeId === node.id;
                      const disp = formatFlowNodeDisplay(node, ms);

                      return (
                        <button
                          key={node.id}
                          ref={(el) => {
                            nodeButtonRefs.current[node.id] = el;
                          }}
                          type="button"
                          data-flow-node-id={node.id}
                          data-testid={`flow-node-${node.id}`}
                          className={`mbf-vnode ${isSelected ? 'is-selected' : ''} ${
                            node.isAssumption ? 'is-assumption' : ''
                          } ${!isHighlighted ? 'is-dimmed' : ''}`}
                          style={{ '--node-accent': accent } as React.CSSProperties}
                          onClick={(e) => handleTapNode(node.id, e)}
                        >
                          <span className="mbf-vnode-bar" aria-hidden="true" />
                          <span className="mbf-vnode-content">
                            <span className="mbf-vnode-title">{disp.title}</span>
                            {disp.sublabel && (
                              <span className="mbf-vnode-sub">{disp.sublabel}</span>
                            )}
                            <span className="mbf-vnode-meta">
                              <span>{Math.round(node.weight)}%</span>
                              {ms && (
                                <span className="mbf-vnode-tap">
                                  Tap to trace
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          className="mbf-horizontal-wrap"
          onClick={clearSelection}
          role="region"
          aria-label={`Four-stage horizontal manuscript and translation flow for ${book.name}`}
        >
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${horizontalLayout.svgHeight}`}
            className="mbf-horizontal-svg"
            role="img"
            aria-label={`Four-stage source-to-book flow for ${book.name}`}
          >
            {STAGE_HEADERS.map((col) => {
              const x = STAGE_X[col.stage];
              return (
                <g key={col.stage}>
                  {col.stage > 1 && (
                    <line
                      x1={x - 32}
                      y1={14}
                      x2={x - 32}
                      y2={horizontalLayout.svgHeight - 14}
                      stroke="#E5DDD0"
                      strokeWidth={1}
                      strokeDasharray="3 4"
                    />
                  )}
                  <text
                    x={x}
                    y={23}
                    fill="#1E1B18"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="Inter, sans-serif"
                  >
                    {col.title}
                  </text>
                  <text
                    x={x}
                    y={39}
                    fill="#6B6054"
                    fontSize="10"
                    fontFamily="Inter, sans-serif"
                  >
                    {col.subtitle}
                  </text>
                </g>
              );
            })}

            <g>
              {horizontalLayout.positionedLinks.map((pl, idx) => {
                const linkKey = `${pl.link.source}->${pl.link.target}-${idx}`;
                const sx = pl.sourceNode.x + pl.sourceNode.width;
                const tx = pl.targetNode.x;
                const cx = (sx + tx) / 2;

                const pathD = [
                  `M ${sx} ${pl.sy0}`,
                  `C ${cx} ${pl.sy0}, ${cx} ${pl.ty0}, ${tx} ${pl.ty0}`,
                  `L ${tx} ${pl.ty1}`,
                  `C ${cx} ${pl.ty1}, ${cx} ${pl.sy1}, ${sx} ${pl.sy1}`,
                  'Z',
                ].join(' ');

                const isExact = selectedLinkKey === linkKey;
                const isConnected =
                  isExact ||
                  (highlightedNodeIds !== null &&
                    highlightedNodeIds.has(pl.link.source) &&
                    highlightedNodeIds.has(pl.link.target));
                const isDimmed =
                  (selectedNodeId !== null || selectedLinkKey !== null) && !isConnected;

                return (
                  <path
                    key={linkKey}
                    d={pathD}
                    fill={pl.color}
                    fillOpacity={isConnected ? 0.56 : isDimmed ? 0.08 : 0.24}
                    stroke={pl.link.isAssumption ? '#B34B3A' : pl.color}
                    strokeOpacity={isConnected ? 0.78 : pl.link.isAssumption ? 0.45 : 0.16}
                    strokeWidth={pl.link.isAssumption ? 1.2 : 0.6}
                    strokeDasharray={pl.link.isAssumption ? '4 3' : undefined}
                    style={{ transition: 'fill-opacity 150ms ease', cursor: 'pointer' }}
                    onClick={(e) => handleTapLink(linkKey, e)}
                  />
                );
              })}
            </g>

            <g>
              {horizontalLayout.positionedNodes.map((pn) => {
                const { node } = pn;
                const ms = node.manuscriptId ? manuscriptsById.get(node.manuscriptId) : undefined;
                const isHighlighted =
                  highlightedNodeIds === null || highlightedNodeIds.has(node.id);
                const isSelected = selectedNodeId === node.id;
                const disp = formatFlowNodeDisplay(node, ms);
                const titleLines = wrapSvgLines(disp.title, 25, 2);
                const subY = pn.y + (titleLines.length > 1 ? 41 : 30);

                return (
                  <g
                    key={node.id}
                    data-testid={`flow-node-${node.id}`}
                    style={{
                      cursor: 'pointer',
                      opacity: isHighlighted ? 1 : 0.24,
                      transition: 'opacity 150ms ease',
                    }}
                    onClick={(e) => handleTapNode(node.id, e)}
                  >
                    <rect
                      x={pn.x}
                      y={pn.y}
                      width={pn.width}
                      height={pn.height}
                      rx={6}
                      fill="#FCFAF6"
                      stroke={isSelected ? '#1E1B18' : node.isAssumption ? '#B34B3A' : '#D5CCB9'}
                      strokeWidth={isSelected ? 1.8 : 1}
                      strokeDasharray={node.isAssumption ? '4 2.5' : undefined}
                    />
                    <rect x={pn.x} y={pn.y} width={4} height={pn.height} rx={2} fill={pn.color} />
                    <text
                      x={pn.x + 10}
                      y={pn.y + 16}
                      fill="#1E1B18"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="Inter, sans-serif"
                    >
                      {titleLines.map((line, lIdx) => (
                        <tspan key={lIdx} x={pn.x + 10} dy={lIdx === 0 ? 0 : 13}>
                          {line}
                        </tspan>
                      ))}
                    </text>
                    {disp.sublabel && (
                      <text
                        x={pn.x + 10}
                        y={subY}
                        fill="#6B6054"
                        fontSize="9.5"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {truncate(disp.sublabel, 29)}
                      </text>
                    )}
                    {ms && pn.height >= 54 && (
                      <text
                        x={pn.x + 10}
                        y={pn.y + pn.height - 7}
                        fill={pn.color}
                        fontSize="9.5"
                        fontWeight="600"
                        fontFamily="Inter, sans-serif"
                      >
                        {truncate(`${ms.siglum.replace(/\s*\([^)]*\)\s*$/, '').trim()} · Tap to inspect`, 30)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      )}

      {/* Inline Node / Ribbon Inspector Card */}
      <div className="mbf-inspector-card" data-testid="flow-inspector-card">
        {activeNode ? (
          <div className="mbf-inspector-body">
            <div className="mbf-inspector-head">
              <div className="mbf-inspector-title-row">
                <span
                  className="archival-legend-swatch"
                  style={{
                    backgroundColor: activeNode.isAssumption
                      ? '#B34B3A'
                      : getTraditionColor(activeNodeTradition),
                  }}
                />
                <strong className="mbf-inspector-title">
                  {formatSuperscripts(
                    activeNode.stage === 4 ? getModernStageLabel(activeNode.label) : activeNode.label
                  )}
                </strong>
                {activeNodeTradition &&
                  activeNodeTradition !== 'editorial_assumption' &&
                  activeNodeTradition !== 'translation' && (
                    <span className="mbf-inspector-pill">
                      {getTraditionLabel(activeNodeTradition)}
                    </span>
                  )}
                {activeNodeCollection && (
                  <span className="mbf-inspector-pill is-collection">
                    {activeNodeCollection.shortLabel}
                  </span>
                )}
              </div>

              <button
                type="button"
                className="mbf-reset-trace-btn"
                onClick={clearSelection}
                aria-label="Reset highlighted path"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>
            </div>

            {activeNode.sublabel && (
              <div className="mbf-inspector-sub font-mono">
                {formatSuperscripts(activeNode.sublabel)} · Flow weight {Math.round(activeNode.weight)}%
              </div>
            )}

            {activeNode.detail && (
              <p className="mbf-inspector-detail">{formatSuperscripts(activeNode.detail)}</p>
            )}

            {activeNode.isAssumption && (
              <div className="mbf-inspector-assumption">
                <AlertTriangle size={13} />
                <span>Editorial comparison or textual variant decision</span>
              </div>
            )}

            {activeNode.manuscriptId && activeNodeMs && (
              <div className="mbf-inspector-actions">
                <button
                  type="button"
                  className="archival-btn archival-btn-primary mbf-inspect-source-btn"
                  onClick={() => onSelectManuscript(activeNode.manuscriptId!)}
                  data-testid="flow-inspect-source-btn"
                >
                  <span>Inspect Source</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
        ) : activeLink ? (
          <div className="mbf-inspector-body">
            <div className="mbf-inspector-head">
              <div className="mbf-inspector-title-row">
                <span
                  className="archival-legend-swatch"
                  style={{ backgroundColor: activeLink.color }}
                />
                <strong className="mbf-inspector-title">
                  {activeLink.src.label} →{' '}
                  {activeLink.dst.stage === 4
                    ? getModernStageLabel(activeLink.dst.label)
                    : activeLink.dst.label}
                </strong>
              </div>
              <button
                type="button"
                className="mbf-reset-trace-btn"
                onClick={clearSelection}
                aria-label="Reset highlighted path"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>
            </div>
            <div className="mbf-inspector-sub font-mono">
              Path share: {activeLink.link.value}%
              {activeLink.link.label ? ` · ${activeLink.link.label}` : ''}
            </div>
            {activeLink.src.manuscriptId && manuscriptsById.has(activeLink.src.manuscriptId) && (
              <div className="mbf-inspector-actions">
                <button
                  type="button"
                  className="archival-btn"
                  onClick={() => onSelectManuscript(activeLink.src.manuscriptId!)}
                >
                  <ExternalLink size={13} />
                  <span>Inspect {activeLink.src.label}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="mbf-inspector-empty">
            <span>
              Tap any source or stage above to trace its connected transmission lineage into{' '}
              <strong>{book.name}</strong>.
            </span>
            <span className="font-mono mbf-inspector-counts">
              {book.flowDiagram.nodes.length} nodes · {book.flowDiagram.links.length} pathways
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
