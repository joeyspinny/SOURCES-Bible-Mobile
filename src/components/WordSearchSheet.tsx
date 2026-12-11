import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { WordSearchQuery } from '../types/mobile';
import {
  normalizeSearchWord,
  normalizeStrongsCode,
  useWordSearch,
  type MatchedRange,
} from '../hooks/useWordSearch';
import { useLexiconEntry, normalizeStrongs } from '../hooks/useLexicon';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import '../styles/wordSearch.css';

export interface WordSearchSheetProps {
  query: WordSearchQuery | null;
  translationId: string;
  onClose: () => void;
  onJumpToVerse: (bookId: string, chapter: number, verse: number) => void;
}

const STRONGS_INPUT_RE = /^[hgHG]\s*\d{1,4}$/;

function renderHighlightedText(text: string, ranges: MatchedRange[]): React.ReactNode {
  if (!text) return null;
  if (!ranges || ranges.length === 0) return text;

  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  sorted.forEach((range, idx) => {
    const start = Math.max(cursor, range.start);
    const end = Math.min(text.length, range.end);
    if (start > cursor) {
      parts.push(text.slice(cursor, start));
    }
    if (end > start) {
      parts.push(
        <mark key={`${start}-${end}-${idx}`} className="ws-highlight">
          {text.slice(start, end)}
        </mark>,
      );
      cursor = end;
    }
  });

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return parts;
}

export const WordSearchSheet: React.FC<WordSearchSheetProps> = ({
  query,
  translationId,
  onClose,
  onJumpToVerse,
}) => {
  const [customInput, setCustomInput] = useState<string>('');
  const [debouncedInput, setDebouncedInput] = useState<string>('');
  const [isCustomActive, setIsCustomActive] = useState<boolean>(false);

  const [mode, setMode] = useState<'strongs' | 'english'>('english');
  const [bookFilter, setBookFilter] = useState<string | null>(null);
  const [testamentFilter, setTestamentFilter] = useState<'all' | 'OT' | 'NT'>('all');
  const [bookSort, setBookSort] = useState<'freq' | 'canon'>('freq');
  const [expandedLexiconDef, setExpandedLexiconDef] = useState<boolean>(false);

  // Drag-to-dismiss gesture state
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);
  const dragStartYRef = useRef<number | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Sync incoming query prop into local search state
  useEffect(() => {
    if (!query) {
      setCustomInput('');
      setDebouncedInput('');
      setIsCustomActive(false);
      setDragOffsetY(0);
      setExpandedLexiconDef(false);
      return;
    }

    const hasStrongs = Boolean(query.strongs && normalizeStrongsCode(query.strongs));
    setMode(hasStrongs ? 'strongs' : 'english');
    setCustomInput(
      query.englishWord?.trim() || (hasStrongs ? normalizeStrongsCode(query.strongs) : ''),
    );
    setDebouncedInput('');
    setIsCustomActive(false);
    setBookFilter(null);
    setTestamentFilter('all');
    setDragOffsetY(0);
    setExpandedLexiconDef(false);
  }, [query]);

  // Debounce live search typing
  useEffect(() => {
    if (!isCustomActive) return;
    const handle = window.setTimeout(() => {
      setDebouncedInput(customInput.trim());
    }, 150);
    return () => window.clearTimeout(handle);
  }, [customInput, isCustomActive]);

  // Escape key dismissal
  useEffect(() => {
    if (!query) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void hapticLight();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [query, onClose]);

  // Build effective query object passed to useWordSearch
  const effectiveQuery = useMemo<WordSearchQuery | null>(() => {
    if (!query) return null;
    if (!isCustomActive) return query;

    const trimmed = debouncedInput.trim();
    if (!trimmed) {
      return {};
    }

    if (STRONGS_INPUT_RE.test(trimmed.replace(/\s+/g, ''))) {
      const code = normalizeStrongsCode(trimmed.replace(/\s+/g, ''));
      return {
        strongs: code,
      };
    }

    return {
      englishWord: trimmed,
    };
  }, [query, isCustomActive, debouncedInput]);

  // Auto-align mode when user types a Strong's code vs English word
  useEffect(() => {
    if (!isCustomActive) return;
    const trimmed = debouncedInput.trim().replace(/\s+/g, '');
    if (STRONGS_INPUT_RE.test(trimmed)) {
      setMode('strongs');
    } else if (trimmed.length > 0) {
      setMode('english');
    }
  }, [isCustomActive, debouncedInput]);

  const canUseStrongs = Boolean(
    effectiveQuery?.strongs && normalizeStrongsCode(effectiveQuery.strongs),
  );
  const canUseEnglish = Boolean(
    effectiveQuery?.englishWord && normalizeSearchWord(effectiveQuery.englishWord),
  );

  const activeMode: 'strongs' | 'english' =
    mode === 'strongs' && canUseStrongs
      ? 'strongs'
      : canUseEnglish
        ? 'english'
        : canUseStrongs
          ? 'strongs'
          : 'english';

  const {
    loading,
    hydratingMore,
    error,
    totalCount,
    occurrenceCount,
    isTruncated,
    filteredCount,
    hasMore,
    lemmaMeta,
    bookCounts,
    suggestions,
    results,
    loadMore,
  } = useWordSearch(effectiveQuery, activeMode, translationId, {
    bookFilter,
    testamentFilter,
    pageSize: 30,
  });

  const activeStrongsForLexicon =
    lemmaMeta?.strongs ||
    (effectiveQuery?.strongs ? normalizeStrongsCode(effectiveQuery.strongs) : '') ||
    null;

  const { entry: lexiconEntry, loading: lexiconLoading } = useLexiconEntry(
    query ? activeStrongsForLexicon : null,
  );

  // Compute OT/NT distribution totals & sorted book pills
  const { otCount, ntCount, visibleBooks } = useMemo(() => {
    let ot = 0;
    let nt = 0;
    for (const item of bookCounts) {
      if (item.testament === 'OT') ot += item.count;
      else nt += item.count;
    }
    const filteredByTestament =
      testamentFilter === 'all'
        ? bookCounts
        : bookCounts.filter((b) => b.testament === testamentFilter);

    const sorted = [...filteredByTestament].sort((a, b) => {
      if (bookSort === 'freq') {
        if (b.count !== a.count) return b.count - a.count;
      }
      return a.bookIdx - b.bookIdx;
    });

    return { otCount: ot, ntCount: nt, visibleBooks: sorted };
  }, [bookCounts, testamentFilter, bookSort]);

  if (!query) return null;

  const handleInputChange = (val: string) => {
    setCustomInput(val);
    setIsCustomActive(true);
    setBookFilter(null);
    setTestamentFilter('all');
  };

  const handlePickSuggestion = (word: string) => {
    void hapticSelection();
    setCustomInput(word);
    setDebouncedInput(word);
    setIsCustomActive(true);
    setMode('english');
    setBookFilter(null);
    setTestamentFilter('all');
  };

  const handleSwitchMode = (nextMode: 'strongs' | 'english') => {
    if (nextMode === activeMode) return;
    if (nextMode === 'strongs' && !canUseStrongs) return;
    if (nextMode === 'english' && !canUseEnglish) return;
    void hapticSelection();
    setMode(nextMode);
    setBookFilter(null);
    setTestamentFilter('all');
  };

  const handleResetToOriginalQuery = () => {
    void hapticSelection();
    setIsCustomActive(false);
    setDebouncedInput('');
    const hasStrongs = Boolean(query.strongs && normalizeStrongsCode(query.strongs));
    setCustomInput(
      query.englishWord?.trim() || (hasStrongs ? normalizeStrongsCode(query.strongs) : ''),
    );
    setMode(hasStrongs ? 'strongs' : 'english');
    setBookFilter(null);
    setTestamentFilter('all');
  };

  const handlePointerDownHandle = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMoveHandle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(delta);
    }
  };

  const handlePointerUpHandle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
    if (delta > 90) {
      void hapticLight();
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  const displayOrig =
    lemmaMeta?.orig || lexiconEntry?.lemma || (!isCustomActive ? query.originalWord : undefined) || '';
  const displayTranslit =
    lemmaMeta?.translit ||
    lexiconEntry?.translit ||
    (!isCustomActive ? query.transliteration : undefined) ||
    '';
  const displayGloss =
    lemmaMeta?.gloss || lexiconEntry?.shortDef || (!isCustomActive ? query.gloss : undefined) || '';
  const displayStrongs =
    lemmaMeta?.strongs ||
    lexiconEntry?.strongs ||
    (effectiveQuery?.strongs ? normalizeStrongs(effectiveQuery.strongs) : '');

  const displayHeadline =
    activeMode === 'strongs' && displayOrig
      ? displayOrig
      : effectiveQuery?.englishWord || displayStrongs || 'Bible Search';

  const isHebrewOrAramaic =
    lexiconEntry?.language === 'Hebrew' ||
    lexiconEntry?.language === 'Aramaic' ||
    displayStrongs.startsWith('H');
  const translationLabel = (translationId || 'bsb').toUpperCase();
  const wsFullDef = lexiconEntry?.fullDef?.trim() || '';
  const wsShouldTruncate = wsFullDef.length > 180;
  const wsVisibleFullDef =
    wsShouldTruncate && !expandedLexiconDef ? `${wsFullDef.slice(0, 175).trimEnd()}…` : wsFullDef;

  return (
    <div
      className="ws-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Cross-Bible Word Search"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          void hapticLight();
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        className="ws-sheet"
        style={
          dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' }
            : undefined
        }
      >
        {/* Drag handle zone */}
        <div
          className="ws-drag-zone"
          onPointerDown={handlePointerDownHandle}
          onPointerMove={handlePointerMoveHandle}
          onPointerUp={handlePointerUpHandle}
          onPointerCancel={handlePointerUpHandle}
        >
          <div className="sheet-drag-handle" />
        </div>

        {/* Sheet Header */}
        <header className="ws-header">
          <div className="ws-header-top">
            <div className="ws-eyebrow-group">
              <span className="ws-eyebrow">
                <Sparkles size={11} />
                Cross-Bible Concordance
              </span>
              {!isCustomActive && query.sourceVerseRef && (
                <span className="ws-origin-pill mono-meta" data-testid="ws-origin-pill">
                  {/^from\b/i.test(query.sourceVerseRef)
                    ? query.sourceVerseRef
                    : `from ${query.sourceVerseRef}`}
                </span>
              )}
              {isCustomActive && (query.englishWord || query.strongs) && (
                <button
                  type="button"
                  className="ws-reset-pill"
                  onClick={handleResetToOriginalQuery}
                >
                  Reset to {query.englishWord || query.strongs}
                </button>
              )}
            </div>
            <button
              type="button"
              className="ws-close-btn"
              onClick={() => {
                void hapticLight();
                onClose();
              }}
              aria-label="Close word search"
            >
              <X size={18} />
            </button>
          </div>

          {/* Clicked Word & Original Lemma Showcase */}
          <div className="ws-hero">
            <div className="ws-hero-main">
              <h2
                className={`ws-hero-word ${
                  activeMode === 'strongs' && isHebrewOrAramaic ? 'ws-rtl' : ''
                }`}
              >
                {displayHeadline}
              </h2>
              {activeMode === 'english' && effectiveQuery?.englishWord && displayOrig && (
                <span
                  className={`ws-hero-secondary-orig ${isHebrewOrAramaic ? 'ws-rtl' : ''}`}
                >
                  {displayOrig}
                </span>
              )}
            </div>

            {(displayStrongs || displayTranslit || displayGloss) && (
              <div className="ws-lemma-row">
                {displayStrongs && (
                  <span className="ws-strongs-badge mono-meta">{displayStrongs}</span>
                )}
                {displayTranslit && (
                  <span className="ws-translit">{displayTranslit}</span>
                )}
                {displayGloss && (
                  <span className="ws-gloss">“{displayGloss}”</span>
                )}
              </div>
            )}
          </div>

          {/* Original Word Definition Card (when inspecting a Strong's lemma) */}
          {(lexiconEntry || (lexiconLoading && activeStrongsForLexicon)) && (
            <div className="ws-lexicon-card" data-testid="ws-lexicon-card">
              {lexiconEntry ? (
                <>
                  <div className="ws-lexicon-top">
                    <span className="ws-lexicon-meta">
                      <BookOpen size={11} />
                      <span>{lexiconEntry.language} Lexicon Definition</span>
                    </span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {lexiconEntry.pronunciation && (
                        <span className="ws-verse-translit">/{lexiconEntry.pronunciation}/</span>
                      )}
                      {lexiconEntry.partOfSpeech && (
                        <span className="ws-lexicon-pos">{lexiconEntry.partOfSpeech}</span>
                      )}
                    </div>
                  </div>
                  <p className="ws-lexicon-short">{lexiconEntry.shortDef}</p>
                  {wsVisibleFullDef && <p className="ws-lexicon-full">{wsVisibleFullDef}</p>}
                  {(lexiconEntry.derivation || wsShouldTruncate) && (
                    <div className="ws-lexicon-footer">
                      {lexiconEntry.derivation ? (
                        <span className="ws-lexicon-root">
                          <strong>Root:</strong> {lexiconEntry.derivation}
                        </span>
                      ) : (
                        <span />
                      )}
                      {wsShouldTruncate && (
                        <button
                          type="button"
                          className="ws-lexicon-more-btn"
                          onClick={() => setExpandedLexiconDef((prev) => !prev)}
                        >
                          {expandedLexiconDef ? 'Show less' : 'Full definition'}
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="ws-lexicon-short">
                  Loading lexical definition for {activeStrongsForLexicon}…
                </p>
              )}
            </div>
          )}

          {/* Mode Toggle Pill (when Strong's & English are available) */}
          {(canUseStrongs || canUseEnglish) && (
            <div className="ws-mode-row">
              <div className="ws-mode-toggle" role="tablist" aria-label="Search mode">
                {canUseStrongs && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeMode === 'strongs'}
                    className={`ws-mode-btn ${activeMode === 'strongs' ? 'is-active' : ''}`}
                    onClick={() => handleSwitchMode('strongs')}
                  >
                    Original Word ({isHebrewOrAramaic ? 'Hebrew' : 'Greek'})
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMode === 'english'}
                  disabled={!canUseEnglish}
                  className={`ws-mode-btn ${activeMode === 'english' ? 'is-active' : ''}`}
                  onClick={() => handleSwitchMode('english')}
                >
                  English Word
                </button>
              </div>
              <span className="ws-trans-badge mono-meta">{translationLabel}</span>
            </div>
          )}

          {/* Live Search Box */}
          <div className="ws-search-box">
            <Search size={15} className="ws-search-icon" />
            <input
              ref={inputRef}
              type="search"
              className="ws-search-input"
              value={customInput}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder="Type any Bible word or Strong's (e.g. grace, G3056, H7225)…"
              aria-label="Search any word across the Bible"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {customInput && (
              <button
                type="button"
                className="ws-search-clear"
                onClick={() => {
                  handleInputChange('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search input"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </header>

        {/* Summary & Book Distribution Strip */}
        <section className="ws-distribution">
          <div className="ws-summary-bar">
            <div className="ws-summary-text">
              {loading ? (
                <span>Searching 31,102 verses…</span>
              ) : totalCount > 0 ? (
                <>
                  <strong>
                    {isTruncated
                      ? `First 400 of ${totalCount.toLocaleString()}`
                      : totalCount.toLocaleString()}
                  </strong>{' '}
                  {totalCount === 1 ? 'verse' : 'verses'}
                  {activeMode === 'strongs' && occurrenceCount > totalCount && (
                    <span className="ws-occur-note">
                      {' '}
                      ({occurrenceCount.toLocaleString()} uses)
                    </span>
                  )}{' '}
                  across{' '}
                  <strong>
                    {bookCounts.length} {bookCounts.length === 1 ? 'book' : 'books'}
                  </strong>
                </>
              ) : (
                <span>No verses matched</span>
              )}
            </div>

            {bookCounts.length > 1 && (
              <button
                type="button"
                className="ws-sort-btn mono-meta"
                onClick={() => {
                  void hapticSelection();
                  setBookSort((prev) => (prev === 'freq' ? 'canon' : 'freq'));
                }}
                title="Toggle book order"
              >
                {bookSort === 'freq' ? 'By Freq' : 'Canonical'}
              </button>
            )}
          </div>

          {/* Testament + Book Filter Pills */}
          {bookCounts.length > 0 && (
            <>
              <div className="ws-testament-row">
                <button
                  type="button"
                  className={`ws-filter-chip ${testamentFilter === 'all' ? 'is-active' : ''}`}
                  onClick={() => {
                    void hapticSelection();
                    setTestamentFilter('all');
                    setBookFilter(null);
                  }}
                >
                  All ({otCount + ntCount})
                </button>
                {otCount > 0 && (
                  <button
                    type="button"
                    className={`ws-filter-chip ${testamentFilter === 'OT' ? 'is-active' : ''}`}
                    onClick={() => {
                      void hapticSelection();
                      setTestamentFilter('OT');
                      setBookFilter(null);
                    }}
                  >
                    OT ({otCount})
                  </button>
                )}
                {ntCount > 0 && (
                  <button
                    type="button"
                    className={`ws-filter-chip ${testamentFilter === 'NT' ? 'is-active' : ''}`}
                    onClick={() => {
                      void hapticSelection();
                      setTestamentFilter('NT');
                      setBookFilter(null);
                    }}
                  >
                    NT ({ntCount})
                  </button>
                )}
              </div>

              <div className="ws-book-strip no-scrollbar" role="list" aria-label="Book distribution">
                <button
                  type="button"
                  className={`ws-book-pill ${bookFilter === null ? 'is-active' : ''}`}
                  onClick={() => {
                    void hapticSelection();
                    setBookFilter(null);
                  }}
                >
                  <span>All Books</span>
                  <span className="ws-book-count mono-meta">
                    {testamentFilter === 'OT'
                      ? otCount
                      : testamentFilter === 'NT'
                        ? ntCount
                        : otCount + ntCount}
                  </span>
                </button>
                {visibleBooks.map((item) => {
                  const active = bookFilter === item.bookId;
                  return (
                    <button
                      key={item.bookId}
                      type="button"
                      className={`ws-book-pill ${active ? 'is-active' : ''}`}
                      onClick={() => {
                        void hapticSelection();
                        setBookFilter(active ? null : item.bookId);
                      }}
                    >
                      <span>{item.abbr}</span>
                      <span className="ws-book-count mono-meta">{item.count}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Scrollable Verse Matches */}
        <div className="ws-results-scroll">
          {error && (
            <div className="ws-empty-card">
              <p className="ws-empty-title">Unable to load concordance</p>
              <p className="ws-empty-sub">{error}</p>
            </div>
          )}

          {loading && (
            <div className="ws-skeleton-list" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="ws-skeleton-card" />
              ))}
            </div>
          )}

          {!loading && !error && results.length === 0 && (
            <div className="ws-empty-card">
              <BookOpen size={22} className="ws-empty-icon" />
              <p className="ws-empty-title">
                {effectiveQuery?.englishWord || effectiveQuery?.strongs
                  ? `No verses found for "${
                      effectiveQuery.englishWord || effectiveQuery.strongs
                    }"`
                  : 'Type any English word or Strong’s number'}
              </p>
              {suggestions.length > 0 ? (
                <div className="ws-suggestions">
                  <span className="ws-suggestions-label">Closest words in Bible:</span>
                  <div className="ws-suggestions-row">
                    {suggestions.map((word) => (
                      <button
                        key={word}
                        type="button"
                        className="ws-suggestion-pill"
                        onClick={() => handlePickSuggestion(word)}
                      >
                        {word}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="ws-empty-sub">
                  Search any English word (like <em>covenant</em>, <em>shepherd</em>,{' '}
                  <em>grace</em>) or Strong’s ID (<em>G3056</em>, <em>H7225</em>).
                </p>
              )}
            </div>
          )}

          {!loading && !error && results.length > 0 && (
            <div className="ws-results-list">
              {results.map((item) => (
                <button
                  key={`${item.bookId}-${item.chapter}-${item.verse}`}
                  type="button"
                  className="ws-verse-card"
                  onClick={() => {
                    void hapticMedium();
                    onJumpToVerse(item.bookId, item.chapter, item.verse);
                  }}
                >
                  <div className="ws-verse-card-top">
                    <div className="ws-verse-ref-wrap">
                      <span
                        className={`ws-testament-dot ${
                          item.testament === 'OT' ? 'is-ot' : 'is-nt'
                        }`}
                      />
                      <span className="ws-verse-ref">{item.ref}</span>
                      {item.originalMatch && (
                        <span className="ws-verse-orig-chip">
                          <span
                            className={
                              isHebrewOrAramaic ? 'ws-rtl' : undefined
                            }
                          >
                            {item.originalMatch.orig}
                          </span>
                          <span className="ws-verse-translit">
                            {item.originalMatch.translit}
                          </span>
                        </span>
                      )}
                    </div>
                    <span className="ws-jump-arrow" aria-hidden="true">
                      <ChevronRight size={16} />
                    </span>
                  </div>

                  <p className="ws-verse-text">
                    {renderHighlightedText(item.text, item.matchRanges)}
                  </p>
                </button>
              ))}

              {hasMore && (
                <button
                  type="button"
                  className="ws-load-more-btn"
                  disabled={hydratingMore}
                  onClick={() => {
                    void hapticLight();
                    loadMore();
                  }}
                >
                  <span>
                    {hydratingMore
                      ? 'Loading verses…'
                      : `Load more (${results.length} of ${filteredCount.toLocaleString()})`}
                  </span>
                  <ArrowRight size={15} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
