import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react';
import type { CosmicStage, ScrollMode } from '../types/mobile';
import { getModalPortalRoot } from '../utils/portalRoot';
import { hapticLight, hapticSelection } from '../utils/haptics';
import '../styles/guidedTour.css';

export const TOUR_SEEN_STORAGE_KEY = 'sb_tour_seen_v2';

export type GuidedTourStepId =
  | 'explore-shelf'
  | 'trace-flow'
  | 'read-scroll'
  | 'feedback-studio';

export interface GuidedTourProps {
  isActive: boolean;
  stepIndex: number;
  stage: CosmicStage;
  scrollMode?: ScrollMode;
  selectedBookId: string | null;
  onStepChange: (nextIndex: number) => void;
  onClose: () => void;
  onNavigateForStep: (stepId: GuidedTourStepId) => void;
}

interface TourStepSpec {
  id: GuidedTourStepId;
  title: string;
  body: string;
  selectors: string[];
  preferTop?: boolean;
}

const TOUR_STEPS: TourStepSpec[] = [
  {
    id: 'explore-shelf',
    title: 'Preview Sources Before Opening',
    body: 'Swipe or scrub any of the 66 scrolls — see its ancient source breakdown right below before you unroll it.',
    selectors: [
      '[data-tour="stage1-dock"]',
      '[data-testid="prebook-source-dock"]',
      '[data-testid="focused-book-nameplate"]',
      '[data-testid="zoom-open-66-books"]',
    ],
    preferTop: true,
  },
  {
    id: 'trace-flow',
    title: 'Trace How Sources Shaped the Book',
    body: 'Inside the unrolled scroll, see how ancient witnesses, critical texts, and English translations shaped this book — then tap Read to open the scripture.',
    selectors: [
      '[data-tour="scroll-provenance-chain"]',
      '[data-testid="scroll-provenance-chain"]',
      '[data-testid="floating-scroll-reader"]',
    ],
    preferTop: false,
  },
  {
    id: 'read-scroll',
    title: 'Read & Uncover Verse Witnesses',
    body: 'Tap Read to open any chapter on the parchment scroll. Tap a verse—or swipe up View Sources—to compare word-for-word photographs of the earliest surviving manuscripts.',
    selectors: [
      '[data-tour="scroll-reader-verse"]',
      '[data-testid="scroll-provenance-dock"]',
      '[data-testid="floating-scroll-reader"]',
    ],
    preferTop: true,
  },
  {
    id: 'feedback-studio',
    title: 'Share Annotated Feedback Anytime',
    body: 'Notice a typo, alignment issue, or idea? Tap Feedback in the corner on any screen to circle the page and send a quick voice or text note.',
    selectors: ['[data-testid="feedback-open-btn"]'],
    preferTop: true,
  },
];

export const GUIDED_TOUR_STEP_COUNT = TOUR_STEPS.length;

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  containerW: number;
  containerH: number;
}

function findFirstVisibleElement(selectors: string[]): HTMLElement | null {
  for (const sel of selectors) {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) continue;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width > 4 && r.height > 4) {
      return el;
    }
  }
  return null;
}

export const GuidedTour: React.FC<GuidedTourProps> = ({
  isActive,
  stepIndex,
  stage,
  scrollMode,
  selectedBookId,
  onStepChange,
  onClose,
  onNavigateForStep,
}) => {
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  const clampedIdx = Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIndex));
  const step = TOUR_STEPS[clampedIdx];
  const isFirst = clampedIdx === 0;
  const isLast = clampedIdx === TOUR_STEPS.length - 1;

  // Ensure app stage matches the active tour step
  useEffect(() => {
    if (!isActive) return;
    onNavigateForStep(step.id);
  }, [isActive, step.id, onNavigateForStep]);

  // Escape key dismissal (highest tour priority when active, yielding only to FeedbackComposer)
  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.defaultPrevented || document.querySelector('.fb-backdrop')) {
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        void hapticLight();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isActive, onClose]);

  // Measure target element relative to portal root
  useLayoutEffect(() => {
    if (!isActive) {
      setRect(null);
      return;
    }

    const measure = () => {
      const portalRoot = getModalPortalRoot();
      const isBody = portalRoot === document.body;
      const rootRect = isBody ? null : portalRoot.getBoundingClientRect();
      const containerW = isBody ? window.innerWidth : portalRoot.clientWidth || 390;
      const containerH = isBody ? window.innerHeight : portalRoot.clientHeight || 844;

      const target = findFirstVisibleElement(step.selectors);
      if (!target) {
        setRect({
          top: -1,
          left: -1,
          width: 0,
          height: 0,
          containerW,
          containerH,
        });
        return;
      }

      let tRect = target.getBoundingClientRect();
      const visibleTop = (rootRect ? rootRect.top : 0) + 52;
      const visibleBottom = (rootRect ? rootRect.bottom : window.innerHeight) - 70;
      if (
        step.id === 'trace-flow' &&
        (tRect.top > visibleBottom - 40 || tRect.bottom < visibleTop + 40)
      ) {
        target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        tRect = target.getBoundingClientRect();
      }

      const pad = 6;
      const relTop = (rootRect ? tRect.top - rootRect.top : tRect.top) - pad;
      const relLeft = (rootRect ? tRect.left - rootRect.left : tRect.left) - pad;
      setRect({
        top: Math.max(4, relTop),
        left: Math.max(4, relLeft),
        width: Math.min(containerW - 8, tRect.width + pad * 2),
        height: Math.min(containerH - 8, Math.min(tRect.height + pad * 2, containerH * 0.56)),
        containerW,
        containerH,
      });
    };

    const raf = window.requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 320);
    const settleTimer = window.setTimeout(measure, 640);
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', measure);
    };
  }, [isActive, step.id, step.selectors, stage, scrollMode, selectedBookId, clampedIdx]);

  if (!isActive) return null;

  const hasSpotlight = Boolean(rect && rect.width > 0 && rect.height > 0);
  const cardPositionStyle: React.CSSProperties = (() => {
    if (!rect || !hasSpotlight) {
      return { bottom: 24 };
    }
    const spaceAbove = rect.top;
    const spaceBelow = rect.containerH - (rect.top + rect.height);
    if (step.preferTop && spaceAbove >= 195) {
      return { bottom: Math.max(16, rect.containerH - rect.top + 14) };
    }
    if (!step.preferTop && spaceBelow >= 195) {
      return { top: Math.min(rect.containerH - 200, rect.top + rect.height + 14) };
    }
    return spaceAbove > spaceBelow
      ? { top: 58 }
      : { bottom: 18 };
  })();

  const content = (
    <div
      className="gt-layer"
      role="dialog"
      aria-modal="false"
      aria-label={`Guided Tour step ${clampedIdx + 1} of ${TOUR_STEPS.length}`}
      data-testid="guided-tour-overlay"
      data-tour-step={step.id}
    >
      {hasSpotlight && rect ? (
        <div
          className="gt-spotlight-ring"
          style={{
            top: `${rect.top}px`,
            left: `${rect.left}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
          }}
          aria-hidden="true"
        />
      ) : (
        <div className="gt-dim-fallback" aria-hidden="true" />
      )}

      <div className="gt-card" style={cardPositionStyle} data-testid="guided-tour-card">
        <div className="gt-card-head">
          <span className="gt-step-pill">
            <Sparkles size={11} aria-hidden="true" />
            <span>
              Guide {clampedIdx + 1} / {TOUR_STEPS.length}
            </span>
          </span>

          <button
            type="button"
            className="gt-close-btn"
            data-testid="guided-tour-skip"
            onClick={() => {
              void hapticLight();
              onClose();
            }}
            aria-label="Skip guided tour"
          >
            <X size={14} />
          </button>
        </div>

        <h3 className="gt-title">{step.title}</h3>
        <p className="gt-body">{step.body}</p>

        <div className="gt-footer">
          <div className="gt-dots" aria-hidden="true">
            {TOUR_STEPS.map((s, idx) => (
              <span key={s.id} className={`gt-dot${idx === clampedIdx ? ' is-active' : ''}`} />
            ))}
          </div>

          <div className="gt-actions">
            {!isFirst && (
              <button
                type="button"
                className="gt-btn"
                data-testid="guided-tour-prev"
                onClick={() => {
                  void hapticSelection();
                  onStepChange(clampedIdx - 1);
                }}
              >
                <ArrowLeft size={12} aria-hidden="true" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              className="gt-btn gt-btn--primary"
              data-testid="guided-tour-next"
              onClick={() => {
                if (isLast) {
                  void hapticLight();
                  onClose();
                } else {
                  void hapticSelection();
                  onStepChange(clampedIdx + 1);
                }
              }}
            >
              <span>{isLast ? 'Done' : 'Next'}</span>
              {!isLast && <ArrowRight size={12} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(content, getModalPortalRoot());
};

export default GuidedTour;
