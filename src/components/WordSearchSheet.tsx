import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ScrollText,
  Search,
  X,
} from 'lucide-react';
import type { BookAnalysis, Manuscript } from '../types/bible';
import type { WordSearchQuery } from '../types/mobile';
import { ALL_BOOKS, ALL_MANUSCRIPTS } from '../data/sharedData';
import { INTERMEDIARY_SOURCES } from '../data/intermediarySources';
import { getTraditionColor } from '../constants/traditions';
import {
  normalizeSearchWord,
  normalizeStrongsCode,
  useWordSearch,
  type MatchedRange,
} from '../hooks/useWordSearch';
import { useLexiconEntry, normalizeStrongs } from '../hooks/useLexicon';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { getModalPortalRoot } from '../utils/portalRoot';
import '../styles/wordSearch.css';

export interface WordSearchSheetProps {
  isOpen?: boolean;
  query: WordSearchQuery | null;
  translationId: string;
  books?: BookAnalysis[];
  manuscripts?: Manuscript[];
  onClose: () => void;
  onSelectBook?: (bookId: string) => void;
  onSelectManuscript?: (manuscriptId: string) => void;
  onJumpToVerse: (bookId: string, chapter: number, verse: number) => void;
}

const STRONGS_INPUT_RE = /^[hgHG]\s*\d{1,4}$/;

const EXTRA_BOOK_ALIASES: Record<string, string> = {
  gen: 'genesis',
  ge: 'genesis',
  gn: 'genesis',
  exod: 'exodus',
  exo: 'exodus',
  ex: 'exodus',
  lev: 'leviticus',
  lv: 'leviticus',
  num: 'numbers',
  nm: 'numbers',
  deut: 'deuteronomy',
  dt: 'deuteronomy',
  josh: 'joshua',
  judg: 'judges',
  jdg: 'judges',
  '1sam': '1-samuel',
  '1sa': '1-samuel',
  '2sam': '2-samuel',
  '2sa': '2-samuel',
  '1kgs': '1-kings',
  '1ki': '1-kings',
  '2kgs': '2-kings',
  '2ki': '2-kings',
  '1chr': '1-chronicles',
  '1ch': '1-chronicles',
  '2chr': '2-chronicles',
  '2ch': '2-chronicles',
  neh: 'nehemiah',
  est: 'esther',
  ps: 'psalms',
  psa: 'psalms',
  psalm: 'psalms',
  prov: 'proverbs',
  pro: 'proverbs',
  pr: 'proverbs',
  eccl: 'ecclesiastes',
  ecc: 'ecclesiastes',
  qoh: 'ecclesiastes',
  song: 'song-of-solomon',
  sos: 'song-of-solomon',
  sng: 'song-of-solomon',
  cant: 'song-of-solomon',
  isa: 'isaiah',
  is: 'isaiah',
  jer: 'jeremiah',
  lam: 'lamentations',
  ezek: 'ezekiel',
  eze: 'ezekiel',
  dan: 'daniel',
  dn: 'daniel',
  hos: 'hosea',
  obad: 'obadiah',
  ob: 'obadiah',
  jon: 'jonah',
  mic: 'micah',
  nah: 'nahum',
  hab: 'habakkuk',
  zeph: 'zephaniah',
  hag: 'haggai',
  zech: 'zechariah',
  mal: 'malachi',
  matt: 'matthew',
  mt: 'matthew',
  mk: 'mark',
  mrk: 'mark',
  lk: 'luke',
  jn: 'john',
  joh: 'john',
  act: 'acts',
  rom: 'romans',
  ro: 'romans',
  '1cor': '1-corinthians',
  '2cor': '2-corinthians',
  gal: 'galatians',
  eph: 'ephesians',
  phil: 'philippians',
  php: 'philippians',
  col: 'colossians',
  '1thess': '1-thessalonians',
  '1th': '1-thessalonians',
  '2thess': '2-thessalonians',
  '2th': '2-thessalonians',
  '1tim': '1-timothy',
  '1ti': '1-timothy',
  '2tim': '2-timothy',
  '2ti': '2-timothy',
  tit: 'titus',
  phlm: 'philemon',
  phm: 'philemon',
  heb: 'hebrews',
  jas: 'james',
  jam: 'james',
  '1pet': '1-peter',
  '1pe': '1-peter',
  '2pet': '2-peter',
  '2pe': '2-peter',
  '1jn': '1-john',
  '1jo': '1-john',
  '2jn': '2-john',
  '2jo': '2-john',
  '3jn': '3-john',
  '3jo': '3-john',
  rev: 'revelation',
  rv: 'revelation',
};

function normalizeSearchStr(val: string): string {
  return val
    .replace(/\u{1D513}/gu, 'p')
    .replace(/ᵠ/g, 'q')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function compactSearchStr(val: string): string {
  return normalizeSearchStr(val).replace(/[^a-z0-9]/g, '');
}

interface DirectPassageMatch {
  book: BookAnalysis;
  chapter: number;
  verse?: number;
  label: string;
}

function parseDirectPassage(
  rawQuery: string,
  books: BookAnalysis[],
): DirectPassageMatch | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  const spaced =
    /^([1-3]?\s*[A-Za-z][A-Za-z.\s]*?)\s+(\d{1,3})(?:[:.\s]+(\d{1,3}))?(?:\s*[-–]\s*\d{1,3})?$/.exec(
      trimmed,
    );
  const compact = !spaced
    ? /^([1-3]?\s*[A-Za-z][A-Za-z.\s]*?)(\d{1,3})[:.](\d{1,3})(?:\s*[-–]\s*\d{1,3})?$/.exec(
        trimmed,
      )
    : null;
  const match = spaced ?? compact;
  if (!match) return null;

  const rawBook = match[1].trim().replace(/\.+$/, '');
  const chapter = Number.parseInt(match[2], 10);
  const verse = match[3] ? Number.parseInt(match[3], 10) : undefined;
  if (!Number.isFinite(chapter) || chapter < 1) return null;
  if (verse !== undefined && (!Number.isFinite(verse) || verse < 1 || verse > 176)) {
    return null;
  }

  const normBook = normalizeSearchStr(rawBook);
  const compBook = compactSearchStr(rawBook);

  let book =
    books.find(
      (b) =>
        b.id === normBook ||
        b.id === EXTRA_BOOK_ALIASES[compBook] ||
        normalizeSearchStr(b.name) === normBook ||
        normalizeSearchStr(b.abbreviation) === normBook ||
        compactSearchStr(b.name) === compBook,
    ) ?? null;

  if (!book && normBook.length >= 3) {
    const candidates = books.filter(
      (b) =>
        normalizeSearchStr(b.name).startsWith(normBook) ||
        normalizeSearchStr(b.abbreviation).startsWith(normBook),
    );
    if (candidates.length === 1) {
      book = candidates[0];
    }
  }

  if (!book || chapter > book.chapterCount) return null;

  return {
    book,
    chapter,
    verse,
    label: verse !== undefined ? `${book.name} ${chapter}:${verse}` : `${book.name} ${chapter}`,
  };
}

function findBookMatches(rawQuery: string, books: BookAnalysis[], limit = 5): BookAnalysis[] {
  const q = normalizeSearchStr(rawQuery.trim());
  if (!q) return [];
  const qCompact = compactSearchStr(q);
  const aliasId = EXTRA_BOOK_ALIASES[qCompact];

  const scored: Array<{ book: BookAnalysis; score: number }> = [];
  for (const book of books) {
    const nameNorm = normalizeSearchStr(book.name);
    const abbrNorm = normalizeSearchStr(book.abbreviation);
    const nameCompact = compactSearchStr(book.name);
    let score = 0;
    if (aliasId === book.id || nameNorm === q || abbrNorm === q || book.id === q) {
      score = 100;
    } else if (
      nameNorm.startsWith(q) ||
      abbrNorm.startsWith(q) ||
      (qCompact && nameCompact.startsWith(qCompact))
    ) {
      score = 80;
    } else if (nameNorm.includes(q) || (qCompact.length >= 2 && nameCompact.includes(qCompact))) {
      score = 50;
    }
    if (score > 0) scored.push({ book, score });
  }
  scored.sort((a, b) => b.score - a.score || a.book.order - b.book.order);
  return scored.slice(0, limit).map((s) => s.book);
}

interface ManuscriptSearchItem {
  id: string;
  label: string;
  sublabel: string;
  color: string;
}

function findManuscriptMatches(
  rawQuery: string,
  manuscripts: Manuscript[],
  limit = 5,
): ManuscriptSearchItem[] {
  const q = normalizeSearchStr(rawQuery.trim());
  if (!q || q.length < 2) return [];
  const qCompact = compactSearchStr(q);

  const scored: Array<{ item: ManuscriptSearchItem; score: number }> = [];
  const seenIds = new Set<string>();

  for (const src of INTERMEDIARY_SOURCES) {
    const tNorm = normalizeSearchStr(src.title);
    const sNorm = normalizeSearchStr(src.shortTitle);
    const idNorm = normalizeSearchStr(src.id);
    let score = 0;
    if (idNorm === q || sNorm === q || tNorm === q) score = 105;
    else if (sNorm.startsWith(q) || tNorm.startsWith(q)) score = 85;
    else if (tNorm.includes(q) || sNorm.includes(q) || idNorm.includes(q)) score = 60;
    if (score > 0) {
      seenIds.add(src.id);
      scored.push({
        item: {
          id: src.id,
          label: src.shortTitle,
          sublabel: src.dateDisplay,
          color: src.accentColor,
        },
        score,
      });
    }
  }

  for (const ms of manuscripts) {
    if (seenIds.has(ms.id)) continue;
    const idNorm = normalizeSearchStr(ms.id);
    const sigNorm = normalizeSearchStr(ms.siglum);
    const nameNorm = normalizeSearchStr(ms.name);
    const sigCompact = compactSearchStr(ms.siglum);
    const idCompact = compactSearchStr(ms.id);
    let score = 0;
    if (idNorm === q || sigNorm === q || (qCompact && (idCompact === qCompact || sigCompact === qCompact))) {
      score = 100;
    } else if (
      sigNorm.startsWith(q) ||
      idNorm.startsWith(q) ||
      (qCompact.length >= 2 && (sigCompact.startsWith(qCompact) || idCompact.startsWith(qCompact)))
    ) {
      score = 82;
    } else if (nameNorm.includes(q) || sigNorm.includes(q)) {
      score = 54;
    }
    if (score > 0) {
      scored.push({
        item: {
          id: ms.id,
          label: ms.siglum || ms.name,
          sublabel: ms.dateDisplay,
          color: getTraditionColor(ms.tradition),
        },
        score,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}

const QUICK_START_CHIPS: Array<{
  id: string;
  label: string;
  tag: string;
  kind: 'passage' | 'manuscript' | 'strongs';
  bookId?: string;
  chapter?: number;
  verse?: number;
  manuscriptId?: string;
  strongs?: string;
}> = [
  { id: 'qs-isa', label: 'Isaiah 53:11', tag: 'Passage', kind: 'passage', bookId: 'isaiah', chapter: 53, verse: 11 },
  { id: 'qs-1qisa', label: '1QIsaᵃ', tag: 'Scroll', kind: 'manuscript', manuscriptId: '1qisa-a' },
  { id: 'qs-h216', label: 'אוֹר H216', tag: 'Hebrew', kind: 'strongs', strongs: 'H0216' },
  { id: 'qs-g3056', label: 'λόγος G3056', tag: 'Greek', kind: 'strongs', strongs: 'G3056' },
];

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
  isOpen,
  query,
  translationId,
  books = ALL_BOOKS,
  manuscripts = ALL_MANUSCRIPTS,
  onClose,
  onSelectBook,
  onSelectManuscript,
  onJumpToVerse,
}) => {
  const sheetOpen = Boolean(isOpen || query);

  const [customInput, setCustomInput] = useState<string>('');
  const [debouncedInput, setDebouncedInput] = useState<string>('');
  const [isCustomActive, setIsCustomActive] = useState<boolean>(false);

  const [mode, setMode] = useState<'strongs' | 'english'>('english');
  const [bookFilter, setBookFilter] = useState<string | null>(null);
  const [testamentFilter, setTestamentFilter] = useState<'all' | 'OT' | 'NT'>('all');
  const [bookSort, setBookSort] = useState<'freq' | 'canon'>('freq');
  const [expandedLexiconDef, setExpandedLexiconDef] = useState<boolean>(false);
  const [showLexiconCard, setShowLexiconCard] = useState<boolean>(false);

  const [dragOffsetY, setDragOffsetY] = useState<number>(0);
  const dragStartYRef = useRef<number | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sheetOpen) {
      setCustomInput('');
      setDebouncedInput('');
      setIsCustomActive(false);
      setDragOffsetY(0);
      setExpandedLexiconDef(false);
      setShowLexiconCard(false);
      return;
    }

    const q = query ?? {};
    const hasStrongs = Boolean(q.strongs && normalizeStrongsCode(q.strongs));
    const hasInitialWord = Boolean(q.englishWord?.trim() || hasStrongs);
    setMode(hasStrongs ? 'strongs' : 'english');
    setCustomInput(
      q.englishWord?.trim() || (hasStrongs ? normalizeStrongsCode(q.strongs) : ''),
    );
    setDebouncedInput('');
    setIsCustomActive(!hasInitialWord);
    setBookFilter(null);
    setTestamentFilter('all');
    setDragOffsetY(0);
    setExpandedLexiconDef(false);
    setShowLexiconCard(false);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }

    if (!hasInitialWord) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
  }, [sheetOpen, query]);

  useEffect(() => {
    if (!isCustomActive) return;
    const handle = window.setTimeout(() => {
      setDebouncedInput(customInput.trim());
    }, 140);
    return () => window.clearTimeout(handle);
  }, [customInput, isCustomActive]);

  // Escape key dismissal
  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented || document.querySelector('.fb-backdrop, .gt-layer')) {
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        void hapticLight();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [sheetOpen, onClose]);

  const effectiveQuery = useMemo<WordSearchQuery | null>(() => {
    if (!sheetOpen) return null;
    if (!isCustomActive && query) return query;

    const trimmed = debouncedInput.trim();
    if (!trimmed) return {};

    if (STRONGS_INPUT_RE.test(trimmed.replace(/\s+/g, ''))) {
      return { strongs: normalizeStrongsCode(trimmed.replace(/\s+/g, '')) };
    }

    return { englishWord: trimmed };
  }, [sheetOpen, query, isCustomActive, debouncedInput]);

  useEffect(() => {
    if (!isCustomActive) return;
    const trimmed = debouncedInput.trim().replace(/\s+/g, '');
    if (STRONGS_INPUT_RE.test(trimmed)) {
      setMode('strongs');
    } else if (trimmed.length > 0) {
      setMode('english');
    }
  }, [isCustomActive, debouncedInput]);

  const liveSearchText = isCustomActive ? debouncedInput : customInput;
  const directPassage = useMemo(
    () => (isCustomActive ? parseDirectPassage(liveSearchText, books) : null),
    [isCustomActive, liveSearchText, books],
  );
  const matchedBooks = useMemo(
    () => (isCustomActive && !directPassage?.verse ? findBookMatches(liveSearchText, books, 5) : []),
    [isCustomActive, directPassage, liveSearchText, books],
  );
  const matchedManuscripts = useMemo(
    () =>
      isCustomActive && !directPassage?.verse
        ? findManuscriptMatches(liveSearchText, manuscripts, 5)
        : [],
    [isCustomActive, directPassage, liveSearchText, manuscripts],
  );

  const canUseStrongs = Boolean(
    effectiveQuery?.strongs && normalizeStrongsCode(effectiveQuery.strongs),
  );
  const canUseEnglish = Boolean(
    effectiveQuery?.englishWord &&
      !directPassage &&
      normalizeSearchWord(effectiveQuery.englishWord),
  );

  const activeMode: 'strongs' | 'english' =
    mode === 'strongs' && canUseStrongs
      ? 'strongs'
      : canUseEnglish
        ? 'english'
        : canUseStrongs
          ? 'strongs'
          : 'english';

  const wordQueryForHook = directPassage ? {} : effectiveQuery;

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
  } = useWordSearch(wordQueryForHook, activeMode, translationId, {
    bookFilter,
    testamentFilter,
    pageSize: 30,
  });

  const activeStrongsForLexicon =
    lemmaMeta?.strongs ||
    (effectiveQuery?.strongs ? normalizeStrongsCode(effectiveQuery.strongs) : '') ||
    null;

  const { entry: lexiconEntry, loading: lexiconLoading } = useLexiconEntry(
    sheetOpen ? activeStrongsForLexicon : null,
  );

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
      if (bookSort === 'freq' && b.count !== a.count) return b.count - a.count;
      return a.bookIdx - b.bookIdx;
    });

    return { otCount: ot, ntCount: nt, visibleBooks: sorted };
  }, [bookCounts, testamentFilter, bookSort]);

  if (!sheetOpen) return null;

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
    if (!query) return;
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
    if (delta > 0) setDragOffsetY(delta);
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

  const hasInitialWordQuery = Boolean(query?.englishWord || query?.strongs);
  const displayOrig =
    lemmaMeta?.orig || lexiconEntry?.lemma || (!isCustomActive ? query?.originalWord : undefined) || '';
  const displayTranslit =
    lemmaMeta?.translit ||
    lexiconEntry?.translit ||
    (!isCustomActive ? query?.transliteration : undefined) ||
    '';
  const displayGloss =
    lemmaMeta?.gloss || lexiconEntry?.shortDef || (!isCustomActive ? query?.gloss : undefined) || '';
  const displayStrongs =
    lemmaMeta?.strongs ||
    lexiconEntry?.strongs ||
    (effectiveQuery?.strongs ? normalizeStrongs(effectiveQuery.strongs) : '');

  const isHebrewOrAramaic =
    lexiconEntry?.language === 'Hebrew' ||
    lexiconEntry?.language === 'Aramaic' ||
    displayStrongs.startsWith('H');
  const translationLabel = (translationId || '').toLowerCase() === 'web' ? 'WEB' : 'BSB';
  const wsFullDef = lexiconEntry?.fullDef?.trim() || '';
  const wsShouldTruncate = wsFullDef.length > 180;
  const wsVisibleFullDef =
    wsShouldTruncate && !expandedLexiconDef ? `${wsFullDef.slice(0, 175).trimEnd()}…` : wsFullDef;

  const isEmptyState = !customInput.trim() && !hasInitialWordQuery;
  const hasStrongsMeta = Boolean(
    activeMode === 'strongs' && (displayStrongs || displayOrig || displayGloss),
  );
  const showOriginPill = Boolean(!isCustomActive && query?.sourceVerseRef);
  const showResetPill = Boolean(isCustomActive && hasInitialWordQuery);
  const showModeToggle = Boolean(canUseStrongs && canUseEnglish);
  const hasScrollContext = Boolean(
    hasStrongsMeta || showModeToggle || showOriginPill || showResetPill,
  );
  const hasUnifiedHead = Boolean(
    isEmptyState ||
      directPassage ||
      matchedBooks.length > 0 ||
      matchedManuscripts.length > 0,
  );
  const hasDistribution = Boolean(
    !directPassage && (totalCount > 0 || loading || bookCounts.length > 0),
  );

  const sheetNode = (
    <div
      className="ws-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Unified Bible and Manuscript Search"
      data-testid="unified-search-sheet"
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
        <div
          className="ws-drag-zone"
          onPointerDown={handlePointerDownHandle}
          onPointerMove={handlePointerMoveHandle}
          onPointerUp={handlePointerUpHandle}
          onPointerCancel={handlePointerUpHandle}
        >
          <div className="sheet-drag-handle" />
        </div>

        <header className="ws-pinned-header">
          <div className="ws-search-box">
            <Search size={14} className="ws-search-icon" />
            <input
              ref={inputRef}
              type="search"
              className="ws-search-input"
              data-testid="unified-search-input"
              value={customInput}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder="Search books, scrolls (1QIsaᵃ), passages, or Strong's…"
              aria-label="Search books, manuscripts, passages, or words"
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
                <X size={12} />
              </button>
            )}
            <span className="ws-trans-badge mono-meta">{translationLabel}</span>
          </div>
          <button
            type="button"
            className="ws-close-btn"
            data-testid="unified-search-close"
            onClick={() => {
              void hapticLight();
              onClose();
            }}
            aria-label="Close search"
          >
            <X size={17} />
          </button>
        </header>

        {/* Main Scroll Container: Context + Merged Entities + Filters + Verse Matches */}
        <div ref={scrollRef} className="ws-results-scroll">
          {hasScrollContext && (
            <div className="ws-scroll-context">
              <div className="ws-context-row no-scrollbar">
                {hasStrongsMeta && (
                  <div className="ws-lemma-chip">
                    {displayStrongs && (
                      <span className="ws-strongs-badge mono-meta">{displayStrongs}</span>
                    )}
                    {displayOrig && (
                      <span className={`ws-lemma-orig ${isHebrewOrAramaic ? 'ws-rtl' : ''}`}>
                        {displayOrig}
                      </span>
                    )}
                    {displayTranslit && <span className="ws-translit">{displayTranslit}</span>}
                    {displayGloss && <span className="ws-gloss">“{displayGloss}”</span>}
                  </div>
                )}

                {(lexiconEntry || (lexiconLoading && activeStrongsForLexicon)) && (
                  <button
                    type="button"
                    className={`ws-lexicon-toggle-btn ${showLexiconCard ? 'is-open' : ''}`}
                    onClick={() => {
                      void hapticSelection();
                      setShowLexiconCard((prev) => !prev);
                    }}
                    aria-expanded={showLexiconCard}
                  >
                    <BookOpen size={11} />
                    <span>Lexicon</span>
                    <ChevronDown size={12} className="ws-lexicon-chevron" />
                  </button>
                )}

                {showModeToggle && (
                  <div className="ws-mode-toggle" role="tablist" aria-label="Search mode">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeMode === 'strongs'}
                      className={`ws-mode-btn ${activeMode === 'strongs' ? 'is-active' : ''}`}
                      onClick={() => handleSwitchMode('strongs')}
                    >
                      {isHebrewOrAramaic ? 'Heb' : 'Grk'}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeMode === 'english'}
                      className={`ws-mode-btn ${activeMode === 'english' ? 'is-active' : ''}`}
                      onClick={() => handleSwitchMode('english')}
                    >
                      Eng
                    </button>
                  </div>
                )}

                {showOriginPill && query?.sourceVerseRef && (
                  <span className="ws-origin-pill mono-meta" data-testid="ws-origin-pill">
                    {/^from\b/i.test(query.sourceVerseRef)
                      ? query.sourceVerseRef
                      : `from ${query.sourceVerseRef}`}
                  </span>
                )}

                {showResetPill && (
                  <button
                    type="button"
                    className="ws-reset-pill"
                    onClick={handleResetToOriginalQuery}
                  >
                    Reset to {query?.englishWord || query?.strongs}
                  </button>
                )}
              </div>

              {showLexiconCard && (lexiconEntry || (lexiconLoading && activeStrongsForLexicon)) && (
                <div className="ws-lexicon-card" data-testid="ws-lexicon-card">
                  {lexiconEntry ? (
                    <>
                      <div className="ws-lexicon-top">
                        <span className="ws-lexicon-meta">
                          <BookOpen size={11} />
                          <span>{lexiconEntry.language} Lexicon</span>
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
            </div>
          )}

          {/* Unified Quick-Start, Passage Jump & Merged Books + Ancient Sources Row */}
          {hasUnifiedHead && (
            <div className="ws-unified-sections">
              {isEmptyState && (
                <div className="ws-quick-start-row no-scrollbar">
                  {QUICK_START_CHIPS.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className="ws-quick-chip"
                      onClick={() => {
                        void hapticSelection();
                        if (chip.kind === 'passage' && chip.bookId && chip.chapter) {
                          onJumpToVerse(chip.bookId, chip.chapter, chip.verse ?? 1);
                        } else if (chip.kind === 'manuscript' && chip.manuscriptId) {
                          onSelectManuscript?.(chip.manuscriptId);
                        } else if (chip.kind === 'strongs' && chip.strongs) {
                          handleInputChange(chip.strongs);
                          setDebouncedInput(chip.strongs);
                        }
                      }}
                    >
                      <span>{chip.label}</span>
                      <span className="ws-quick-chip-tag">{chip.tag}</span>
                    </button>
                  ))}
                </div>
              )}

              {directPassage && (
                <button
                  type="button"
                  className="ws-passage-jump-btn"
                  data-testid="ws-passage-jump-btn"
                  onClick={() => {
                    void hapticMedium();
                    onJumpToVerse(
                      directPassage.book.id,
                      directPassage.chapter,
                      directPassage.verse ?? 1,
                    );
                  }}
                >
                  <span>Open {directPassage.label}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              )}

              {(matchedBooks.length > 0 || matchedManuscripts.length > 0) && (
                <div
                  className="ws-entity-strip no-scrollbar"
                  aria-label="Matching books and ancient sources"
                >
                  {matchedBooks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className="ws-entity-chip"
                      data-testid={`ws-book-match-${b.id}`}
                      onClick={() => {
                        void hapticSelection();
                        if (onSelectBook) {
                          onSelectBook(b.id);
                        } else {
                          onJumpToVerse(b.id, 1, 1);
                        }
                      }}
                    >
                      <BookOpen size={12} aria-hidden="true" />
                      <span>{b.name}</span>
                      <span className="ws-entity-sub">{b.oldestSourceDateDisplay}</span>
                    </button>
                  ))}
                  {matchedManuscripts.map((ms) => (
                    <button
                      key={ms.id}
                      type="button"
                      className="ws-entity-chip"
                      data-testid={`ws-ms-match-${ms.id}`}
                      onClick={() => {
                        void hapticSelection();
                        onSelectManuscript?.(ms.id);
                      }}
                    >
                      <span
                        className="ws-entity-dot"
                        style={{ backgroundColor: ms.color }}
                        aria-hidden="true"
                      />
                      <ScrollText size={12} aria-hidden="true" />
                      <span>{ms.label}</span>
                      <span className="ws-entity-sub">{ms.sublabel}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Word Concordance Summary & Book Distribution */}
          {hasDistribution && (
            <section className="ws-distribution">
              <div className="ws-summary-bar no-scrollbar">
                <div className="ws-summary-text">
                  {loading ? (
                    <span>Searching…</span>
                  ) : totalCount > 0 ? (
                    <>
                      <strong>
                        {isTruncated
                          ? `400/${totalCount.toLocaleString()}`
                          : totalCount.toLocaleString()}
                      </strong>{' '}
                      {totalCount === 1 ? 'verse' : 'verses'}
                      {activeMode === 'strongs' && occurrenceCount > totalCount && (
                        <span className="ws-occur-note">
                          {' '}
                          ({occurrenceCount.toLocaleString()})
                        </span>
                      )}{' '}
                      · <strong>{bookCounts.length}</strong>{' '}
                      {bookCounts.length === 1 ? 'bk' : 'bks'}
                    </>
                  ) : null}
                </div>

                {bookCounts.length > 0 && (
                  <div className="ws-summary-controls">
                    <div className="ws-testament-row" role="group" aria-label="Testament filter">
                      <button
                        type="button"
                        className={`ws-filter-chip ${testamentFilter === 'all' ? 'is-active' : ''}`}
                        onClick={() => {
                          void hapticSelection();
                          setTestamentFilter('all');
                          setBookFilter(null);
                        }}
                      >
                        All {otCount + ntCount}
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
                          OT {otCount}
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
                          NT {ntCount}
                        </button>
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
                        {bookSort === 'freq' ? 'By Freq' : 'Canon'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {bookCounts.length > 0 && (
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
              )}
            </section>
          )}

          {error && (
            <div className="ws-empty-card">
              <p className="ws-empty-title">Unable to load concordance</p>
              <p className="ws-empty-sub">{error}</p>
            </div>
          )}

          {loading && !directPassage && (
            <div className="ws-skeleton-list" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="ws-skeleton-card" />
              ))}
            </div>
          )}

          {!loading &&
            !error &&
            !directPassage &&
            results.length === 0 &&
            matchedBooks.length === 0 &&
            matchedManuscripts.length === 0 && (
              <div className="ws-empty-card">
                <BookOpen size={22} className="ws-empty-icon" />
                <p className="ws-empty-title">
                  {effectiveQuery?.englishWord || effectiveQuery?.strongs
                    ? `No results found for "${
                        effectiveQuery.englishWord || effectiveQuery.strongs
                      }"`
                    : 'Search books, scrolls, passages, or words'}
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
                    Try a book (<em>Isaiah</em>), scroll (<em>1QIsaᵃ</em>), passage (
                    <em>Isa 53:11</em>), English word (<em>grace</em>), or Strong’s ID (
                    <em>G3056</em>, <em>H216</em>).
                  </p>
                )}
              </div>
            )}

          {!loading && !error && !directPassage && results.length > 0 && (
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
                          <span className={isHebrewOrAramaic ? 'ws-rtl' : undefined}>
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

  return createPortal(sheetNode, getModalPortalRoot());
};

export default WordSearchSheet;
