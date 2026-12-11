export interface NormalizedBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScrollSeekItem {
  id: string;
  order: number | 'bonus';
  isBonus: boolean;
  corpus: string;
  manuscriptTitle: string;
  dateLabel: string;
  provenance: string;
  license: string;
  wikimediaUrl?: string;
  reference: string;
  language: 'Hebrew' | 'Greek';
  testament: 'OT' | 'NT';
  strongs?: string;
  fullVerseEn: string;
  highlightTargetEn: string;
  targetOriginal: string;
  targetDisplay: string;
  targetLexical: string;
  transliteration: string;
  gloss: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  bbox: NormalizedBox;
  targetBoxSize: { w: number; h: number };
  hintBand: { yMin: number; yMax: number };
  scholarlyNote: string;
}

export interface ScrollSeekPuzzle {
  id: string;
  dayLabel: string;
  items: ScrollSeekItem[];
}

export interface ManuscriptCropRef {
  imageUrl: string;
  width: number;
  height: number;
  box: NormalizedBox;
  manuscript?: string;
  date?: string;
  verseRef?: string;
  originalForm?: string;
  translit?: string;
}

export interface RootBranchAnchor {
  id: string;
  ref: string;
  textBefore: string;
  targetWord: string;
  textAfter: string;
  branchMeaning: string;
  branchNote: string;
  manuscript: string;
  manuscriptDate: string;
  provenance: string;
  centerpiece: ManuscriptCropRef;
  proofCrop: ManuscriptCropRef;
}

export interface RootBranchChoice {
  id: string;
  ref: string;
  textBefore: string;
  targetWord: string;
  textAfter: string;
  isImpostor: boolean;
  branchMeaning?: string;
  branchNote?: string;
  manuscript?: string;
  manuscriptDate?: string;
  provenance: string;
  proofCrop?: ManuscriptCropRef;
  impostorWord?: string;
  impostorTranslit?: string;
  impostorExplain?: string;
}

export interface RootBranchStep2Option {
  id: string;
  label: string;
  isCorrect: boolean;
}

export interface RootBranchConcordanceBucket {
  id: string;
  label: string;
  count: number;
}

export interface RootBranchConcordanceEntry {
  ref: string;
  bucketId: string;
  textBefore: string;
  targetWord: string;
  textAfter: string;
  manuscriptForm: string;
  translit: string;
  manuscriptTag: string;
  senseTag: string;
}

export interface RootBranchPuzzle {
  id: number;
  dayLabel: string;
  language: string;
  dir: 'rtl' | 'ltr';
  word: string;
  phonetic: string;
  speechText: string;
  strongs: string;
  testament: 'OT' | 'NT';
  totalOccurrences: number;
  englishQuery: string;
  prompt: string;
  hint: string;
  anchor: RootBranchAnchor;
  choices: RootBranchChoice[];
  step2: {
    prompt: string;
    options: RootBranchStep2Option[];
  };
  reveal: {
    rootLabel: string;
    insight: string;
  };
  concordance: {
    strongs: string;
    testament: 'OT' | 'NT';
    totalOccurrences: number;
    buckets: RootBranchConcordanceBucket[];
    entries: RootBranchConcordanceEntry[];
  };
}

export interface DailyPuzzleBundle {
  schemaVersion: string;
  date: string;
  generatedAt: string;
  validation: {
    geminiChecked: boolean;
    method: 'gemini' | 'deterministic-fallback';
    checksPassed: boolean;
    notes: string;
  };
  scrollSeek: ScrollSeekPuzzle;
  rootAndBranch: {
    featuredDayIndex: number;
    puzzles: RootBranchPuzzle[];
  };
}

export interface DailyPuzzleManifest {
  schemaVersion: string;
  generatedAt: string;
  startDate: string;
  dates: string[];
}

export type DailyGameId = 'scroll-seek' | 'root-and-branch';

export interface ChallengeContext {
  game: DailyGameId;
  day: string;
  challengeScore?: number;
  challengeStreak?: number;
}

export interface WitnessSubmissionPayload {
  day: string;
  itemId: string;
  box: { cx: number; cy: number; w: number; h: number } | null;
  status: 'placed' | 'flagged';
  accuracyPts: number;
}

export interface WitnessSubmissionResult {
  ok: boolean;
  consensusCount: number;
  persisted: 'kv' | 'd1' | 'stateless' | 'local';
  message: string;
}
