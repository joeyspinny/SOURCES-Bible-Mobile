import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';
import {
  INTRO_JOURNEY_STEPS,
  type JourneyManuscriptCard,
} from '../data/introJourney';
import { assetUrl } from '../utils/assetUrl';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { getModalPortalRoot } from '../utils/portalRoot';
import {
  clientPointToNormalizedLocal,
  getActiveScreenRotation,
  toRotatedDelta,
} from '../utils/screenRotation';
import '../styles/introJourney.css';

export interface IntroJourneyOverlayProps {
  isOpen: boolean;
  activeStepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onClose: () => void;
  onContinueToHowToUse?: () => void;
  onStartGuidedTour?: () => void;
  onSkip?: () => void;
  onInspectCodexFromJourney: (sourceId: string, stepIndex: number) => void;
  onJumpToVerseFromJourney: (bookId: string, chapter: number, verse: number) => void;
  onExploreAllBooks?: () => void;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, [role="button"], [role="tab"], [data-journey-interactive="true"]';

export function IntroJourneyOverlay({
  isOpen,
  activeStepIndex,
  onStepChange,
  onClose,
  onContinueToHowToUse,
  onStartGuidedTour,
  onSkip,
  onInspectCodexFromJourney: _onInspectCodexFromJourney,
  onJumpToVerseFromJourney: _onJumpToVerseFromJourney,
  onExploreAllBooks: _onExploreAllBooks,
}: IntroJourneyOverlayProps) {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    movedPastTap: boolean;
    swiped: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    movedPastTap: false,
    swiped: false,
  });

  const [enlargedCard, setEnlargedCard] = useState<JourneyManuscriptCard | null>(null);

  const totalSteps = INTRO_JOURNEY_STEPS.length;
  const clampedIndex = Math.max(0, Math.min(totalSteps - 1, activeStepIndex));
  const step = INTRO_JOURNEY_STEPS[clampedIndex];

  const isFirstStep = clampedIndex === 0;
  const isLastStep = clampedIndex === totalSteps - 1;

  const goToStep = useCallback(
    (nextIndex: number) => {
      const target = Math.max(0, Math.min(totalSteps - 1, nextIndex));
      if (target === clampedIndex) return;
      void hapticSelection();
      onStepChange(target);
    },
    [clampedIndex, onStepChange, totalSteps],
  );

  const handlePrev = useCallback(() => {
    if (isFirstStep) return;
    goToStep(clampedIndex - 1);
  }, [clampedIndex, goToStep, isFirstStep]);

  const handleNext = useCallback(() => {
    if (isLastStep) {
      void hapticLight();
      if (onContinueToHowToUse) {
        onContinueToHowToUse();
      } else {
        onClose();
      }
      return;
    }
    goToStep(clampedIndex + 1);
  }, [clampedIndex, goToStep, isLastStep, onClose, onContinueToHowToUse]);

  const handleSkip = useCallback(() => {
    void hapticLight();
    if (onSkip) {
      onSkip();
    } else {
      onClose();
    }
  }, [onClose, onSkip]);

  // Reset enlarged plate & scroll position whenever changing chapters or reopening
  useEffect(() => {
    if (!isOpen) {
      setEnlargedCard(null);
      return;
    }
    setEnlargedCard(null);
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [clampedIndex, isOpen]);

  // Keyboard shortcuts (Escape / ArrowLeft / ArrowRight)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        document.querySelector('.fb-backdrop, .gt-layer, .ws-backdrop, .isv-overlay')
      ) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (enlargedCard) {
          setEnlargedCard(null);
        } else {
          void hapticLight();
          onClose();
        }
        return;
      }
      if (enlargedCard) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (!isFirstStep) goToStep(clampedIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [clampedIndex, enlargedCard, goToStep, handleNext, isFirstStep, isOpen, onClose]);

  // Instagram-Stories left/right tap navigation + horizontal swipe (rotation-aware)
  const handleBodyPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (enlargedCard) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) {
        gestureRef.current.active = false;
        gestureRef.current.pointerId = null;
        return;
      }
      gestureRef.current = {
        active: true,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        movedPastTap: false,
        swiped: false,
      };
    },
    [enlargedCard],
  );

  const handleBodyPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const g = gestureRef.current;
      if (!g.active || g.swiped) return;
      if (g.pointerId !== null && event.pointerId !== g.pointerId) return;

      const rawDx = event.clientX - g.startX;
      const rawDy = event.clientY - g.startY;
      const { dx, dy } = toRotatedDelta(rawDx, rawDy, getActiveScreenRotation());

      if (Math.hypot(dx, dy) > 8) {
        g.movedPastTap = true;
      }

      // Let vertical scroll drags pass cleanly without turning pages
      if (Math.abs(dy) > Math.abs(dx) * 0.85 && Math.abs(dy) > 12) {
        g.active = false;
        return;
      }

      if (dx < -48) {
        g.swiped = true;
        g.active = false;
        handleNext();
      } else if (dx > 48 && !isFirstStep) {
        g.swiped = true;
        g.active = false;
        goToStep(clampedIndex - 1);
      }
    },
    [clampedIndex, goToStep, handleNext, isFirstStep],
  );

  const handleBodyPointerUp = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const g = gestureRef.current;
      const wasActive = g.active;
      const pointerId = g.pointerId;
      const startX = g.startX;
      const startY = g.startY;
      const movedPastTap = g.movedPastTap;
      const swiped = g.swiped;

      g.active = false;
      g.pointerId = null;

      if (!wasActive || swiped || movedPastTap || enlargedCard) return;
      if (pointerId !== null && event.pointerId !== pointerId) return;

      const { dx, dy } = toRotatedDelta(
        event.clientX - startX,
        event.clientY - startY,
        getActiveScreenRotation(),
      );
      if (Math.hypot(dx, dy) > 8) return;

      const target = event.target as HTMLElement | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) return;

      const selection = typeof window !== 'undefined' ? window.getSelection() : null;
      if (selection && selection.toString().trim().length > 0) return;

      const rect = bodyRef.current?.getBoundingClientRect();
      if (!rect) return;

      const { x } = clientPointToNormalizedLocal(
        event.clientX,
        event.clientY,
        rect,
        getActiveScreenRotation(),
      );
      const relX = (x + 1) * 0.5;

      if (relX < 0.3) {
        if (!isFirstStep) goToStep(clampedIndex - 1);
      } else {
        handleNext();
      }
    },
    [clampedIndex, enlargedCard, goToStep, handleNext, isFirstStep],
  );

  const handleBodyPointerCancel = useCallback(() => {
    gestureRef.current.active = false;
    gestureRef.current.pointerId = null;
  }, []);

  if (!isOpen || !step) return null;

  return createPortal(
    <section
      className="ij-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Guided Journey: How We Got the Bible"
      data-testid="intro-journey-overlay"
      data-step-number={step.stepNumber}
      data-step-id={step.id}
    >
      {/* Minimal Story Header: Segmented Bar + Quiet Counter & Skip */}
      <header className="ij-header">
        <div
          className="ij-progress-bar"
          role="tablist"
          aria-label="Guided Journey pages"
          data-testid="journey-progress-bar"
        >
          {INTRO_JOURNEY_STEPS.map((item, idx) => {
            const isActive = idx === clampedIndex;
            const isVisited = idx < clampedIndex;
            const isArcEnd = item.stepNumber === 4 || item.stepNumber === 7;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Page ${item.stepNumber}: ${item.title}`}
                data-testid={`journey-step-dot-${item.stepNumber}`}
                className={`ij-step-segment${isActive ? ' ij-step-segment--active' : ''}${
                  isVisited ? ' ij-step-segment--visited' : ''
                }${isArcEnd ? ' ij-step-segment--arc-end' : ''}`}
                onClick={() => goToStep(idx)}
              >
                <span className="ij-step-segment-fill" />
              </button>
            );
          })}
        </div>

        <div className="ij-header-row">
          <div className="ij-header-meta">
            <span className="ij-step-counter" data-testid="journey-step-counter">
              {step.stepNumber} / {totalSteps}
            </span>
            <span className="ij-meta-sep" aria-hidden="true">
              ·
            </span>
            <span className="ij-journey-brand">How We Got the Bible</span>
          </div>

          <button
            type="button"
            className="ij-skip-btn"
            data-testid="intro-skip-btn"
            onClick={handleSkip}
            aria-label="Skip Guided Journey"
          >
            Skip
          </button>
        </div>
      </header>

      {/* Scrollable Book Essay Page with Left/Right Tap & Swipe */}
      <div
        ref={bodyRef}
        className="ij-body no-scrollbar"
        data-testid="journey-card-body"
        onPointerDown={handleBodyPointerDown}
        onPointerMove={handleBodyPointerMove}
        onPointerUp={handleBodyPointerUp}
        onPointerCancel={handleBodyPointerCancel}
      >
        <article key={step.id} className="ij-step-content">
          {/* Quiet Literary Chapter Header */}
          <header className="ij-hero-block">
            <p className="ij-chapter-numeral">
              <span>Chapter {step.romanNumeral}</span>
              <span className="ij-chapter-sep" aria-hidden="true">
                ·
              </span>
              <span className="ij-chapter-era">{step.eraBadge}</span>
            </p>
            <h2 className="ij-title">{step.title}</h2>
            <p className="ij-subtitle">{step.subtitle}</p>
            <span className="ij-chapter-rule" aria-hidden="true" />
          </header>

          {/* Uninterrupted Essay Prose */}
          <div className="ij-essay">
            {step.essayParagraphs.map((paragraph, idx) => (
              <p key={idx} className="ij-essay-para">
                {paragraph}
              </p>
            ))}
          </div>

          {/* Unboxed Edge-to-Edge Archival Manuscript Plates */}
          {step.manuscriptCards && step.manuscriptCards.length > 0 && (
            <div
              className={`ij-plates${
                step.manuscriptCards.length >= 2 ? ' ij-plates--pair' : ''
              }`}
              data-testid="journey-manuscript-cards"
            >
              {step.manuscriptCards.map((card) => (
                <figure key={card.manuscriptId} className="ij-plate">
                  <button
                    type="button"
                    className="ij-plate-trigger"
                    data-testid={`journey-ms-card-${card.manuscriptId}`}
                    onClick={() => {
                      void hapticSelection();
                      setEnlargedCard(card);
                    }}
                    aria-label={`Inspect ${card.title} plate`}
                  >
                    <img
                      className="ij-plate-img"
                      src={assetUrl(card.imagePath)}
                      alt={card.title}
                      loading="eager"
                    />
                  </button>
                  <figcaption className="ij-plate-caption">
                    <span className="ij-plate-title">{card.title}</span>
                    <span className="ij-plate-date"> ({card.dateDisplay})</span>
                    <span className="ij-plate-desc"> — {card.caption}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}

          {/* Quiet Editorial Pull-Quote */}
          <blockquote className="ij-pull-quote" data-testid="journey-takeaway">
            {step.takeaway}
          </blockquote>

          {/* Closing Warm Feedback Note (Final Chapter Only, Woven Prose) */}
          {step.feedbackNote && (
            <p className="ij-essay-para ij-feedback-line" data-testid="journey-feedback-note">
              As you explore, tap the <strong>Feedback</strong> button in the corner on any screen
              to circle anything on the page and send a voice or text note straight to the maker.
            </p>
          )}

          {/* Quiet Live Guided Tour Entry at End of Story */}
          {isLastStep && onStartGuidedTour && (
            <div className="ij-tour-cta-wrap">
              <button
                type="button"
                className="ij-tour-btn"
                data-testid="intro-guided-tour-btn"
                onClick={() => {
                  void hapticLight();
                  onStartGuidedTour();
                }}
              >
                <Compass size={14} aria-hidden="true" />
                <span>Take a 30-second Guided Tour</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Subtle First-Page Tap Micro-Cue */}
          {isFirstStep && (
            <p className="ij-tap-micro-cue" aria-hidden="true">
              Tap right to turn the page · Tap left to go back
            </p>
          )}
        </article>
      </div>

      {/* Minimal Editorial Footer */}
      <footer className="ij-footer">
        <button
          type="button"
          className="ij-nav-link"
          data-testid="journey-prev-btn"
          disabled={isFirstStep}
          onClick={handlePrev}
        >
          <ArrowLeft size={13} aria-hidden="true" />
          <span>Previous</span>
        </button>

        <span className="ij-footer-folio" aria-hidden="true">
          {step.stepNumber} of {totalSteps}
        </span>

        <button
          type="button"
          className="ij-nav-link ij-nav-link--next"
          data-testid="journey-next-btn"
          onClick={handleNext}
        >
          <span>
            {isLastStep ? (onContinueToHowToUse ? 'Next: How to Use' : 'Done') : 'Next'}
          </span>
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      </footer>

      {/* Tap-to-Enlarge Manuscript Plate Lightbox */}
      {enlargedCard && (
        <div
          className="ij-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={enlargedCard.title}
          data-testid="journey-photo-lightbox"
          onClick={() => setEnlargedCard(null)}
        >
          <div className="ij-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <div className="ij-lightbox-head">
              <div className="ij-lightbox-title-wrap">
                <span className="ij-lightbox-title">{enlargedCard.title}</span>
                <span className="ij-lightbox-date">{enlargedCard.dateDisplay}</span>
              </div>
              <button
                type="button"
                className="ij-close-btn"
                aria-label="Close enlarged plate"
                onClick={() => setEnlargedCard(null)}
              >
                <X size={18} strokeWidth={1.6} />
              </button>
            </div>
            <div className="ij-lightbox-media">
              <img
                className="ij-lightbox-img"
                src={assetUrl(enlargedCard.imagePath)}
                alt={enlargedCard.title}
              />
            </div>
            <p className="ij-lightbox-caption">{enlargedCard.caption}</p>
          </div>
        </div>
      )}
    </section>,
    getModalPortalRoot(),
  );
}

export default IntroJourneyOverlay;
