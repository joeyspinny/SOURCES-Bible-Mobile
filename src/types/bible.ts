export type ManuscriptTradition =
  | 'pre_dss_hebrew'
  | 'dead_sea_scrolls'
  | 'masoretic'
  | 'septuagint'
  | 'samaritan_pentateuch'
  | 'syriac_peshitta'
  | 'latin_vulgate'
  | 'ancient_versions'
  | 'nt_papyri'
  | 'alexandrian_uncials'
  | 'byzantine_western';

export type Testament = 'OT' | 'NT';

export type BookCategory =
  | 'Pentateuch'
  | 'Historical'
  | 'Wisdom & Poetry'
  | 'Major Prophets'
  | 'Minor Prophets'
  | 'Gospels'
  | 'Acts'
  | 'Pauline Epistles'
  | 'General Epistles'
  | 'Apocalyptic';

export interface ManuscriptCoverage {
  /** Canonical lowercase slug matching BookAnalysis.id (e.g., "genesis", "1-samuel", "song-of-solomon") */
  bookId: string;
  /** 1-based chapter numbers preserved in this manuscript */
  chapters: number[];
  /** Human-readable chapter:verse ranges preserved */
  verseRanges: string[];
  completeness: 'complete' | 'substantial' | 'fragmentary';
  /** Iconic verses preserved in this witness, e.g. ["Isa 53:11", "Isa 7:14"] */
  sampleVerses: string[];
}

export interface Manuscript {
  id: string;
  name: string;
  siglum: string;
  tradition: ManuscriptTradition;
  language: string;
  script: string;
  /** Negative for BCE, positive for CE */
  dateMinYear: number;
  dateMaxYear: number;
  dateMidYear: number;
  dateDisplay: string;
  /** Age in years relative to 2026 CE (accounting for no year 0) */
  ageYears2026: number;
  repository: string;
  discoveryLocation: string;
  sourceUrl: string;
  /** Local path under public/, e.g. "/images/manuscripts/1qisaa.jpg", or null if unavailable */
  imagePath: string | null;
  imageCredit: string;
  summary: string;
  significance: string;
  coverage: ManuscriptCoverage[];
}

export interface SourceBreakdownItem {
  key: string;
  label: string;
  tradition: ManuscriptTradition | 'editorial_assumption';
  /** Percentage of ESV translation basis (all items per book sum to 100) */
  percentage: number;
  notes?: string;
}

export interface WitnessCoverageItem {
  key: string;
  label: string;
  tradition: ManuscriptTradition;
  /** Percentage of book chapters/verses attested by this witness family (0-100, independent per tradition) */
  percentage: number;
  description?: string;
}

export interface LanguagePercentage {
  language: string;
  /** Percentage of source text in this language (all items per book sum to 100) */
  percentage: number;
  notes?: string;
}

export interface ChapterOldestSource {
  chapter: number;
  oldestManuscriptId: string;
  oldestManuscriptSiglum: string;
  oldestManuscriptName: string;
  tradition: ManuscriptTradition;
  dateDisplay: string;
  ageYears2026: number;
  witnessCount: number;
  witnessManuscriptIds: string[];
  hasTextualVariantNote: boolean;
  note?: string;
}

export interface FlowNode {
  id: string;
  /** 1: Original Scrolls/Fragments, 2: Critical Editions & Assumptions, 3: Translation Lineage, 4: ESV Text */
  stage: 1 | 2 | 3 | 4;
  label: string;
  sublabel?: string;
  tradition?: ManuscriptTradition | 'editorial_assumption' | 'translation';
  manuscriptId?: string;
  weight: number;
  isAssumption?: boolean;
  detail?: string;
}

export interface FlowLink {
  source: string;
  target: string;
  value: number;
  label?: string;
  isAssumption?: boolean;
}

export interface BookFlowDiagramData {
  nodes: FlowNode[];
  links: FlowLink[];
}

export interface TextualAssumptionsSummary {
  totalVariantNotesEstimate: number;
  assumptionLevel: 'Low' | 'Moderate' | 'Notable';
  summary: string;
  keyExamples: string[];
}

export interface BookAnalysis {
  id: string;
  order: number;
  name: string;
  abbreviation: string;
  testament: Testament;
  category: BookCategory;
  chapterCount: number;
  verseCount: number;
  sourcePercentages: SourceBreakdownItem[];
  witnessCoveragePercentages: WitnessCoverageItem[];
  languages: LanguagePercentage[];
  oldestSourceAgeYears: number;
  oldestSourceManuscriptId: string;
  oldestSourceDateDisplay: string;
  averageOldestSourceAgeYears: number;
  medianOldestSourceAgeYears: number;
  chapterOldestAges: ChapterOldestSource[];
  manuscriptIds: string[];
  flowDiagram: BookFlowDiagramData;
  textualAssumptionsSummary: TextualAssumptionsSummary;
  spotlightVerseIds: string[];
}

export interface VerseScrollWitness {
  manuscriptId: string | null;
  label: string;
  siglum: string;
  tradition: ManuscriptTradition;
  dateDisplay: string;
  ageYears2026: number;
  originalLanguage: string;
  readingOriginal: string;
  readingEnglish: string;
  status: 'supports_esv' | 'variant' | 'lacuna' | 'absent';
  notes: string;
}

export interface VerseConsolidatedStage {
  edition: string;
  textualBasis: string;
  assumptionsRequired: string[];
  scholarlyRationale: string;
}

export interface VerseTranslationStep {
  version: string;
  year: number;
  rendering: string;
  textualChoiceNote: string;
}

export interface VerseProvenance {
  id: string;
  bookId: string;
  chapter: number;
  verse: number;
  verseEnd?: number;
  reference: string;
  esvText: string;
  esvFootnotes: string[];
  hasTextualAssumption: boolean;
  assumptionSummary: string | null;
  confidenceLevel: 'high' | 'moderate' | 'disputed' | 'conjectural';
  originalScrolls: VerseScrollWitness[];
  consolidatedSolution: VerseConsolidatedStage;
  translationEfforts: VerseTranslationStep[];
  esvResult: {
    edition: string;
    renderingNote: string;
    footnoteExplanation: string;
  };
}

export interface ExistingEffort {
  id: string;
  name: string;
  organization: string;
  url: string;
  focus: string;
  howWeBuildOnIt: string;
  licenseOrAccess: string;
}

export interface DatasetMetadata {
  generatedAt: string;
  referenceYear: number;
  ageFormulaDescription: string;
  methodologyNotes: string[];
  totalBooks: number;
  totalChapters: number;
  totalVerses: number;
  totalManuscripts: number;
  totalSpotlightVerses: number;
}

export interface BibleDataset {
  metadata: DatasetMetadata;
  manuscripts: Manuscript[];
  books: BookAnalysis[];
  verseProvenances: VerseProvenance[];
  existingEfforts: ExistingEffort[];
}

export type AppViewMode = 'atlas' | 'table' | 'manuscripts';
