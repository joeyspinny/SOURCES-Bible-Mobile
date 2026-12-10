import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Library, X } from 'lucide-react';
import {
  INTERMEDIARY_SOURCES,
  type IntermediarySourceBook,
  type IntermediarySourceCategory,
} from '../data/intermediarySources';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { getModalPortalRoot } from '../utils/portalRoot';
import { getActiveScreenRotation, toRotatedDelta } from '../utils/screenRotation';
import '../styles/intermediarySheet.css';

export interface IntermediarySourcesSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSource: (sourceId: string) => void;
}

const CATEGORY_GROUPS: Array<{
  category: IntermediarySourceCategory;
  heading: string;
  subtitle: string;
}> = [
  {
    category: 'codex',
    heading: 'Codices',
    subtitle: 'Great surviving ancient & medieval vellum codices',
  },
  {
    category: 'corpus',
    heading: 'Qumran & Ancient Scrolls',
    subtitle: 'Dead Sea Scrolls & pre-Christian Septuagint papyri',
  },
  {
    category: 'critical_edition',
    heading: 'Critical Editions',
    subtitle: 'Scholarly base texts synthesizing thousands of witnesses',
  },
  {
    category: 'lexicon',
    heading: 'Lexicons',
    subtitle: 'Hebrew, Aramaic & Koine Greek lexical bridges',
  },
  {
    category: 'translation',
    heading: 'English Translation Lineage',
    subtitle: 'Five centuries from Tyndale to modern translations',
  },
];

export const IntermediarySourcesSheet: React.FC<IntermediarySourcesSheetProps> = ({
  isOpen,
  onClose,
  onSelectSource,
}) => {
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const groupedSections = useMemo(() => {
    return CATEGORY_GROUPS.map((group) => ({
      ...group,
      items: INTERMEDIARY_SOURCES.filter((item) => item.category === group.category),
    })).filter((group) => group.items.length > 0);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setDragOffsetY(0);
      dragStartRef.current = null;
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (
          event.defaultPrevented ||
          document.querySelector('.fb-backdrop, .gt-layer, .ws-backdrop, .isv-overlay')
        ) {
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
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handlePointerDownHandle = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safe fallback
    }
  };

  const handlePointerMoveHandle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const { dy } = toRotatedDelta(
      e.clientX - dragStartRef.current.x,
      e.clientY - dragStartRef.current.y,
      getActiveScreenRotation()
    );
    if (dy > 0) {
      setDragOffsetY(dy);
    } else {
      setDragOffsetY(0);
    }
  };

  const handlePointerUpHandle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const { dy } = toRotatedDelta(
      e.clientX - dragStartRef.current.x,
      e.clientY - dragStartRef.current.y,
      getActiveScreenRotation()
    );
    dragStartRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Safe fallback
    }

    if (dy > 85) {
      void hapticLight();
      setDragOffsetY(0);
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  const handleSelectRow = (source: IntermediarySourceBook) => {
    void hapticSelection();
    onSelectSource(source.id);
  };

  return createPortal(
    <div
      className="iss-backdrop"
      data-testid="intermediary-sources-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="iss-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          void hapticLight();
          onClose();
        }
      }}
    >
      <div
        className="iss-sheet"
        data-testid="intermediary-sources-sheet"
        style={
          dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' }
            : undefined
        }
      >
        <div
          className="iss-drag-zone"
          data-testid="intermediary-sources-drag-zone"
          onPointerDown={handlePointerDownHandle}
          onPointerMove={handlePointerMoveHandle}
          onPointerUp={handlePointerUpHandle}
          onPointerCancel={handlePointerUpHandle}
        >
          <div className="sheet-drag-handle" />
        </div>

        <header
          className="iss-header"
          onPointerDown={handlePointerDownHandle}
          onPointerMove={handlePointerMoveHandle}
          onPointerUp={handlePointerUpHandle}
          onPointerCancel={handlePointerUpHandle}
        >
          <div className="iss-header-top">
            <div className="iss-eyebrow">
              <Library size={12} aria-hidden="true" />
              <span>{INTERMEDIARY_SOURCES.length} Key Sources</span>
            </div>

            <button
              type="button"
              className="iss-close-btn"
              data-testid="intermediary-sources-close"
              aria-label="Close Codices and Lexicons"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                void hapticLight();
                onClose();
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <h2 id="iss-sheet-title" className="iss-title">
            Codices, Scrolls &amp; Lexicons
          </h2>
          <p className="iss-subtitle">
            Explore the codices, Qumran scrolls, critical editions, and lexicons that preserve and transmit your Bible’s text.
          </p>
        </header>

        <div className="iss-scroll-body no-scrollbar" data-testid="intermediary-sources-list">
          {groupedSections.map((group) => (
            <section key={group.category} className="iss-group" aria-label={group.heading}>
              <div className="iss-group-header">
                <div className="iss-group-heading-wrap">
                  <h3 className="iss-group-title">{group.heading}</h3>
                  <p className="iss-group-subtitle">{group.subtitle}</p>
                </div>
                <span className="iss-group-count mono-meta">{group.items.length}</span>
              </div>

              <div className="iss-rows">
                {group.items.map((source) => (
                  <button
                    key={source.id}
                    type="button"
                    className="iss-row"
                    data-testid={`intermediary-source-row-${source.id}`}
                    data-source-id={source.id}
                    onClick={() => handleSelectRow(source)}
                  >
                    <span
                      className="iss-spine-preview"
                      style={{
                        background: `linear-gradient(90deg, ${source.coverColor} 0%, ${source.spineColor} 44%, ${source.coverColor} 100%)`,
                        borderColor: source.accentColor,
                        boxShadow: `0 4px 14px rgba(0, 0, 0, 0.55), 0 0 12px ${source.accentColor}26`,
                      }}
                      aria-hidden="true"
                    >
                      <span className="iss-spine-rib" />
                      <span className="iss-spine-rib" />
                      <span className="iss-spine-rib" />
                    </span>

                    <span className="iss-row-main">
                      <span className="iss-row-title-row">
                        <span className="iss-row-title">
                          {source.title
                            .split(/([\u0590-\u05FF\u0600-\u06FF\u0700-\u074F]+)/g)
                            .map((part, idx) =>
                              /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F]/.test(part) ? (
                                <bdi key={idx}>{part}</bdi>
                              ) : (
                                part
                              ),
                            )}
                        </span>
                      </span>
                      <span className="iss-row-meta">
                        <span
                          className="iss-row-date mono-meta"
                          style={{ color: source.accentColor }}
                        >
                          {source.dateDisplay}
                        </span>
                        <span className="iss-row-sep" aria-hidden="true">
                          ·
                        </span>
                        <span className="iss-row-lang">{source.language}</span>
                      </span>
                      <span className="iss-row-summary">{source.summary}</span>
                    </span>

                    <ChevronRight size={16} className="iss-row-chevron" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>,
    getModalPortalRoot(),
  );
};

export default IntermediarySourcesSheet;
