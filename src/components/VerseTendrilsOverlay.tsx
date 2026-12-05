import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { RefObject } from 'react';
import type { TendrilSpec } from '../types/mobile';

export interface VerseTendrilsOverlayProps {
  tendrils: TendrilSpec[];
  containerRef: RefObject<HTMLElement | null>;
  scrollWindowRef: RefObject<HTMLElement | null>;
  scrollPagerRef: RefObject<HTMLElement | null>;
  dockRef: RefObject<HTMLElement | null>;
  activeVerseEl: HTMLElement | null;
  activeVerseKey: string;
  isUnfurling?: boolean;
}

interface MeasuredPoints {
  width: number;
  height: number;
  originX: number;
  originY: number;
  targetCenterX: number;
  targetY: number;
  dockWidth: number;
}

export function VerseTendrilsOverlay({
  tendrils,
  containerRef,
  scrollWindowRef,
  scrollPagerRef,
  dockRef,
  activeVerseEl,
  activeVerseKey,
  isUnfurling = false,
}: VerseTendrilsOverlayProps) {
  const glowFilterId = useId().replace(/:/g, '');
  const [points, setPoints] = useState<MeasuredPoints | null>(null);

  const measure = useCallback(() => {
    const stageEl = containerRef.current;
    const dockEl = dockRef.current;
    if (!stageEl || !dockEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    if (stageRect.width <= 0 || stageRect.height <= 0) return;

    const dockRect = dockEl.getBoundingClientRect();
    const winRect = scrollWindowRef.current?.getBoundingClientRect() ?? null;

    const targetCenterX = dockRect.left + dockRect.width * 0.5 - stageRect.left;
    const targetY = Math.max(0, dockRect.top - stageRect.top + 12);

    let originX = winRect
      ? winRect.left + winRect.width * 0.5 - stageRect.left
      : stageRect.width * 0.5;
    let originY = winRect
      ? winRect.bottom - stageRect.top - 16
      : stageRect.height * 0.58;

    if (activeVerseEl && activeVerseEl.isConnected) {
      const vRect = activeVerseEl.getBoundingClientRect();
      if (vRect.width > 0 && vRect.height > 0) {
        const rawX = vRect.left + vRect.width * 0.5 - stageRect.left;
        const rawY = vRect.bottom - 2 - stageRect.top;

        if (winRect) {
          const minX = winRect.left - stageRect.left + 26;
          const maxX = winRect.right - stageRect.left - 26;
          const minY = winRect.top - stageRect.top + 34;
          const maxY = winRect.bottom - stageRect.top - 4;
          originX = Math.max(minX, Math.min(maxX, rawX));
          originY = Math.max(minY, Math.min(maxY, rawY));
        } else {
          originX = rawX;
          originY = rawY;
        }
      }
    }

    // Ensure tendrils always flow downward into the bottom dock
    if (originY > targetY - 18) {
      originY = Math.max(40, targetY - 24);
    }

    setPoints((prev) => {
      if (
        prev &&
        Math.abs(prev.width - stageRect.width) < 0.5 &&
        Math.abs(prev.height - stageRect.height) < 0.5 &&
        Math.abs(prev.originX - originX) < 0.5 &&
        Math.abs(prev.originY - originY) < 0.5 &&
        Math.abs(prev.targetCenterX - targetCenterX) < 0.5 &&
        Math.abs(prev.targetY - targetY) < 0.5
      ) {
        return prev;
      }
      return {
        width: stageRect.width,
        height: stageRect.height,
        originX,
        originY,
        targetCenterX,
        targetY,
        dockWidth: dockRect.width,
      };
    });
  }, [activeVerseEl, containerRef, dockRef, scrollWindowRef]);

  useEffect(() => {
    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    scheduleMeasure();

    // Run a short settle window (~700ms) so smooth horizontal paging & unfurling stay locked at 60fps
    const start = performance.now();
    let settleRaf = 0;
    const settleLoop = (now: number) => {
      measure();
      if (now - start < 720) {
        settleRaf = requestAnimationFrame(settleLoop);
      }
    };
    settleRaf = requestAnimationFrame(settleLoop);

    const pagerEl = scrollPagerRef.current;
    const stageEl = containerRef.current;
    const dockEl = dockRef.current;

    if (pagerEl) {
      pagerEl.addEventListener('scroll', scheduleMeasure, { passive: true, capture: true });
    }
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleMeasure);
      if (stageEl) ro.observe(stageEl);
      if (dockEl) ro.observe(dockEl);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (settleRaf) cancelAnimationFrame(settleRaf);
      if (pagerEl) {
        pagerEl.removeEventListener('scroll', scheduleMeasure, { capture: true });
      }
      window.removeEventListener('resize', scheduleMeasure);
      ro?.disconnect();
    };
  }, [activeVerseKey, containerRef, dockRef, measure, scrollPagerRef, tendrils.length]);

  const visibleTendrils = useMemo(() => tendrils.slice(0, 14), [tendrils]);

  const paths = useMemo(() => {
    if (!points || visibleTendrils.length === 0) return [];

    const count = visibleTendrils.length;
    const dy = Math.max(42, points.targetY - points.originY);
    const targetSpread = Math.min(points.dockWidth * 0.34, Math.max(12, count * 6.5));
    const originSpread = Math.min(26, count * 2.4);

    return visibleTendrils.map((tendril, idx) => {
      const norm = count <= 1 ? 0 : (idx / (count - 1)) * 2 - 1;
      const x0 = points.originX + norm * originSpread;
      const y0 = points.originY;
      const x1 = points.targetCenterX + norm * targetSpread;
      const y1 = points.targetY;

      const arcSpread = norm * (34 + Math.min(36, count * 3.2));
      const cx1 = x0 + arcSpread * 0.9;
      const cy1 = y0 + dy * 0.36;
      const cx2 = x1 + arcSpread * 0.45;
      const cy2 = y0 + dy * 0.72;

      const d = `M ${x0.toFixed(1)} ${y0.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
      return {
        tendril,
        d,
        x0,
        y0,
        x1,
        y1,
        idx,
      };
    });
  }, [points, visibleTendrils]);

  if (!points || paths.length === 0) {
    return null;
  }

  const primaryColor = visibleTendrils[0]?.color ?? '#F6C85F';

  return (
    <svg
      className={`verse-tendrils-svg ${isUnfurling ? 'verse-tendrils-svg--unfurling' : ''}`}
      viewBox={`0 0 ${points.width} ${points.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      data-testid="verse-tendrils-overlay"
      data-tendril-count={paths.length}
      data-active-verse-key={activeVerseKey}
    >
      <defs>
        <radialGradient id={`originHalo-${glowFilterId}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF7DE" stopOpacity="0.95" />
          <stop offset="45%" stopColor={primaryColor} stopOpacity="0.55" />
          <stop offset="100%" stopColor={primaryColor} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Active verse light-anchor halo */}
      <circle
        className="tendril-origin-halo"
        cx={points.originX}
        cy={points.originY}
        r={11}
        fill={`url(#originHalo-${glowFilterId})`}
      />

      {paths.map(({ tendril, d, x1, y1, idx }) => {
        const coreWidth = 1.15 + tendril.weight * 1.15;
        const auraWidth = 4.2 + tendril.weight * 3.4;
        const duration = `${(2.3 + (idx % 4) * 0.35).toFixed(2)}s`;
        const delay = `${(idx * 0.24).toFixed(2)}s`;

        return (
          <g key={tendril.id} data-tendril-id={tendril.manuscriptId}>
            {/* Wide soft cosmic aura */}
            <path
              d={d}
              fill="none"
              stroke={tendril.color}
              strokeWidth={auraWidth}
              strokeOpacity={0.17}
              strokeLinecap="round"
            />

            {/* Crisp luminous tendril core */}
            <path
              d={d}
              fill="none"
              stroke={tendril.color}
              strokeWidth={coreWidth}
              strokeOpacity={0.84}
              strokeLinecap="round"
            />

            {/* Animated flowing starlight pulse */}
            <path
              d={d}
              fill="none"
              stroke="#FFF9E8"
              strokeWidth={coreWidth * 0.85}
              strokeOpacity={0.62}
              strokeLinecap="round"
              strokeDasharray="9 55"
              className="tendril-flow-pulse"
              style={{ animationDuration: duration, animationDelay: delay }}
            />

            {/* Traveling light bead for the 5 oldest/primary source witnesses */}
            {idx < 5 && (
              <circle r={2.1} fill="#FFF8E2" opacity={0.92}>
                <animateMotion
                  dur={`${(2.5 + idx * 0.4).toFixed(2)}s`}
                  repeatCount="indefinite"
                  path={d}
                />
              </circle>
            )}

            {/* Convergence node at dock */}
            <circle cx={x1} cy={y1} r={2.4} fill={tendril.color} opacity={0.85} />
          </g>
        );
      })}
    </svg>
  );
}
