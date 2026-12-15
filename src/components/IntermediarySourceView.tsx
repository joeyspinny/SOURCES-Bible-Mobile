import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import {
  INTERMEDIARY_SOURCES,
  INTERMEDIARY_SOURCE_CATEGORY_LABELS,
  type IntermediarySourceBook,
} from '../data/intermediarySources';
import {
  getLastReadCodexFolio,
  type SupportedCodexId,
} from '../hooks/useCodexFolioData';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { getModalPortalRoot } from '../utils/portalRoot';
import { getActiveScreenRotation, toRotatedDelta } from '../utils/screenRotation';
import '../styles/intermediarySource.css';

const CODEX_READER_META: Record<SupportedCodexId, { subtitle: string }> = {
  'codex-vaticanus': {
    subtitle: '284 NT folios · Matt–Heb 9:14',
  },
  'codex-sinaiticus': {
    subtitle: '266 NT folios · Complete NT (Matt–Rev)',
  },
  'leningrad-codex': {
    subtitle: '920 OT folios · Gen–Neh',
  },
};

function isSupportedCodexId(id: string): id is SupportedCodexId {
  return (
    id === 'codex-vaticanus' ||
    id === 'codex-sinaiticus' ||
    id === 'leningrad-codex'
  );
}

export interface IntermediarySourceViewProps {
  source: IntermediarySourceBook | null;
  returnLabel?: string | null; // e.g. "Provenance", "Codices", "Guided Journey"
  onBack: () => void;
  directReturnLabel?: string;
  onDirectReturn?: () => void;
  onSelectSiblingSource?: (sourceId: string) => void;
  onOpenCodexReader?: (codexId: SupportedCodexId, initialFolio?: string | null) => void;
  codexReaderOpen?: boolean;
}

export function IntermediarySourceView({
  source,
  returnLabel,
  onBack,
  directReturnLabel,
  onDirectReturn,
  onSelectSiblingSource,
  onOpenCodexReader,
  codexReaderOpen = false,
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
        if (
          codexReaderOpen ||
          event.defaultPrevented ||
          document.querySelector('.fb-backdrop, .gt-layer, .ws-backdrop, .codex-reader-overlay')
        ) {
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        void hapticLight();
        onBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [source, onBack, codexReaderOpen]);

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

  const renderBidiSafeTitle = (title: string) =>
    title.split(/([\u0590-\u05FF\u0600-\u06FF\u0700-\u074F]+)/g).map((part, idx) =>
      /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F]/.test(part) ? (
        <bdi key={idx}>{part}</bdi>
      ) : (
        part
      ),
    );

  return createPortal(
    <div
      className={`isv-overlay${isExpanded ? ' is-expanded' : ''}`}
      data-testid="isv-overlay"
      data-expanded={isExpanded ? 'true' : 'false'}
      role="dialog"
      aria-modal="true"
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

      {/* Expandable Editorial Panel (Starts at split view, glides up to full screen on scroll/tap/swipe) */}
      <div className="isv-bottom-cluster">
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
                    <span>Collapse</span>
                  </>
                ) : (
                  <>
                    <ChevronUp size={13} aria-hidden="true" />
                    <span>Expand</span>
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
                <span className="isv-spine-code">
                  {renderBidiSafeTitle(source.spineLabel)}
                </span>
              </div>

              <h2 id="isv-book-title" className="isv-title">
                {renderBidiSafeTitle(source.title)}
              </h2>
              <p className="isv-subtitle">{source.subtitle}</p>

              <p className="isv-inline-meta">
                <span className="isv-meta-date">{source.dateDisplay}</span>
                <span className="isv-meta-sep" aria-hidden="true">·</span>
                <span>{source.language}</span>
                <span className="isv-meta-sep" aria-hidden="true">·</span>
                <span>{source.location}</span>
              </p>
            </header>
          </div>

          <div
            ref={scrollBodyRef}
            className="isv-scroll-body no-scrollbar"
            onScroll={handleBodyScroll}
          >
            {isSupportedCodexId(source.id) &&
              onOpenCodexReader &&
              (() => {
                const codexId = source.id;
                const codexMeta = CODEX_READER_META[codexId];
                const savedFolio = getLastReadCodexFolio(codexId);
                return (
                  <div className="isv-codex-cta-bar" data-testid="source-codex-cta-bar">
                    <button
                      type="button"
                      className="isv-codex-open-btn"
                      data-testid="source-open-codex-btn"
                      onClick={() => {
                        void hapticLight();
                        onOpenCodexReader(codexId, null);
                      }}
                    >
                      <span className="isv-codex-open-icon" aria-hidden="true">
                        <BookOpen size={17} />
                      </span>
                      <span className="isv-codex-open-copy">
                        <span className="isv-codex-open-title">Open &amp; Read Codex</span>
                        <span className="isv-codex-open-sub">{codexMeta.subtitle}</span>
                      </span>
                      <ArrowRight
                        size={15}
                        className="isv-codex-open-arrow"
                        aria-hidden="true"
                      />
                    </button>

                    {savedFolio && (
                      <button
                        type="button"
                        className="isv-codex-resume-btn"
                        data-testid="source-resume-codex-btn"
                        onClick={() => {
                          void hapticSelection();
                          onOpenCodexReader(codexId, savedFolio);
                        }}
                        aria-label={`Resume reading at ${savedFolio}`}
                      >
                        <span>Resume {savedFolio}</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })()}

            {/* Overview */}
            <section className="isv-section">
              <h3 className="isv-section-heading">Overview</h3>
              <p className="isv-body-text">{source.summary}</p>
            </section>

            {/* History & Preservation */}
            <section className="isv-section">
              <h3 className="isv-section-heading">History &amp; Preservation</h3>
              <p className="isv-body-text">{source.history}</p>
            </section>

            {/* Unique Insights */}
            <section className="isv-section">
              <h3 className="isv-section-heading">Unique Insights</h3>
              <ul className="isv-insights-list">
                {source.uniqueInsights.map((insight, index) => (
                  <li key={index} className="isv-insight-item">
                    <span className="isv-insight-bullet" aria-hidden="true" />
                    <span>{insight}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Role in Translation */}
            <section className="isv-section isv-section--translation">
              <h3 className="isv-section-heading">Role in Translation</h3>
              <p className="isv-body-text">{source.roleInTranslation}</p>
            </section>

            {source.archiveUrl && (
              <div className="isv-archive-row">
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
                <span>{INTERMEDIARY_SOURCES.length} Key Sources</span>
              </div>
              <div
                className="isv-shelf-strip no-scrollbar"
                data-testid="isv-shelf-strip"
                role="navigation"
                aria-label="Browse neighboring key sources"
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
    </div>,
    getModalPortalRoot(),
  );
}

export default IntermediarySourceView;
