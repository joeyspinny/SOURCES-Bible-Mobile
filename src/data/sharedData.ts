import rawDataset from './bibleDataset.json';
import type {
  BibleDataset,
  BookAnalysis,
  DatasetMetadata,
  ExistingEffort,
  Manuscript,
  VerseProvenance,
} from '../types/bible';

export {
  CATEGORY_ORDER,
  TRADITION_GUIDES,
  TRADITION_META,
  formatAgeYears,
  getTraditionColor,
  getTraditionLabel,
} from '../constants/traditions';
export type { TraditionDisplayMeta, TraditionGuide } from '../constants/traditions';

export {
  EXACT_FOLIO_HIGHLIGHTS,
  REPRESENTATIVE_SCRIPT_SPECIMENS,
  getExactFolioHighlightsForVerse,
  getSpecimenForManuscript,
} from './scrollHighlights';
export type {
  ExactFolioHighlight,
  RepresentativeScriptSpecimen,
  ScrollHighlightBox,
  ScrollWordRegion,
} from './scrollHighlights';

export const bibleDataset = rawDataset as unknown as BibleDataset;

export const DATASET_METADATA: DatasetMetadata = bibleDataset.metadata;
export const ALL_BOOKS: BookAnalysis[] = [...bibleDataset.books].sort(
  (a, b) => a.order - b.order
);
export const ALL_MANUSCRIPTS: Manuscript[] = bibleDataset.manuscripts;
export const VERSE_PROVENANCES: VerseProvenance[] = bibleDataset.verseProvenances;
export const EXISTING_EFFORTS: ExistingEffort[] = bibleDataset.existingEfforts;

export const BOOKS_BY_ID: Map<string, BookAnalysis> = new Map(
  ALL_BOOKS.map((book) => [book.id, book])
);

export const MANUSCRIPTS_BY_ID: Map<string, Manuscript> = new Map(
  ALL_MANUSCRIPTS.map((ms) => [ms.id, ms])
);

export const VERSE_PROVENANCES_BY_KEY: Map<string, VerseProvenance> = new Map();
for (const vp of VERSE_PROVENANCES) {
  const startV = vp.verse;
  const endV = vp.verseEnd ?? vp.verse;
  for (let v = startV; v <= endV; v += 1) {
    VERSE_PROVENANCES_BY_KEY.set(`${vp.bookId}:${vp.chapter}:${v}`, vp);
  }
}

export function getBookById(bookId: string | null | undefined): BookAnalysis | null {
  if (!bookId) return null;
  return BOOKS_BY_ID.get(bookId) ?? null;
}

export function getManuscriptById(manuscriptId: string | null | undefined): Manuscript | null {
  if (!manuscriptId) return null;
  return MANUSCRIPTS_BY_ID.get(manuscriptId) ?? null;
}

export function getVerseProvenance(
  bookId: string,
  chapter: number,
  verse: number
): VerseProvenance | null {
  return VERSE_PROVENANCES_BY_KEY.get(`${bookId}:${chapter}:${verse}`) ?? null;
}
