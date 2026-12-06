import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  Languages,
  Layers,
  MapPin,
  Sparkles,
} from 'lucide-react';
import {
  INTERMEDIARY_SOURCES,
  INTERMEDIARY_SOURCE_CATEGORY_LABELS,
  type IntermediarySourceBook,
} from '../data/intermediarySources';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { getActiveScreenRotation, toRotatedDelta } from '../utils/screenRotation';
import '../styles/intermediarySource.css';

export interface IntermediarySourceViewProps {
  source: IntermediarySourceBook | null;
  returnLabel?: string | null; // e.g. "Provenance", "Codices", "Guided Journey"
  onBack: () => void;
  directReturnLabel?: string;
  onDirectReturn?: () => void;
  onSelectSiblingSource?: (sourceId: string) => void;
}

export function IntermediarySourceView({
  source,
  returnLabel,
  onBack,
  directReturnLabel,
  onDirectReturn,
  onSelectSiblingSource,
}: IntermediarySourceViewProps) {
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const activeChipRef = useRef<HTMLButtonElement | null>(null);
  const suppressAutoExpandUntilRef = useRef<number>(0);
  const headerDragRef = useRef<{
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

  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  const expandSheet = useCallback(() => {
    setIsExpanded((prev) => {
      if (prev) return prev;
      void hapticSelection();
      return true;
    });
  }, []);

  const collapseSheet = useCallback(() => {
    suppressAutoExpandUntilRef.current = performance.now() + 420;
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    setIsExpanded((prev) => {
      if (!prev) return prev;
      void hapticSelection();
      return false;
    });
  }, []);

  const handleToggleExpand = useCallback(() => {
    if (isExpanded) {
      collapseSheet();
    } else {
      expandSheet();
    }
  }, [isExpanded, collapseSheet, expandSheet]);

  useEffect(() => {
    if (!source) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        void hapticLight();
        onBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [source, onBack]);

  // Reset expanded state & scroll position whenever switching sibling books or closing
  useEffect(() => {
    suppressAutoExpandUntilRef.current = performance.now() + 360;
    setIsExpanded(false);
    if (!source) return;
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    if (activeChipRef.current) {
      activeChipRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [source?.id]);

  const handleBodyScroll = useCallback(() => {
    const el = scrollBodyRef.current;
    if (!el) return;
    if (performance.now() < suppressAutoExpandUntilRef.current) return;
    if (!isExpanded && el.scrollTop > 18) {
      expandSheet();
    }
  }, [isExpanded, expandSheet]);

  const handleHeaderPointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    headerDragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      handled: false,
    };
  }, []);

  const handleHeaderPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const drag = headerDragRef.current;
      if (!drag.active || drag.handled) return;
      if (drag.pointerId !== null && event.pointerId !== drag.pointerId) return;

      const rawDx = event.clientX - drag.startX;
      const rawDy = event.clientY - drag.startY;
      const { dy } = toRotatedDelta(rawDx, rawDy, getActiveScreenRotation());

      if (!isExpanded && dy < -32) {
        drag.handled = true;
        expandSheet();
      } else if (
        isExpanded &&
        dy > 36 &&
        (scrollBodyRef.current?.scrollTop ?? 0) <= 4
      ) {
        drag.handled = true;
        collapseSheet();
      }
    },
    [isExpanded, expandSheet, collapseSheet],
  );

  const handleHeaderPointerEnd = useCallback(() => {
    headerDragRef.current.active = false;
    headerDragRef.current.pointerId = null;
    headerDragRef.current.handled = false;
  }, []);

  if (!source) return null;

  const resolvedBackLabel = returnLabel?.trim() || 'Back';
  const resolvedDirectReturnLabel =
    onDirectReturn ? directReturnLabel?.trim() || 'Back to Bible' : '';
  const categoryLabel = INTERMEDIARY_SOURCE_CATEGORY_LABELS[source.category];

  return (
    <div
      className={`isv-overlay${isExpanded ? ' is-expanded' : ''}`}
      data-testid="isv-overlay"
      data-expanded={isExpanded ? 'true' : 'false'}
      role="region"
      aria-label={`${source.title} source inspection`}
    >
      {/* Top Action Bar: Contextual Back (left) + 1-Tap Direct Return to Reading/Bible (right) */}
      <div className="isv-top-bar">
        <button
          type="button"
          className="isv-back-btn"
          data-testid="isv-back-btn"
          onClick={() => {
            void hapticLight();
            onBack();
          }}
          aria-label={resolvedBackLabel}
        >
          <ArrowLeft size={15} className="isv-pill-icon" aria-hidden="true" />
          <span className="isv-back-btn-label">{resolvedBackLabel}</span>
        </button>

        {onDirectReturn && resolvedDirectReturnLabel && (
          <button
            type="button"
            className="isv-return-bible-btn"
            data-testid="isv-return-bible-btn"
            onClick={() => {
              void hapticLight();
              onDirectReturn();
            }}
            aria-label={resolvedDirectReturnLabel}
          >
            <BookOpen size={14} className="isv-pill-icon" aria-hidden="true" />
            <span className="isv-return-bible-btn-label">{resolvedDirectReturnLabel}</span>
          </button>
        )}
      </div>

      {/* Expandable Museum Placard Panel (Starts at ~58% split view, glides up to ~90% on scroll/tap/swipe) */}
      <div className="isv-bottom-cluster">
        <div className="isv-orbit-hint" aria-hidden="true">
          Drag 3D book in space to inspect
        </div>

        <section
          className={`isv-panel${isExpanded ? ' is-expanded' : ''}`}
          data-testid="isv-panel"
          aria-labelledby="isv-book-title"
        >
          <div
            className="isv-accent-hairline"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${source.accentColor} 50%, transparent 100%)`,
            }}
            aria-hidden="true"
          />

          {/* Tactile Grab Handle + Expand/Collapse Pill + Draggable Header Zone */}
          <div
            className="isv-header-gesture-zone"
            onPointerDown={handleHeaderPointerDown}
            onPointerMove={handleHeaderPointerMove}
            onPointerUp={handleHeaderPointerEnd}
            onPointerCancel={handleHeaderPointerEnd}
          >
            <div className="isv-sheet-controls">
              <div className="isv-grab-handle" aria-hidden="true" />
              <button
                type="button"
                className={`isv-expand-toggle${isExpanded ? ' is-expanded' : ''}`}
                data-testid="isv-expand-toggle"
                aria-expanded={isExpanded}
                onClick={handleToggleExpand}
              >
                {isExpanded ? (
                  <>
                    <ChevronDown size={13} aria-hidden="true" />
                    <span>Show 3D Book</span>
                  </>
                ) : (
                  <>
                    <ChevronUp size={13} aria-hidden="true" />
                    <span>Hide 3D Book · Full Screen</span>
                  </>
                )}
              </button>
            </div>

            <header className="isv-header">
              <div className="isv-kicker-row">
                <span className="isv-category-pill">
                  <span
                    className="isv-category-dot"
                    style={{
                      backgroundColor: source.accentColor,
                      color: source.accentColor,
                    }}
                    aria-hidden="true"
                  />
                  {categoryLabel}
                </span>
                <span className="isv-spine-code">{source.spineLabel}</span>
              </div>

              <h2 id="isv-book-title" className="isv-title">
                {source.title}
              </h2>
              <p className="isv-subtitle">{source.subtitle}</p>

              <div className="isv-badges">
                <span className="isv-badge isv-badge--gold">
                  <Calendar size={12} className="isv-badge-icon" aria-hidden="true" />
                  <span className="mono-meta">{source.dateDisplay}</span>
                </span>
                <span className="isv-badge">
                  <Languages size={12} className="isv-badge-icon" aria-hidden="true" />
                  <span>{source.language}</span>
                </span>
                <span className="isv-badge">
                  <MapPin size={12} className="isv-badge-icon" aria-hidden="true" />
                  <span>{source.location}</span>
                </span>
              </div>
            </header>
          </div>

          <div
            ref={scrollBodyRef}
            className="isv-scroll-body no-scrollbar"
            onScroll={handleBodyScroll}
          >
            {/* Overview */}
            <article className="isv-card">
              <h3 className="isv-section-heading">
                <BookOpen size={13} aria-hidden="true" />
                <span>Overview</span>
              </h3>
              <p className="isv-body-text">{source.summary}</p>
            </article>

            {/* History & Preservation */}
            <article className="isv-card">
              <h3 className="isv-section-heading">
                <History size={13} aria-hidden="true" />
                <span>History &amp; Preservation</span>
              </h3>
              <p className="isv-body-text">{source.history}</p>
            </article>

            {/* Unique Things We Can Learn */}
            <article className="isv-card isv-card--insights">
              <h3 className="isv-section-heading">
                <Sparkles size={13} aria-hidden="true" />
                <span>Unique Things We Can Learn</span>
              </h3>
              <ul className="isv-insights-list">
                {source.uniqueInsights.map((insight, index) => (
                  <li key={index} className="isv-insight-item">
                    <span className="isv-insight-bullet" aria-hidden="true" />
                    <span>{insight}</span>
                  </li>
                ))}
              </ul>
            </article>

            {/* How It Helps Translate Your Bible */}
            <article className="isv-card isv-card--translation">
              <h3 className="isv-section-heading">
                <Layers size={13} aria-hidden="true" />
                <span>How It Helps Translate Your Bible</span>
              </h3>
              <p className="isv-body-text">{source.roleInTranslation}</p>
            </article>

            {source.archiveUrl && (
              <div className="isv-archive-row">
                <span className="isv-location-caption">{source.location}</span>
                <a
                  href={source.archiveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="isv-archive-link"
                >
                  <span>Archival Reference</span>
                  <ExternalLink size={11} aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          {onSelectSiblingSource && (
            <footer className="isv-shelf-footer">
              <div className="isv-shelf-label">
                <span>Foundation Shelf ({INTERMEDIARY_SOURCES.length} Sources)</span>
                <span>Jump in 3D space</span>
              </div>
              <div
                className="isv-shelf-strip no-scrollbar"
                data-testid="isv-shelf-strip"
                role="navigation"
                aria-label="Jump to neighboring intermediary source books"
              >
                {INTERMEDIARY_SOURCES.map((item) => {
                  const isActive = item.id === source.id;
                  return (
                    <button
                      key={item.id}
                      ref={isActive ? activeChipRef : undefined}
                      type="button"
                      className={`isv-shelf-chip${isActive ? ' is-active' : ''}`}
                      data-testid={`isv-shelf-chip-${item.id}`}
                      aria-current={isActive ? 'true' : undefined}
                      onClick={() => {
                        if (item.id === source.id) return;
                        void hapticSelection();
                        onSelectSiblingSource(item.id);
                      }}
                    >
                      <span
                        className="isv-chip-spine-swatch"
                        style={{
                          background: `linear-gradient(180deg, ${item.spineColor}, ${item.coverColor})`,
                          borderColor: item.accentColor,
                        }}
                        aria-hidden="true"
                      />
                      <span>{item.shortTitle}</span>
                      <span className="isv-chip-date">{item.dateDisplay}</span>
                    </button>
                  );
                })}
              </div>
            </footer>
          )}
        </section>
      </div>
    </div>
  );
}

export default IntermediarySourceView;
