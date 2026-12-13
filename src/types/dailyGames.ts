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

export interface UnifiedScrollJourney {
  book: string;
  bookId: string;
  chapterRef: string;
  manuscriptShort: string;
  yearLabel: string;
}

export interface UnifiedStripCrop {
  imageUrl: string;
  width: number;
  height: number;
  box: NormalizedBox;
}

export interface UnifiedHuntItem {
  id: string;
  huntLabel: string;
  reference: string;
  fullVerseEn: string;
  highlightTargetEn: string;
  targetOriginal: string;
  targetDisplay: string;
  transliteration: string;
  gloss: string;
  manuscriptTitle: string;
  dateLabel: string;
  provenance: string;
  scholarlyNote: string;
  scrollJourney: UnifiedScrollJourney;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  bbox: NormalizedBox;
  bboxPx?: { x: number; y: number; w: number; h: number };
  targetBoxSize: { w: number; h: number };
  hintBand: { yMin: number; yMax: number };
  stripCrop?: UnifiedStripCrop;
}

export interface UnifiedAct2Segment {
  text: string;
  role?: 'root' | 'affix' | 'shared' | 'mismatch';
  isRoot?: boolean;
}

export interface UnifiedAct2Candidate {
  id: string;
  script: string;
  ref: string;
  segments: UnifiedAct2Segment[];
  translit: string;
  gloss: string;
  isSibling: boolean;
  falseRoot?: string;
  why: string;
}

export interface UnifiedAct2ModeC {
  mode: 'modeC';
  title: string;
  howToPlay: string;
  skeletonLetters: string[];
  rootLabel: string;
  anchor: {
    ref: string;
    originalForm: string;
    translit: string;
    gloss: string;
    manuscript: string;
    date: string;
    stripCrop: UnifiedStripCrop;
  };
  candidates: UnifiedAct2Candidate[];
  revealInsight: string;
}

export interface UnifiedAct2Slot {
  id: string;
  ref: string;
  originalForm: string;
  translit: string;
  morphHint?: string;
  textBefore: string;
  textAfter: string;
  correctTileId: string;
  manuscript?: string;
  date?: string;
}

export interface UnifiedAct2Tile {
  id: string;
  label: string;
  isDecoy: boolean;
  decoyExplain?: string;
}

export interface UnifiedAct2ModeB {
  mode: 'modeB';
  title: string;
  howToPlay: string;
  slots: UnifiedAct2Slot[];
  tiles: UnifiedAct2Tile[];
  revealInsight: string;
}

export interface UnifiedAct3Option {
  id: string;
  label: string;
  isCorrect: boolean;
}

export interface UnifiedAct3Data {
  prompt: string;
  howToPlay: string;
  recapChips?: string[];
  options: UnifiedAct3Option[];
  rootLabel: string;
  insight: string;
}

export interface UnifiedConcordanceData {
  strongs: string;
  testament: 'OT' | 'NT';
  totalOccurrences: number;
  englishQuery?: string;
  buckets: RootBranchConcordanceBucket[];
  entries: RootBranchConcordanceEntry[];
}

export interface UnifiedDailyRun {
  id: string;
  runNumber: number;
  title: string;
  word: string;
  phonetic: string;
  speechText: string;
  language: string;
  dir: 'rtl' | 'ltr';
  strongs: string;
  rootSkeleton: string;
  rootLetters: Array<{ glyph: string; name: string } | string>;
  totalOccurrences: number;
  act2Mode: 'modeC' | 'modeB';
  hunts: {
    anchor: UnifiedHuntItem;
    varA: UnifiedHuntItem;
    varB: UnifiedHuntItem;
  };
  act2: UnifiedAct2ModeC | UnifiedAct2ModeB;
  act3: UnifiedAct3Data;
  concordance: UnifiedConcordanceData;
}

export interface DailyFlightSpec {
  active: boolean;
  flightKey: string;
  fromBookId: string | null;
  toBookId: string;
  actBadge: string;
  fromTitle: string;
  fromSubtitle: string;
  toTitle: string;
  toSubtitle: string;
  targetGloss?: string;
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
  unifiedRuns?: UnifiedDailyRun[];
}

export interface DailyPuzzleManifest {
  schemaVersion: string;
  generatedAt: string;
  startDate: string;
  dates: string[];
}

export type PlaytestModeId = 'scroll-seek' | 'daily-run' | 'witness';

export type DailyGameId =
  | 'campaign'
  | 'expedition'
  | 'daily-run'
  | 'scroll-seek'
  | 'witness'
  | 'vote'
  | 'root-and-branch';

export type GameVoteChoice = 'scroll-seek' | 'hybrid-journey' | 'community-witness';

export interface ChallengeContext {
  game: DailyGameId;
  day: string;
  campaignSlug?: string;
  runNumber?: number;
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

export interface GameVotePayload {
  choice: GameVoteChoice;
  voterUid?: string;
  voterName?: string;
  comment?: string;
  modesCompleted?: Partial<Record<PlaytestModeId, boolean>> | string[];
  metrics?: Record<string, unknown>;
  pageUrl?: string;
  dryRun?: boolean;
}

export interface GameVoteTallies {
  ok: boolean;
  total: number;
  counts: {
    'scroll-seek': number;
    'hybrid-journey': number;
    'community-witness': number;
  };
  voteId?: string;
  choice?: GameVoteChoice;
  updated?: boolean;
  emailSent?: boolean;
  persisted?: 'd1' | 'local';
  recent?: Array<{
    id: string;
    choice: GameVoteChoice;
    voterName?: string | null;
    comment?: string | null;
    createdAt: string;
  }>;
}

export interface WitnessConsensusPayload {
  itemId: string;
  voterUid?: string;
  status: 'placed' | 'illegible';
  box: NormalizedBox | null;
  truthBox?: NormalizedBox;
}

export interface WitnessConsensusResponse {
  ok: boolean;
  itemId: string;
  status: 'placed' | 'illegible';
  consensusReached: boolean;
  agreedCount: number;
  totalWitnesses: number;
  consensusPoints: number;
  iouWithCluster?: number;
  priorBoxes: NormalizedBox[];
  persisted?: 'd1' | 'local';
}

export interface PlaytestModeMeta {
  completed: boolean;
  score?: number;
  consensusPoints?: number;
  wordsMapped?: number;
  elapsedSec?: number;
  completedAt?: string;
}

export interface PlaytestProgress {
  modes: Record<PlaytestModeId, PlaytestModeMeta>;
  completedCount: number;
  votedChoice: GameVoteChoice | null;
}

