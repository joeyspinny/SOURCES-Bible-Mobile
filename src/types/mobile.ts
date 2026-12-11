import type { BookAnalysis, Manuscript, ManuscriptTradition } from './bible';

export type CosmicStage = 'bible' | 'exploded' | 'overview' | 'scroll';

export type ScrollMode = 'overview' | 'read';

export type NavDestination = 'explore' | 'sources' | 'story';

export interface TendrilSpec {
  id: string;
  manuscriptId: string;
  label: string;
  siglum: string;
  tradition: ManuscriptTradition;
  ageYears: number;
  dateDisplay: string;
  color: string;
  weight: number;
}

export interface WordSearchQuery {
  englishWord?: string;
  originalWord?: string;
  transliteration?: string;
  gloss?: string;
  strongs?: string;
  sourceVerseRef?: string;
}

/**
 * Pure age-graded light spectrum for manuscript tendrils:
 * - >= 2200 yrs: Molten Gold (#F6C85F) — Pre-Qumran & earliest Dead Sea Scrolls
 * - >= 1950 yrs: Solar Amber (#EC944A) — Classical Qumran & earliest LXX
 * - >= 1750 yrs: Ancient Rose-Copper (#DC6E7C) — 2nd–3rd c. NT Papyri
 * - >= 1600 yrs: Sapphire Starlight (#5EC2E6) — 4th c. Great Uncial Codices
 * - <  1600 yrs: Silver-Indigo (#93A8D6) — Early Versions & Masoretic Codices
 */
export function getTendrilColorForAge(ageYears: number): string {
  if (ageYears >= 2200) return '#F6C85F';
  if (ageYears >= 1950) return '#EC944A';
  if (ageYears >= 1750) return '#DC6E7C';
  if (ageYears >= 1600) return '#5EC2E6';
  return '#93A8D6';
}

export function getTendrilAgeTierLabel(ageYears: number): string {
  if (ageYears >= 2200) return '2,200+ yrs · Primordial Gold';
  if (ageYears >= 1950) return '1,950+ yrs · Solar Amber';
  if (ageYears >= 1750) return '1,750+ yrs · Rose-Copper';
  if (ageYears >= 1600) return '1,600+ yrs · Sapphire Starlight';
  return '<1,600 yrs · Silver-Indigo';
}

/**
 * Builds authentic age-graded light tendrils reflecting the real ancient
 * manuscripts witnessing the selected book and chapter.
 */
export function buildVerseTendrils(
  book: BookAnalysis,
  chapter: number,
  manuscripts: Manuscript[],
  manuscriptsById: Map<string, Manuscript>
): TendrilSpec[] {
  const chapterMeta = book.chapterOldestAges?.find((c) => c.chapter === chapter);

  // Collect authentic witness IDs from chapter metadata first, then book-level witnesses
  const orderedIds: string[] = [];
  const seen = new Set<string>();

  const pushId = (id: string | undefined | null) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    orderedIds.push(id);
  };

  if (chapterMeta?.oldestManuscriptId) {
    pushId(chapterMeta.oldestManuscriptId);
  }
  if (chapterMeta?.witnessManuscriptIds) {
    for (const id of chapterMeta.witnessManuscriptIds) {
      pushId(id);
    }
  }
  if (orderedIds.length === 0 && book.manuscriptIds) {
    for (const id of book.manuscriptIds) {
      pushId(id);
    }
  }

  // Resolve manuscript objects, falling back to linear search if map was partial
  const resolved: Manuscript[] = [];
  for (const id of orderedIds) {
    const ms = manuscriptsById.get(id) ?? manuscripts.find((m) => m.id === id);
    if (ms) resolved.push(ms);
  }

  // Secondary fallback: scan manuscripts covering this book & chapter
  if (resolved.length === 0) {
    for (const ms of manuscripts) {
      const cov = ms.coverage.find((c) => c.bookId === book.id);
      if (cov && (cov.chapters.length === 0 || cov.chapters.includes(chapter))) {
        resolved.push(ms);
      }
    }
  }

  // Sort oldest-first so primordial gold & solar amber witnesses shine prominently
  resolved.sort((a, b) => b.ageYears2026 - a.ageYears2026);

  // Lookup tradition weight from book.sourcePercentages to give realistic visual thickness
  const traditionWeightMap = new Map<string, number>();
  for (const sp of book.sourcePercentages ?? []) {
    traditionWeightMap.set(
      sp.tradition,
      Math.max(traditionWeightMap.get(sp.tradition) ?? 0, sp.percentage)
    );
  }

  const maxAge = resolved[0]?.ageYears2026 || 2200;

  return resolved.map((ms, idx) => {
    const traditionPct = traditionWeightMap.get(ms.tradition) ?? 15;
    const ageFactor = Math.min(1, Math.max(0.25, ms.ageYears2026 / Math.max(maxAge, 1000)));
    const isChapterOldest = chapterMeta?.oldestManuscriptId === ms.id || idx === 0;
    const rawWeight =
      0.34 +
      ageFactor * 0.34 +
      Math.min(0.24, (traditionPct / 100) * 0.28) +
      (isChapterOldest ? 0.12 : 0);
    const weight = Number(Math.min(1, Math.max(0.32, rawWeight)).toFixed(3));

    return {
      id: `${book.id}-ch${chapter}-${ms.id}`,
      manuscriptId: ms.id,
      label: ms.name,
      siglum: ms.siglum,
      tradition: ms.tradition,
      ageYears: ms.ageYears2026,
      dateDisplay: ms.dateDisplay,
      color: getTendrilColorForAge(ms.ageYears2026),
      weight,
    };
  });
}
