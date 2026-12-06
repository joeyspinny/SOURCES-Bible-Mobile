import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  Box,
  Check,
  Copy,
  Maximize2,
  ScrollText,
  Shield,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  INTRO_JOURNEY_STEPS,
  JOURNEY_ARCS,
  JOURNEY_GLOSSARY,
  JOURNEY_SURVIVAL_FACTORS,
  type JourneyGlossaryKey,
  type JourneyManuscriptCard,
} from '../data/introJourney';
import { assetUrl } from '../utils/assetUrl';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { getActiveScreenRotation, toRotatedDelta } from '../utils/screenRotation';
import '../styles/introJourney.css';

export interface IntroJourneyOverlayProps {
  isOpen: boolean;
  activeStepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onClose: () => void;
  onInspectCodexFromJourney: (sourceId: string, stepIndex: number) => void;
  onJumpToVerseFromJourney: (bookId: string, chapter: number, verse: number) => void;
  onExploreAllBooks: () => void;
}

function getSurvivalIcon(factorId: string) {
  switch (factorId) {
    case 'desert-dryness':
      return <Sun size={15} />;
    case 'monastery-vaults':
      return <Shield size={15} />;
    case 'synagogue-genizot':
      return <Archive size={15} />;
    default:
      return <Copy size={15} />;
  }
}

export function IntroJourneyOverlay({
  isOpen,
  activeStepIndex,
  onStepChange,
  onClose,
  onInspectCodexFromJourney,
  onJumpToVerseFromJourney,
  onExploreAllBooks,
}: IntroJourneyOverlayProps) {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const swipeRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    handled: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    handled: false,
  });

  const [selectedGlossaryKey, setSelectedGlossaryKey] = useState<JourneyGlossaryKey | null>(null);
  const [selectedSurvivalId, setSelectedSurvivalId] = useState<string | null>(null);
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
      onClose();
      return;
    }
    goToStep(clampedIndex + 1);
  }, [clampedIndex, goToStep, isLastStep, onClose]);

  // Reset inline drawers & scroll position whenever changing stops or reopening
  useEffect(() => {
    if (!isOpen) {
      setEnlargedCard(null);
      return;
    }
    setSelectedGlossaryKey(null);
    setSelectedSurvivalId(null);
    setEnlargedCard(null);
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [clampedIndex, isOpen]);

  // Keyboard shortcuts (Escape / ArrowLeft / ArrowRight)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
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
        if (!isLastStep) goToStep(clampedIndex + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (!isFirstStep) goToStep(clampedIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [clampedIndex, enlargedCard, goToStep, isFirstStep, isLastStep, isOpen, onClose]);

  // Horizontal touch / pointer swipe on card body (respects 0°/90°/180°/270° rotation)
  const handleBodyPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (enlargedCard) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, textarea, select')) return;
      swipeRef.current = {
        active: true,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        handled: false,
      };
    },
    [enlargedCard],
  );

  const handleBodyPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const s = swipeRef.current;
      if (!s.active || s.handled) return;
      if (s.pointerId !== null && event.pointerId !== s.pointerId) return;

      const rawDx = event.clientX - s.startX;
      const rawDy = event.clientY - s.startY;
      const { dx, dy } = toRotatedDelta(rawDx, rawDy, getActiveScreenRotation());

      // Ignore vertical scrolls
      if (Math.abs(dy) > Math.abs(dx) * 0.85 && Math.abs(dy) > 12) {
        s.active = false;
        return;
      }

      if (dx < -48 && !isLastStep) {
        s.handled = true;
        s.active = false;
        goToStep(clampedIndex + 1);
      } else if (dx > 48 && !isFirstStep) {
        s.handled = true;
        s.active = false;
        goToStep(clampedIndex - 1);
      }
    },
    [clampedIndex, goToStep, isFirstStep, isLastStep],
  );

  const handleBodyPointerEnd = useCallback(() => {
    swipeRef.current.active = false;
    swipeRef.current.pointerId = null;
  }, []);

  const activeGlossaryEntry = useMemo(
    () => (selectedGlossaryKey ? JOURNEY_GLOSSARY[selectedGlossaryKey] : null),
    [selectedGlossaryKey],
  );

  const activeSurvivalFactor = useMemo(
    () =>
      selectedSurvivalId
        ? JOURNEY_SURVIVAL_FACTORS.find((f) => f.id === selectedSurvivalId) ?? null
        : null,
    [selectedSurvivalId],
  );

  if (!isOpen || !step) return null;

  const canon = step.canonSnapshot;
  const canonTotal = canon
    ? Math.max(1, canon.boundCount + canon.separateCount + canon.unwrittenCount)
    : 66;

  return (
    <section
      className="ij-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Guided Journey: How We Got the Bible"
      data-testid="intro-journey-overlay"
      data-step-number={step.stepNumber}
      data-step-id={step.id}
    >
      {/* Top Story Header */}
      <header className="ij-header">
        <div
          className="ij-progress-bar"
          role="tablist"
          aria-label="Guided Journey steps"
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
                aria-label={`Step ${item.stepNumber}: ${item.title}`}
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
              Step {step.stepNumber} of {totalSteps}
            </span>
            <span className="ij-meta-sep" aria-hidden="true">
              ·
            </span>
            <span className="ij-journey-brand">How We Got the Bible</span>
          </div>

          <button
            type="button"
            className="ij-close-btn"
            data-testid="journey-close-btn"
            onClick={() => {
              void hapticLight();
              onClose();
            }}
            aria-label="Close Guided Journey"
          >
            <X size={14} />
            <span>Close</span>
          </button>
        </div>

        <div className="ij-arc-ribbon no-scrollbar" aria-label="Journey chapters">
          {JOURNEY_ARCS.map((arc) => {
            const isActiveArc = arc.id === step.arc;
            return (
              <button
                key={arc.id}
                type="button"
                className={`ij-arc-pill${isActiveArc ? ' ij-arc-pill--active' : ''}`}
                aria-current={isActiveArc ? 'step' : undefined}
                onClick={() => goToStep(arc.stepRange[0] - 1)}
              >
                {arc.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Swipeable Card Body */}
      <div
        ref={bodyRef}
        className="ij-body no-scrollbar"
        data-testid="journey-card-body"
        onPointerDown={handleBodyPointerDown}
        onPointerMove={handleBodyPointerMove}
        onPointerUp={handleBodyPointerEnd}
        onPointerCancel={handleBodyPointerEnd}
      >
        <article key={step.id} className="ij-step-content">
          {/* Era Badge + Arc Kicker + Serif Title */}
          <div className="ij-hero-block">
            <div className="ij-badge-row">
              <span className="ij-era-badge">{step.eraBadge}</span>
              <span className="ij-arc-kicker">{step.arcLabel}</span>
            </div>
            <h2 className="ij-title">{step.title}</h2>
            <p className="ij-subtitle">{step.subtitle}</p>
          </div>

          {/* Manuscript Photo Cards */}
          {step.manuscriptCards && step.manuscriptCards.length > 0 && (
            <div
              className={`ij-manuscript-grid${
                step.manuscriptCards.length >= 2 ? ' ij-manuscript-grid--pair' : ''
              }`}
              data-testid="journey-manuscript-cards"
            >
              {step.manuscriptCards.map((card) => (
                <button
                  key={card.manuscriptId}
                  type="button"
                  className="ij-ms-card"
                  data-testid={`journey-ms-card-${card.manuscriptId}`}
                  onClick={() => {
                    void hapticSelection();
                    setEnlargedCard(card);
                  }}
                  aria-label={`Inspect ${card.title} photo`}
                >
                  <div className="ij-ms-img-wrap">
                    <img
                      className="ij-ms-img"
                      src={assetUrl(card.imagePath)}
                      alt={card.title}
                      loading="eager"
                    />
                    <span className="ij-ms-date-badge">{card.dateDisplay}</span>
                    <span className="ij-ms-zoom-chip" aria-hidden="true">
                      <Maximize2 size={11} />
                    </span>
                  </div>
                  <div className="ij-ms-info">
                    <span className="ij-ms-title">{card.title}</span>
                    <span className="ij-ms-caption">{card.caption}</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Bite-Sized Points */}
          <ul className="ij-points-list">
            {step.biteSizedPoints.map((point, idx) => (
              <li key={idx} className="ij-point-item">
                {point}
              </li>
            ))}
          </ul>

          {/* Key Takeaway Callout */}
          <div className="ij-takeaway-box" data-testid="journey-takeaway">
            <span className="ij-takeaway-kicker">
              <Sparkles size={11} />
              <span>Key Takeaway</span>
            </span>
            <p className="ij-takeaway-text">{step.takeaway}</p>
          </div>

          {/* 66-Book Canon Snapshot Bar */}
          {canon && (
            <div className="ij-canon-card" data-testid="journey-canon-snapshot">
              <div className="ij-canon-head">
                <span className="ij-canon-kicker">66-Book Canon Snapshot</span>
                <span className="ij-canon-label">{canon.label}</span>
              </div>

              <div
                className="ij-canon-bar"
                role="img"
                aria-label={`${canon.boundCount} books bound, ${canon.separateCount} on separate scrolls, ${canon.unwrittenCount} not yet written out of 66`}
              >
                {canon.boundCount > 0 && (
                  <div
                    className="ij-canon-seg ij-canon-seg--bound"
                    style={{ width: `${(canon.boundCount / canonTotal) * 100}%` }}
                  />
                )}
                {canon.separateCount > 0 && (
                  <div
                    className="ij-canon-seg ij-canon-seg--separate"
                    style={{ width: `${(canon.separateCount / canonTotal) * 100}%` }}
                  />
                )}
                {canon.unwrittenCount > 0 && (
                  <div
                    className="ij-canon-seg ij-canon-seg--unwritten"
                    style={{ width: `${(canon.unwrittenCount / canonTotal) * 100}%` }}
                  />
                )}
              </div>

              <div className="ij-canon-legend">
                <span className="ij-canon-legend-item">
                  <span className="ij-canon-dot ij-canon-dot--bound" />
                  <span>Bound: {canon.boundCount}</span>
                </span>
                <span className="ij-canon-legend-item">
                  <span className="ij-canon-dot ij-canon-dot--separate" />
                  <span>Separate: {canon.separateCount}</span>
                </span>
                <span className="ij-canon-legend-item">
                  <span className="ij-canon-dot ij-canon-dot--unwritten" />
                  <span>Not Yet Written: {canon.unwrittenCount}</span>
                </span>
              </div>

              <p className="ij-canon-note">{canon.note}</p>
            </div>
          )}

          {/* Interactive 4-Factor Survival Grid (Stop 7) */}
          {step.survivalFactors && (
            <div className="ij-section-block" data-testid="journey-survival-section">
              <div className="ij-section-heading">
                <span className="ij-section-kicker">4 Forces of Survival</span>
                <span className="ij-section-hint">Tap a card to inspect</span>
              </div>

              <div className="ij-survival-grid">
                {JOURNEY_SURVIVAL_FACTORS.map((factor) => {
                  const isSelected = selectedSurvivalId === factor.id;
                  return (
                    <button
                      key={factor.id}
                      type="button"
                      className={`ij-survival-card${isSelected ? ' ij-survival-card--active' : ''}`}
                      data-testid={`journey-survival-factor-${factor.id}`}
                      aria-expanded={isSelected}
                      onClick={() => {
                        void hapticSelection();
                        setSelectedSurvivalId((prev) => (prev === factor.id ? null : factor.id));
                      }}
                    >
                      <div className="ij-survival-icon-row">
                        {getSurvivalIcon(factor.id)}
                      </div>
                      <span className="ij-survival-title">{factor.title}</span>
                      <span className="ij-survival-region">{factor.regionExample}</span>
                    </button>
                  );
                })}
              </div>

              {activeSurvivalFactor && (
                <div className="ij-survival-detail" data-testid="journey-survival-detail">
                  <div className="ij-survival-detail-head">
                    <span className="ij-survival-detail-title">{activeSurvivalFactor.title}</span>
                    <span className="ij-survival-detail-region">
                      {activeSurvivalFactor.regionExample}
                    </span>
                  </div>
                  <p className="ij-survival-detail-text">{activeSurvivalFactor.explanation}</p>
                </div>
              )}
            </div>
          )}

          {/* English Translation Timeline (Stop 9) */}
          {step.translationChain && step.translationChain.length > 0 && (
            <div className="ij-section-block" data-testid="journey-translation-timeline">
              <div className="ij-section-heading">
                <span className="ij-section-kicker">English Translation Lineage</span>
                <span className="ij-section-hint">1526 → Today</span>
              </div>

              <div className="ij-timeline">
                {step.translationChain.map((item) => (
                  <div key={`${item.year}-${item.name}`} className="ij-timeline-stop">
                    <div className="ij-timeline-head">
                      <span className="ij-timeline-year">{item.year}</span>
                      <span className="ij-timeline-name">{item.name}</span>
                    </div>
                    <p className="ij-timeline-note">{item.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Inline Tap-to-Peek Glossary Chips */}
          {step.glossaryTerms && step.glossaryTerms.length > 0 && (
            <div className="ij-section-block" data-testid="journey-glossary-section">
              <div className="ij-section-heading">
                <span className="ij-section-kicker">Quick Glossary</span>
                <span className="ij-section-hint">Tap a term to peek</span>
              </div>

              <div className="ij-glossary-chips">
                {step.glossaryTerms.map((termKey) => {
                  const entry = JOURNEY_GLOSSARY[termKey];
                  if (!entry) return null;
                  const isActive = selectedGlossaryKey === termKey;
                  return (
                    <button
                      key={termKey}
                      type="button"
                      className={`ij-glossary-chip${isActive ? ' ij-glossary-chip--active' : ''}`}
                      data-testid={`journey-glossary-chip-${termKey}`}
                      aria-expanded={isActive}
                      onClick={() => {
                        void hapticSelection();
                        setSelectedGlossaryKey((prev) => (prev === termKey ? null : termKey));
                      }}
                    >
                      <BookMarked size={12} />
                      <span>{entry.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {activeGlossaryEntry && (
                <div className="ij-glossary-detail" data-testid="journey-glossary-detail">
                  <div className="ij-glossary-detail-head">
                    <span className="ij-glossary-term">{activeGlossaryEntry.term}</span>
                    <button
                      type="button"
                      className="ij-glossary-dismiss"
                      aria-label="Close definition"
                      onClick={() => setSelectedGlossaryKey(null)}
                    >
                      <X size={12} />
                    </button>
                  </div>
                  <p className="ij-glossary-def">{activeGlossaryEntry.plainDefinition}</p>
                  <p className="ij-glossary-why">Why it matters: {activeGlossaryEntry.whyItMatters}</p>
                </div>
              )}
            </div>
          )}

          {/* Live 3D Codex & Verse Deep-Link Actions */}
          {(step.codexJumps?.length || step.verseJumps?.length || step.showExploreAllCta) && (
            <div className="ij-actions-stack">
              {step.codexJumps && step.codexJumps.length > 0 && (
                <div
                  className={`ij-codex-grid${
                    step.codexJumps.length >= 4 ? ' ij-codex-grid--two' : ''
                  }`}
                >
                  {step.codexJumps.map((jump) => (
                    <button
                      key={jump.sourceId}
                      type="button"
                      className="ij-codex-btn"
                      data-testid={`journey-codex-jump-${jump.sourceId}`}
                      onClick={() => {
                        void hapticLight();
                        onInspectCodexFromJourney(jump.sourceId, clampedIndex);
                      }}
                    >
                      <span className="ij-codex-btn-main">
                        <span className="ij-codex-btn-icon" aria-hidden="true">
                          <Box size={14} />
                        </span>
                        <span className="ij-codex-btn-text">
                          <span className="ij-codex-btn-label">{jump.label}</span>
                          <span className="ij-codex-btn-date">{jump.dateDisplay}</span>
                        </span>
                      </span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}

              {step.verseJumps && step.verseJumps.length > 0 && (
                <>
                  {step.verseJumps.map((jump) => (
                    <button
                      key={`${jump.bookId}-${jump.chapter}-${jump.verse}`}
                      type="button"
                      className="ij-verse-btn"
                      data-testid={`journey-verse-jump-${jump.bookId}-${jump.chapter}-${jump.verse}`}
                      onClick={() => {
                        void hapticLight();
                        onJumpToVerseFromJourney(jump.bookId, jump.chapter, jump.verse);
                      }}
                    >
                      <span className="ij-codex-btn-main">
                        <span className="ij-verse-btn-icon" aria-hidden="true">
                          <ScrollText size={15} />
                        </span>
                        <span className="ij-codex-btn-text">
                          <span className="ij-verse-btn-label">{jump.label}</span>
                          <span className="ij-verse-btn-sub">{jump.sublabel}</span>
                        </span>
                      </span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  ))}
                </>
              )}

              {step.showExploreAllCta && (
                <button
                  type="button"
                  className="ij-explore-all-btn"
                  data-testid="journey-explore-all-btn"
                  onClick={() => {
                    void hapticLight();
                    onExploreAllBooks();
                  }}
                >
                  <BookOpen size={16} />
                  <span>Explore All 66 Sculpted Scrolls in 3D</span>
                </button>
              )}
            </div>
          )}
        </article>
      </div>

      {/* Bottom Navigation Bar */}
      <footer className="ij-footer">
        <button
          type="button"
          className="ij-nav-btn"
          data-testid="journey-prev-btn"
          disabled={isFirstStep}
          onClick={handlePrev}
        >
          <ArrowLeft size={14} />
          <span>Back</span>
        </button>

        <span className="ij-footer-hint" aria-hidden="true">
          Swipe · {step.stepNumber}/{totalSteps}
        </span>

        <button
          type="button"
          className="ij-nav-btn ij-nav-btn--primary"
          data-testid="journey-next-btn"
          onClick={handleNext}
        >
          {isLastStep ? (
            <>
              <span>Done</span>
              <Check size={14} />
            </>
          ) : (
            <>
              <span>Next</span>
              <ArrowRight size={14} />
            </>
          )}
        </button>
      </footer>

      {/* Tap-to-Enlarge Manuscript Photo Lightbox */}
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
                aria-label="Close enlarged photo"
                onClick={() => setEnlargedCard(null)}
              >
                <X size={14} />
                <span>Close</span>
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
    </section>
  );
}

export default IntroJourneyOverlay;
