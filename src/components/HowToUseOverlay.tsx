import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, MessageSquarePlus, Mic, RotateCcw } from 'lucide-react';
import { assetUrl } from '../utils/assetUrl';
import { hapticLight, hapticSelection } from '../utils/haptics';
import {
  clientPointToNormalizedLocal,
  getActiveScreenRotation,
  toRotatedDelta,
} from '../utils/screenRotation';
import '../styles/howToUse.css';

export interface HowToUseOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onSkip: () => void;
  onFinish: () => void;
  onJumpToHeroVerse?: (bookId: string, chapter: number, verse: number) => void;
}

interface HowToUseSlideMeta {
  id: string;
  number: number;
  title: string;
  gestureTag: string;
  caption: string;
}

const HOW_TO_USE_SLIDES: HowToUseSlideMeta[] = [
  {
    id: 'zoom-bible',
    number: 1,
    title: 'Zoom into the Bible',
    gestureTag: 'Pinch Out',
    caption: 'Pinch out on the Bible to open all 66 scrolls.',
  },
  {
    id: 'zoom-isaiah',
    number: 2,
    title: 'Zoom into Isaiah',
    gestureTag: 'Swipe & Pinch',
    caption: 'Swipe across the canon, then pinch in or tap a scroll to open it.',
  },
  {
    id: 'open-isaiah-53-11',
    number: 3,
    title: 'Open Isaiah 53:11',
    gestureTag: 'Tap Verse',
    caption: 'Tap a verse—or zoom in deeper—to uncover its ancient sources.',
  },
  {
    id: 'swipe-ancient-sources',
    number: 4,
    title: 'Swipe Ancient Sources',
    gestureTag: 'Swipe Sideways',
    caption: 'Swipe sideways through real ancient manuscripts to compare word by word.',
  },
  {
    id: 'trace-english-lineage',
    number: 5,
    title: 'Trace English Over Time',
    gestureTag: 'Scroll Drawer',
    caption: 'Scroll down to see definitions, textual insights, and 500 years of English translations.',
  },
  {
    id: 'zoom-out-home',
    number: 6,
    title: 'Zoom Out Back Home',
    gestureTag: 'Pinch In ×2',
    caption: 'Pinch out to dive deeper; pinch in to roll up and return home.',
  },
  {
    id: 'share-feedback',
    number: 7,
    title: 'Share Feedback Anytime',
    gestureTag: 'Tap Feedback',
    caption: 'Tap the Feedback icon in the corner on any screen to circle anything and leave a voice or text note.',
  },
];

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, [role="button"], [role="tab"], [data-howto-interactive="true"]';

const CANON_FAN_SCROLLS = [
  { abbr: 'GEN', tone: 'gold', slot: -3 },
  { abbr: 'PSA', tone: 'amber', slot: -2 },
  { abbr: 'ISA', tone: 'gold', slot: -1 },
  { abbr: 'DAN', tone: 'amber', slot: 0 },
  { abbr: 'MAT', tone: 'sapphire', slot: 1 },
  { abbr: 'JHN', tone: 'sapphire', slot: 2 },
  { abbr: 'REV', tone: 'indigo', slot: 3 },
];

const ENGLISH_LINEAGE_STOPS = [
  { year: '1526', name: 'Tyndale 1526', snippet: 'Pioneer English NT from Greek; cadence carried forward' },
  { year: '1599', name: 'Geneva 1599', snippet: '“he shall see of the travell of his soule…”' },
  { year: '1611', name: 'KJV 1611', snippet: '“He shall see of the trauaile of his soule…”' },
  { year: '1901', name: 'ASV 1901', snippet: '“He shall see of the travail of his soul…”' },
  { year: 'Today', name: 'BSB', snippet: '“Out of the anguish of His soul, He will see light…”' },
];

export function HowToUseOverlay({
  isOpen,
  onClose,
  onSkip,
  onFinish,
  onJumpToHeroVerse,
}: HowToUseOverlayProps) {
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [replayKey, setReplayKey] = useState<number>(0);

  const surfaceRef = useRef<HTMLDivElement | null>(null);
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

  const totalSlides = HOW_TO_USE_SLIDES.length;
  const clampedIndex = Math.max(0, Math.min(totalSlides - 1, slideIndex));
  const slide = HOW_TO_USE_SLIDES[clampedIndex];
  const isFirstSlide = clampedIndex === 0;
  const isLastSlide = clampedIndex === totalSlides - 1;

  // Reset to slide 1 with fresh animation whenever overlay opens
  useEffect(() => {
    if (!isOpen) return;
    setSlideIndex(0);
    setReplayKey((k) => k + 1);
  }, [isOpen]);

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const target = Math.max(0, Math.min(totalSlides - 1, nextIndex));
      if (target === clampedIndex) return;
      void hapticSelection();
      setSlideIndex(target);
      setReplayKey((k) => k + 1);
    },
    [clampedIndex, totalSlides],
  );

  const handlePrev = useCallback(() => {
    if (isFirstSlide) return;
    goToSlide(clampedIndex - 1);
  }, [clampedIndex, goToSlide, isFirstSlide]);

  const handleNext = useCallback(() => {
    if (isLastSlide) return;
    goToSlide(clampedIndex + 1);
  }, [clampedIndex, goToSlide, isLastSlide]);

  const handleReplay = useCallback(() => {
    void hapticSelection();
    setReplayKey((k) => k + 1);
  }, []);

  const handleSkipClick = useCallback(() => {
    void hapticLight();
    onSkip();
  }, [onSkip]);

  const handleFinishClick = useCallback(() => {
    void hapticLight();
    onFinish();
  }, [onFinish]);

  const handleHeroJumpClick = useCallback(() => {
    void hapticLight();
    if (onJumpToHeroVerse) {
      onJumpToHeroVerse('isaiah', 53, 11);
    } else {
      onFinish();
    }
  }, [onFinish, onJumpToHeroVerse]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        void hapticLight();
        onClose();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (!isLastSlide) goToSlide(clampedIndex + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (!isFirstSlide) goToSlide(clampedIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [clampedIndex, goToSlide, isFirstSlide, isLastSlide, isOpen, onClose]);

  // Instagram-Stories left-30% / right-70% tap + horizontal swipe (rotation-aware)
  const handlePointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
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
  }, []);

  const handlePointerMove = useCallback(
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

      if (Math.abs(dy) > Math.abs(dx) * 0.85 && Math.abs(dy) > 12) {
        g.active = false;
        return;
      }

      if (dx < -48 && !isLastSlide) {
        g.swiped = true;
        g.active = false;
        goToSlide(clampedIndex + 1);
      } else if (dx > 48 && !isFirstSlide) {
        g.swiped = true;
        g.active = false;
        goToSlide(clampedIndex - 1);
      }
    },
    [clampedIndex, goToSlide, isFirstSlide, isLastSlide],
  );

  const handlePointerUp = useCallback(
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

      if (!wasActive || swiped || movedPastTap) return;
      if (pointerId !== null && event.pointerId !== pointerId) return;

      const { dx, dy } = toRotatedDelta(
        event.clientX - startX,
        event.clientY - startY,
        getActiveScreenRotation(),
      );
      if (Math.hypot(dx, dy) > 8) return;

      const target = event.target as HTMLElement | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) return;

      const rect = surfaceRef.current?.getBoundingClientRect();
      if (!rect) return;

      const { x } = clientPointToNormalizedLocal(
        event.clientX,
        event.clientY,
        rect,
        getActiveScreenRotation(),
      );
      const relX = (x + 1) * 0.5;

      if (relX < 0.3) {
        if (!isFirstSlide) goToSlide(clampedIndex - 1);
      } else if (!isLastSlide) {
        goToSlide(clampedIndex + 1);
      }
    },
    [clampedIndex, goToSlide, isFirstSlide, isLastSlide],
  );

  const handlePointerCancel = useCallback(() => {
    gestureRef.current.active = false;
    gestureRef.current.pointerId = null;
  }, []);

  if (!isOpen || !slide) return null;

  const animKey = `${clampedIndex}-${replayKey}`;

  return (
    <section
      className="htu-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="How to Use: Interactive Gesture Guide"
      data-testid="howto-overlay"
      data-slide-number={slide.number}
      data-slide-id={slide.id}
    >
      {/* Top Bar: 7-Segment Progress Bar + Counter + Skip */}
      <header className="htu-header">
        <div
          className="htu-progress-bar"
          role="tablist"
          aria-label="How to Use slides"
          data-testid="howto-progress-bar"
        >
          {HOW_TO_USE_SLIDES.map((item, idx) => {
            const isActive = idx === clampedIndex;
            const isVisited = idx < clampedIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Slide ${item.number}: ${item.title}`}
                data-testid={`howto-step-dot-${item.number}`}
                className={`htu-step-segment${isActive ? ' htu-step-segment--active' : ''}${
                  isVisited ? ' htu-step-segment--visited' : ''
                }`}
                onClick={() => goToSlide(idx)}
              >
                <span className="htu-step-segment-fill" />
              </button>
            );
          })}
        </div>

        <div className="htu-header-row">
          <div className="htu-header-meta">
            <span className="htu-step-counter" data-testid="howto-step-counter">
              {slide.number} / {totalSlides}
            </span>
            <span className="htu-meta-sep" aria-hidden="true">
              ·
            </span>
            <span className="htu-brand">How to Use</span>
          </div>

          <button
            type="button"
            className="htu-skip-btn"
            data-testid="howto-skip-btn"
            onClick={handleSkipClick}
            aria-label="Skip How to Use"
          >
            Skip
          </button>
        </div>
      </header>

      {/* Main Story Surface (Left 30% / Right 70% Tap + Swipe) */}
      <div
        ref={surfaceRef}
        className="htu-surface"
        data-testid="howto-surface"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        {/* Slide Heading */}
        <div className="htu-slide-head">
          <span className="htu-gesture-pill">{slide.gestureTag}</span>
          <h2 className="htu-slide-title">{slide.title}</h2>
        </div>

        {/* Finite 2.4s Animated Miniature Stage (Remounted per slideIndex + replayKey) */}
        <div className="htu-stage-shell">
          <div key={animKey} className={`htu-stage htu-stage--${slide.id}`}>
            {/* Subtle Cosmic Starfield Layer */}
            <div className="htu-cosmos-stars" aria-hidden="true" />
            <div className="htu-cosmos-aurora" aria-hidden="true" />

            {/* SLIDE 1: Zoom into the Bible */}
            {clampedIndex === 0 && (
              <div className="htu-s1">
                <div className="htu-s1-scroll-fan" aria-hidden="true">
                  {CANON_FAN_SCROLLS.map((sc) => (
                    <div
                      key={sc.abbr}
                      className={`htu-mini-scroll htu-mini-scroll--${sc.tone}`}
                      style={{ '--slot': sc.slot } as CSSProperties}
                    >
                      <span className="htu-mini-scroll-rod htu-mini-scroll-rod--top" />
                      <span className="htu-mini-scroll-body" />
                      <span className="htu-mini-scroll-rod htu-mini-scroll-rod--bottom" />
                      <span className="htu-mini-scroll-pill">{sc.abbr}</span>
                    </div>
                  ))}
                </div>

                <div className="htu-s1-bible" aria-hidden="true">
                  <div className="htu-leather-spine" />
                  <div className="htu-leather-cover">
                    <span className="htu-leather-hebrew">דְּבַר־יְהוָה</span>
                    <span className="htu-leather-title">SOURCES</span>
                    <span className="htu-leather-sub">66 Books</span>
                  </div>
                </div>

                <div className="htu-finger-pair htu-s1-fingers" data-testid="howto-finger-pair" aria-hidden="true">
                  <span className="htu-finger htu-s1-finger-a" />
                  <span className="htu-finger htu-s1-finger-b" />
                </div>
              </div>
            )}

            {/* SLIDE 2: Zoom into Isaiah */}
            {clampedIndex === 1 && (
              <div className="htu-s2">
                <div className="htu-s2-neighbors" aria-hidden="true">
                  <div className="htu-neighbor-scroll htu-neighbor-scroll--left">
                    <span className="htu-neighbor-cap" />
                    <span className="htu-neighbor-cyl" />
                    <span className="htu-neighbor-cap" />
                    <span className="htu-neighbor-tag">SNG</span>
                  </div>
                  <div className="htu-neighbor-scroll htu-neighbor-scroll--right">
                    <span className="htu-neighbor-cap" />
                    <span className="htu-neighbor-cyl" />
                    <span className="htu-neighbor-cap" />
                    <span className="htu-neighbor-tag">JER</span>
                  </div>
                </div>

                <div className="htu-s2-isaiah-wrap" aria-hidden="true">
                  <div className="htu-s2-nameplate">Isaiah · 23 of 66</div>
                  <div className="htu-s2-torah">
                    <div className="htu-torah-roller htu-torah-roller--left">
                      <span className="htu-torah-knob" />
                      <span className="htu-torah-spoke" />
                      <span className="htu-torah-shaft" />
                      <span className="htu-torah-spoke" />
                      <span className="htu-torah-knob" />
                    </div>

                    <div className="htu-s2-parchment">
                      <span className="htu-s2-parch-head">ISAIAH 53</span>
                      <span className="htu-s2-parch-line" />
                      <span className="htu-s2-parch-line htu-s2-parch-line--short" />
                      <span className="htu-s2-parch-line htu-s2-parch-line--gold" />
                      <span className="htu-s2-parch-line" />
                    </div>

                    <div className="htu-torah-roller htu-torah-roller--right">
                      <span className="htu-torah-knob" />
                      <span className="htu-torah-spoke" />
                      <span className="htu-torah-shaft" />
                      <span className="htu-torah-spoke" />
                      <span className="htu-torah-knob" />
                    </div>
                  </div>
                </div>

                <div className="htu-finger-pair htu-s2-fingers" data-testid="howto-finger-pair" aria-hidden="true">
                  <span className="htu-finger htu-s2-finger-a" />
                  <span className="htu-finger htu-s2-finger-b" />
                </div>
              </div>
            )}

            {/* SLIDE 3: Open Isaiah 53:11 */}
            {clampedIndex === 2 && (
              <div className="htu-s3">
                <div className="htu-s3-scroll" aria-hidden="true">
                  <div className="htu-s3-scroll-head">
                    <span>ISAIAH</span>
                    <span>CH. 53</span>
                  </div>
                  <div className="htu-s3-verses">
                    <p className="htu-s3-verse">
                      <span className="htu-s3-vnum">9</span>
                      <span>And they made his grave with the wicked…</span>
                    </p>
                    <p className="htu-s3-verse">
                      <span className="htu-s3-vnum">10</span>
                      <span>Yet it was the will of the LORD to crush him…</span>
                    </p>
                    <div className="htu-s3-verse htu-s3-verse--hero">
                      <span className="htu-s3-vnum">11</span>
                      <span>
                        Out of the anguish of his soul he shall see <em>light</em> and be satisfied…
                      </span>
                      <span className="htu-s3-tap-ripple" />
                    </div>
                    <p className="htu-s3-verse">
                      <span className="htu-s3-vnum">12</span>
                      <span>Therefore I will divide him a portion with the many…</span>
                    </p>
                  </div>
                  <div className="htu-s3-witness-bar">
                    <span className="htu-s3-witness-chip">1QIsaᵃ · c. 125 BCE</span>
                    <span className="htu-s3-witness-chip htu-s3-witness-chip--sapphire">
                      Leningrad · 1008 CE
                    </span>
                  </div>
                </div>

                <div className="htu-finger-single htu-s3-finger" data-testid="howto-finger-single" aria-hidden="true">
                  <span className="htu-finger" />
                </div>
              </div>
            )}

            {/* SLIDE 4: Swipe Ancient Sources */}
            {clampedIndex === 3 && (
              <div className="htu-s4">
                <div className="htu-s4-drawer" aria-hidden="true">
                  <div className="htu-s4-drawer-head">
                    <span className="htu-s4-ref">Isaiah 53:11 · Witnesses</span>
                    <span className="htu-s4-hebrew-badge">
                      <span className="htu-s4-heb">אוֹר</span>
                      <span className="htu-s4-gloss">“light”</span>
                    </span>
                  </div>

                  <div className="htu-s4-carousel-viewport">
                    <div className="htu-s4-carousel-track">
                      <div className="htu-s4-plate-card htu-s4-plate-card--dss">
                        <div className="htu-s4-plate-img-wrap">
                          <img
                            className="htu-s4-plate-img"
                            src={assetUrl('/images/dss/1qisa-a/col_44.jpg')}
                            alt="Great Isaiah Scroll 1QIsaᵃ column 44"
                          />
                          <span className="htu-s4-plate-highlight">אוֹר · light</span>
                        </div>
                        <div className="htu-s4-plate-meta">
                          <span className="htu-s4-plate-title">Great Isaiah Scroll</span>
                          <span className="htu-s4-plate-date">1QIsaᵃ · c. 125 BCE</span>
                        </div>
                      </div>

                      <div className="htu-s4-plate-card htu-s4-plate-card--len">
                        <div className="htu-s4-plate-img-wrap">
                          <img
                            className="htu-s4-plate-img"
                            src={assetUrl('/images/leningrad/folio_241r.jpg')}
                            alt="Leningrad Codex folio 241r"
                          />
                          <span className="htu-s4-plate-highlight htu-s4-plate-highlight--len">
                            Masoretic · 1008 CE
                          </span>
                        </div>
                        <div className="htu-s4-plate-meta">
                          <span className="htu-s4-plate-title">Leningrad Codex</span>
                          <span className="htu-s4-plate-date">1008 CE</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="htu-finger-single htu-s4-finger" data-testid="howto-finger-single" aria-hidden="true">
                  <span className="htu-finger" />
                </div>
              </div>
            )}

            {/* SLIDE 5: Trace English Over Time */}
            {clampedIndex === 4 && (
              <div className="htu-s5">
                <div className="htu-s5-drawer" aria-hidden="true">
                  <div className="htu-s5-drawer-head">
                    <span className="htu-s5-lex-word">אוֹר · ’ôr</span>
                    <span className="htu-s5-lex-def">Lexicon &amp; 500-Year English Lineage</span>
                  </div>

                  <div className="htu-s5-scroll-viewport">
                    <div className="htu-s5-scroll-content">
                      <div className="htu-s5-insight-card">
                        <span className="htu-s5-insight-kicker">Textual Insight · Isa 53:11</span>
                        <span className="htu-s5-insight-body">
                          1QIsaᵃ (c. 125 BCE) &amp; LXX preserve “light” after “he shall see.”
                        </span>
                      </div>

                      <div className="htu-s5-lineage-list">
                        {ENGLISH_LINEAGE_STOPS.map((item, idx) => (
                          <div
                            key={item.name}
                            className={`htu-s5-lineage-row${
                              idx === ENGLISH_LINEAGE_STOPS.length - 1
                                ? ' htu-s5-lineage-row--modern'
                                : ''
                            }`}
                          >
                            <span className="htu-s5-year">{item.year}</span>
                            <div className="htu-s5-lineage-copy">
                              <span className="htu-s5-trans-name">{item.name}</span>
                              <span className="htu-s5-trans-snip">{item.snippet}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="htu-finger-single htu-s5-finger" data-testid="howto-finger-single" aria-hidden="true">
                  <span className="htu-finger" />
                </div>
              </div>
            )}

            {/* SLIDE 6: Zoom Out Back Home */}
            {clampedIndex === 5 && (
              <div className="htu-s6">
                {/* Layer 1: Home Leather Bible (appears at end) */}
                <div className="htu-s6-bible" aria-hidden="true">
                  <div className="htu-leather-spine" />
                  <div className="htu-leather-cover">
                    <span className="htu-leather-hebrew">דְּבַר־יְהוָה</span>
                    <span className="htu-leather-title">SOURCES</span>
                    <span className="htu-leather-sub">66 Books</span>
                  </div>
                </div>

                {/* Layer 2: 66-scroll canon strip (appears mid-way, folds into Bible) */}
                <div className="htu-s6-canon" aria-hidden="true">
                  {CANON_FAN_SCROLLS.map((sc) => (
                    <div
                      key={sc.abbr}
                      className={`htu-mini-scroll htu-mini-scroll--${sc.tone}`}
                      style={{ '--slot': sc.slot } as CSSProperties}
                    >
                      <span className="htu-mini-scroll-rod htu-mini-scroll-rod--top" />
                      <span className="htu-mini-scroll-body" />
                      <span className="htu-mini-scroll-rod htu-mini-scroll-rod--bottom" />
                    </div>
                  ))}
                </div>

                {/* Layer 3: Unrolled Isaiah scroll + source drawer (yields & rolls shut first) */}
                <div className="htu-s6-reader" aria-hidden="true">
                  <div className="htu-s6-scroll-sheet">
                    <span className="htu-s6-sheet-title">ISAIAH 53:11</span>
                    <span className="htu-s6-sheet-line" />
                    <span className="htu-s6-sheet-line htu-s6-sheet-line--gold" />
                  </div>
                  <div className="htu-s6-drawer-peek">
                    <span>1QIsaᵃ · Leningrad · BSB</span>
                  </div>
                </div>

                <div className="htu-finger-pair htu-s6-fingers" data-testid="howto-finger-pair" aria-hidden="true">
                  <span className="htu-finger htu-s6-finger-a" />
                  <span className="htu-finger htu-s6-finger-b" />
                </div>
              </div>
            )}

            {/* SLIDE 7: Share Feedback Anytime */}
            {clampedIndex === 6 && (
              <div className="htu-s7">
                {/* Miniature App Screen with Floating Corner Feedback Button */}
                <div className="htu-s7-screen" aria-hidden="true">
                  <div className="htu-s7-screen-head">
                    <span className="htu-s7-screen-title">SOURCES · ISAIAH 53</span>
                    <div className="htu-s7-fb-btn">
                      <MessageSquarePlus size={14} strokeWidth={1.9} />
                      <span className="htu-s7-fb-ripple" />
                    </div>
                  </div>

                  <div className="htu-s7-screen-scroll">
                    <span className="htu-s7-line htu-s7-line--short" />
                    <span className="htu-s7-line" />
                    <span className="htu-s7-line htu-s7-line--gold" />
                    <span className="htu-s7-line htu-s7-line--mid" />
                  </div>
                </div>

                {/* Mini Annotated Feedback Studio Opening with Golden Circle + Mic/Text Bar */}
                <div className="htu-s7-studio" aria-hidden="true">
                  <div className="htu-s7-studio-head">
                    <span className="htu-s7-studio-title">Send Feedback</span>
                    <span className="htu-s7-ink-dots">
                      <span className="htu-s7-ink-dot htu-s7-ink-dot--red" />
                      <span className="htu-s7-ink-dot htu-s7-ink-dot--gold" />
                      <span className="htu-s7-ink-dot htu-s7-ink-dot--cyan" />
                    </span>
                  </div>

                  <div className="htu-s7-canvas">
                    <div className="htu-s7-shot-card">
                      <span className="htu-s7-shot-kicker">Isaiah 53:11 · 1QIsaᵃ</span>
                      <span className="htu-s7-shot-verse">
                        Out of the anguish of his soul he shall see <em>light</em>…
                      </span>
                    </div>

                    <svg
                      className="htu-s7-circle-svg"
                      viewBox="0 0 200 72"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        className="htu-s7-circle-path"
                        d="M 28 37 C 28 14, 172 13, 173 36 C 174 59, 30 61, 28 37"
                        pathLength={100}
                      />
                    </svg>
                  </div>

                  <div className="htu-s7-compose-row">
                    <span className="htu-s7-voice-pill">
                      <Mic size={10} strokeWidth={2.1} />
                      <span>Voice</span>
                    </span>
                    <span className="htu-s7-note-pill">Add a note…</span>
                  </div>
                </div>

                <div className="htu-finger-single htu-s7-finger" data-testid="howto-finger-single" aria-hidden="true">
                  <span className="htu-finger" />
                </div>
              </div>
            )}

            {/* Replay Pill */}
            <button
              type="button"
              className="htu-replay-btn"
              data-testid="howto-replay-btn"
              onClick={handleReplay}
              aria-label="Replay gesture animation"
            >
              <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
              <span>Replay</span>
            </button>
          </div>
        </div>

        {/* One-Line Gesture Caption + Final Slide Quick Hero Action */}
        <div className="htu-caption-block">
          <p className="htu-caption" data-testid="howto-caption">
            {slide.caption}
          </p>

          {isLastSlide && (
            <button
              type="button"
              className="htu-hero-jump-link"
              data-testid="howto-hero-jump-btn"
              onClick={handleHeroJumpClick}
            >
              <span>Try Isaiah 53:11 now</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Navigation Footer */}
      <footer className="htu-footer">
        <button
          type="button"
          className="htu-nav-link"
          data-testid="howto-prev-btn"
          disabled={isFirstSlide}
          onClick={handlePrev}
        >
          <ArrowLeft size={13} aria-hidden="true" />
          <span>Back</span>
        </button>

        {isLastSlide ? (
          <button
            type="button"
            className="htu-finish-btn"
            data-testid="howto-finish-btn"
            onClick={handleFinishClick}
          >
            <span>Start Exploring</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="htu-nav-link htu-nav-link--next"
            data-testid="howto-next-btn"
            onClick={handleNext}
          >
            <span>Next</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        )}
      </footer>
    </section>
  );
}

export default HowToUseOverlay;
