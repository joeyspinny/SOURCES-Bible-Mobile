import { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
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
import '../styles/intermediarySource.css';

export interface IntermediarySourceViewProps {
  source: IntermediarySourceBook | null;
  returnLabel?: string | null; // e.g. "Back to Acts 1:11" or "Back to 3D Bible"
  onBack: () => void;
  onSelectSiblingSource?: (sourceId: string) => void;
}

export function IntermediarySourceView({
  source,
  returnLabel,
  onBack,
  onSelectSiblingSource,
}: IntermediarySourceViewProps) {
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const activeChipRef = useRef<HTMLButtonElement | null>(null);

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

  useEffect(() => {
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

  if (!source) return null;

  const resolvedBackLabel = returnLabel?.trim() || 'Back';
  const categoryLabel = INTERMEDIARY_SOURCE_CATEGORY_LABELS[source.category];

  return (
    <div
      className="isv-overlay"
      data-testid="isv-overlay"
      role="region"
      aria-label={`${source.title} source inspection`}
    >
      {/* Prominent Top-Left Return Pill */}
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
          <ArrowLeft size={15} aria-hidden="true" />
          <span className="isv-back-btn-label">{resolvedBackLabel}</span>
        </button>
      </div>

      {/* Lower ~58% Museum Placard Panel (Upper ~42% remains open for 3D book) */}
      <div className="isv-bottom-cluster">
        <div className="isv-orbit-hint" aria-hidden="true">
          Drag 3D book in space to inspect
        </div>

        <section
          className="isv-panel"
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

          <div ref={scrollBodyRef} className="isv-scroll-body no-scrollbar">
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
