import { useEffect, useState } from 'react';

export interface FolioEntry {
  folio: string;
  imagePath: string;
  startChapter: number;
  startVerse: number;
  endChapter: number;
  endVerse: number;
  columns: number;
  verseCount?: number;
  pageStartOffset?: number;
  pageEndOffset?: number;
  hebrewRange?: string;
  note?: string;
}

export interface FolioSourceMeta {
  manuscriptId: string;
  name: string;
  siglum?: string;
  dateDisplay: string;
  ageYears2026?: number;
  language: string;
  imageCredit: string;
}

export interface FolioIndexData {
  otSource: FolioSourceMeta;
  folios: Record<string, FolioEntry[]>;
  ntSource?: FolioSourceMeta;
  ntFolios?: Record<string, FolioEntry[]>;
}

export interface FolioEstimatedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ResolvedVerseFolio {
  folio: string;
  imagePath: string;
  manuscriptId: string;
  manuscriptName: string;
  siglum?: string;
  dateDisplay: string;
  ageYears2026?: number;
  language: string;
  columns: number;
  columnIndex: number;
  columnLabel: string;
  estimatedBox: FolioEstimatedBox;
  verseRangeLabel: string;
  imageCredit: string;
  note?: string;
}

function getFolioIndexUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}bible-text/folio-index.json`;
}

let folioIndexCache: FolioIndexData | null = null;
let folioIndexInFlight: Promise<FolioIndexData> | null = null;

async function fetchFolioIndex(): Promise<FolioIndexData> {
  if (folioIndexCache) return folioIndexCache;
  if (folioIndexInFlight) return folioIndexInFlight;

  const url = getFolioIndexUrl();
  folioIndexInFlight = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load folio index (${res.status})`);
      }
      const data = (await res.json()) as FolioIndexData;
      folioIndexCache = data;
      return data;
    })
    .finally(() => {
      folioIndexInFlight = null;
    });

  return folioIndexInFlight;
}

export function useFolioIndex(): {
  index: FolioIndexData | null;
  loading: boolean;
  error: string | null;
} {
  const [index, setIndex] = useState<FolioIndexData | null>(() => folioIndexCache);
  const [loading, setLoading] = useState<boolean>(() => folioIndexCache === null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (folioIndexCache) {
      setIndex(folioIndexCache);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchFolioIndex()
      .then((data) => {
        if (!cancelled) {
          setIndex(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load folio index');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { index, loading, error };
}

function toVerseOrderKey(chapter: number, verse: number): number {
  return chapter * 1000 + verse;
}

function findMatchingFolioEntry(
  entries: FolioEntry[] | undefined,
  chapter: number,
  verse: number,
): FolioEntry | null {
  if (!entries || entries.length === 0) return null;

  const target = toVerseOrderKey(chapter, verse);

  const exact = entries.find((entry) => {
    const start = toVerseOrderKey(entry.startChapter, entry.startVerse);
    const end = toVerseOrderKey(entry.endChapter, entry.endVerse);
    return target >= start && target <= end;
  });
  if (exact) return exact;

  // Fallback for slight versification boundary differences (e.g., MT vs English numbering)
  let bestPreceding: FolioEntry | null = null;
  for (const entry of entries) {
    const start = toVerseOrderKey(entry.startChapter, entry.startVerse);
    if (start <= target) {
      bestPreceding = entry;
    } else {
      break;
    }
  }
  return bestPreceding ?? entries[0];
}

function computeProgressInFolio(
  entry: FolioEntry,
  chapter: number,
  verse: number,
): number {
  let localProgress: number;

  if (entry.startChapter === entry.endChapter) {
    const totalVerses = Math.max(1, entry.endVerse - entry.startVerse + 1);
    const offset = Math.max(0, Math.min(totalVerses - 1, verse - entry.startVerse));
    localProgress = totalVerses <= 1 ? 0 : offset / totalVerses;
  } else {
    const estChapterLength = Math.max(25, entry.startVerse + 2);
    const totalSpan = Math.max(
      1,
      (entry.endChapter - entry.startChapter) * estChapterLength +
        (entry.endVerse - entry.startVerse) +
        1,
    );
    const offset = Math.max(
      0,
      (chapter - entry.startChapter) * estChapterLength + (verse - entry.startVerse),
    );
    localProgress = Math.max(0, Math.min(0.98, offset / totalSpan));
  }

  const startOff =
    typeof entry.pageStartOffset === 'number' && Number.isFinite(entry.pageStartOffset)
      ? Math.max(0, Math.min(0.98, entry.pageStartOffset))
      : 0;
  const endOff =
    typeof entry.pageEndOffset === 'number' && Number.isFinite(entry.pageEndOffset)
      ? Math.max(startOff + 0.01, Math.min(1, entry.pageEndOffset))
      : 1;

  return Math.max(0, Math.min(0.98, startOff + localProgress * (endOff - startOff)));
}

function formatVerseRangeLabel(entry: FolioEntry): string {
  if (entry.startChapter === entry.endChapter) {
    if (entry.startVerse === entry.endVerse) {
      return `${entry.startChapter}:${entry.startVerse}`;
    }
    return `${entry.startChapter}:${entry.startVerse}–${entry.endVerse}`;
  }
  return `${entry.startChapter}:${entry.startVerse}–${entry.endChapter}:${entry.endVerse}`;
}

function resolveFolioWithDirection(
  source: FolioSourceMeta | undefined,
  entries: FolioEntry[] | undefined,
  chapter: number,
  verse: number,
  isRtl: boolean,
): ResolvedVerseFolio | null {
  if (!source || !entries || entries.length === 0) return null;

  const entry = findMatchingFolioEntry(entries, chapter, verse);
  if (!entry) return null;

  const progress = computeProgressInFolio(entry, chapter, verse);
  const colCount = entry.columns === 2 ? 2 : entry.columns === 1 ? 1 : 3;
  const scaled = progress * colCount;
  const colIndex = Math.min(colCount - 1, Math.max(0, Math.floor(scaled)));
  const colLocalY = Math.max(0, Math.min(1, scaled - colIndex));

  let x = 65;
  let width = 25;
  let columnLabel = 'Right column';

  if (colCount === 3) {
    if (isRtl) {
      // Hebrew reads right-to-left: col 0 = right, col 1 = center, col 2 = left
      if (colIndex === 0) {
        x = 65;
        width = 25;
        columnLabel = 'Right column';
      } else if (colIndex === 1) {
        x = 36;
        width = 26;
        columnLabel = 'Center column';
      } else {
        x = 8;
        width = 26;
        columnLabel = 'Left column';
      }
    } else {
      // Greek reads left-to-right: col 0 = left, col 1 = center, col 2 = right
      if (colIndex === 0) {
        x = 8;
        width = 26;
        columnLabel = 'Left column';
      } else if (colIndex === 1) {
        x = 36;
        width = 26;
        columnLabel = 'Center column';
      } else {
        x = 65;
        width = 25;
        columnLabel = 'Right column';
      }
    }
  } else if (colCount === 2) {
    if (isRtl) {
      if (colIndex === 0) {
        x = 52;
        width = 35;
        columnLabel = 'Right column';
      } else {
        x = 13;
        width = 35;
        columnLabel = 'Left column';
      }
    } else {
      if (colIndex === 0) {
        x = 13;
        width = 35;
        columnLabel = 'Left column';
      } else {
        x = 52;
        width = 35;
        columnLabel = 'Right column';
      }
    }
  } else {
    x = 14;
    width = 72;
    columnLabel = 'Main column';
  }

  const height = 14;
  const topY = 16;
  const bottomY = 62;
  const y = Math.round((topY + colLocalY * (bottomY - topY)) * 10) / 10;

  return {
    folio: entry.folio,
    imagePath: entry.imagePath,
    manuscriptId: source.manuscriptId,
    manuscriptName: source.name,
    siglum: source.siglum,
    dateDisplay: source.dateDisplay,
    ageYears2026: source.ageYears2026,
    language: source.language,
    columns: colCount,
    columnIndex: colIndex,
    columnLabel,
    estimatedBox: { x, y, width, height },
    verseRangeLabel: formatVerseRangeLabel(entry),
    imageCredit: source.imageCredit,
    note: entry.note,
  };
}

export function resolveHebrewFolioForVerse(
  index: FolioIndexData | null,
  bookId: string,
  chapter: number,
  verse: number,
): ResolvedVerseFolio | null {
  if (!index) return null;
  return resolveFolioWithDirection(
    index.otSource,
    index.folios?.[bookId],
    chapter,
    verse,
    true,
  );
}

export function resolveGreekFolioForVerse(
  index: FolioIndexData | null,
  bookId: string,
  chapter: number,
  verse: number,
): ResolvedVerseFolio | null {
  if (!index || !index.ntSource || !index.ntFolios) return null;
  return resolveFolioWithDirection(
    index.ntSource,
    index.ntFolios?.[bookId],
    chapter,
    verse,
    false,
  );
}
