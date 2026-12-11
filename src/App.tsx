import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { HelpCircle, Maximize2, RotateCw, Smartphone, Tablet } from 'lucide-react';
import type { CosmicStage, WordSearchQuery } from './types/mobile';
import type {
  ChallengeContext,
  DailyFlightSpec,
  DailyGameId,
  DailyPuzzleBundle,
} from './types/dailyGames';
import { buildVerseTendrils } from './types/mobile';
import {
  ALL_BOOKS,
  ALL_MANUSCRIPTS,
  MANUSCRIPTS_BY_ID,
  VERSE_PROVENANCES,
  getBookById,
} from './data/sharedData';
import { CosmicBibleScene } from './components/CosmicBibleScene';
import { FloatingScrollReader } from './components/FloatingScrollReader';
import { HowToUseOverlay } from './components/HowToUseOverlay';
import { IntermediarySourcesSheet } from './components/IntermediarySourcesSheet';
import { IntermediarySourceView } from './components/IntermediarySourceView';
import { IntroJourneyOverlay } from './components/IntroJourneyOverlay';
import { ReverseProvenanceSheet } from './components/ReverseProvenanceSheet';
import { FeedbackComposer } from './components/FeedbackComposer';
import { WordSearchSheet } from './components/WordSearchSheet';
import { ScrollSeekGame, type ScrollSeekCompletionPayload } from './components/ScrollSeekGame';
import { RootBranchGame, type RootBranchStreakInfo } from './components/RootBranchGame';
import { UnifiedDailyRunGame } from './components/UnifiedDailyRunGame';
import { INTRO_JOURNEY_STEPS } from './data/introJourney';
import { getIntermediarySourceById } from './data/intermediarySources';
import { hapticLight, hapticSelection } from './utils/haptics';
import { normalizeScreenRotation } from './utils/screenRotation';
import type { ScreenRotationDeg } from './utils/screenRotation';
import { telemetry } from './utils/telemetry';
import {
  buildChallengeShareUrl,
  fetchDailyPuzzle,
  getDailyGamesSummary,
  getTodayDateStr,
  parseChallengeFromUrl,
  saveRootBranchDailyResult,
  saveScrollSeekDailyResult,
  saveUnifiedDailyRunResult,
  submitWitnessBox,
} from './utils/dailyGamesApi';

type DeviceMode = 'phone' | 'tablet' | 'full';

interface IntermediaryReturnContext {
  from: 'landing_list' | 'verse' | 'journey';
  bookId?: string | null;
  chapter?: number;
  verse?: number;
  reopenProvenance?: boolean;
  selectedWord?: WordSearchQuery | null;
  journeyStep?: number;
}

const DEVICE_MODE_KEY = 'codexScroll.deviceMode';
const ROTATION_KEY = 'codexScroll.rotationDeg';
const JOURNEY_STEP_KEY = 'sources_bible_journey_step';

function isNativePlatformSafe(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function getWindowSize(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function readStoredDeviceMode(): DeviceMode {
  try {
    const val = window.localStorage.getItem(DEVICE_MODE_KEY);
    if (val === 'phone' || val === 'tablet' || val === 'full') return val;
  } catch {
    // Ignore storage read errors
  }
  return 'phone';
}

function readStoredRotationDeg(): ScreenRotationDeg {
  try {
    const val = window.localStorage.getItem(ROTATION_KEY);
    return normalizeScreenRotation(val);
  } catch {
    // Ignore storage read errors
  }
  return 0;
}

function readStoredJourneyStep(): number {
  try {
    const raw = window.localStorage.getItem(JOURNEY_STEP_KEY);
    if (raw !== null) {
      const parsed = Number.parseInt(raw, 10);
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(INTRO_JOURNEY_STEPS.length - 1, parsed));
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return 0;
}

export function App() {
  const isNative = useMemo(() => isNativePlatformSafe(), []);
  const [windowSize, setWindowSize] = useState<{ width: number; height: number }>(getWindowSize);
  const [deviceMode, setDeviceMode] = useState<DeviceMode>(readStoredDeviceMode);
  const [rotationDeg, setRotationDeg] = useState<ScreenRotationDeg>(readStoredRotationDeg);

  const isDesktopViewport = windowSize.width > 540;

  // Unified cosmic journey state
  const [stage, setStage] = useState<CosmicStage>('bible');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [chapter, setChapter] = useState<number>(1);
  const [activeVerse, setActiveVerse] = useState<number>(1);
  const [openedAtCenter, setOpenedAtCenter] = useState<boolean>(false);
  const [translationId, setTranslationId] = useState<string>('bsb');
  const [scrollZoomMode, setScrollZoomMode] = useState<'framed' | 'expanded'>('framed');
  const [provenanceOpen, setProvenanceOpen] = useState<boolean>(false);
  const [provenanceFocusWord, setProvenanceFocusWord] = useState<WordSearchQuery | null>(null);
  const [wordSearchQuery, setWordSearchQuery] = useState<WordSearchQuery | null>(null);
  const [sourcesListOpen, setSourcesListOpen] = useState<boolean>(false);
  const [activeIntermediarySourceId, setActiveIntermediarySourceId] = useState<string | null>(null);
  const [intermediaryReturnContext, setIntermediaryReturnContext] =
    useState<IntermediaryReturnContext | null>(null);
  const [journeyOpen, setJourneyOpen] = useState<boolean>(false);
  const [journeyStep, setJourneyStep] = useState<number>(readStoredJourneyStep);
  const [howToUseOpen, setHowToUseOpen] = useState<boolean>(false);

  // Daily Scripture Games state (supports challenge deep-links with zero login wall)
  const [initialChallenge] = useState<ChallengeContext | null>(() => parseChallengeFromUrl());
  const [activeDailyGame, setActiveDailyGame] = useState<DailyGameId | null>(
    () => initialChallenge?.game ?? null,
  );
  const [activeDailyChallenge, setActiveDailyChallenge] = useState<ChallengeContext | null>(
    () => initialChallenge,
  );
  const [dailyDay, setDailyDay] = useState<string>(
    () => initialChallenge?.day ?? getTodayDateStr(),
  );
  const [dailyBundle, setDailyBundle] = useState<DailyPuzzleBundle | null>(null);
  const [dailyBundleLoading, setDailyBundleLoading] = useState<boolean>(false);
  const [dailyBundleError, setDailyBundleError] = useState<string | null>(null);
  const [dailySummaryRevision, setDailySummaryRevision] = useState<number>(0);
  const [dailyFlight, setDailyFlight] = useState<DailyFlightSpec | null>(null);

  // Fetch daily puzzle bundle for active day (eagerly on mount & when day changes)
  useEffect(() => {
    let cancelled = false;
    setDailyBundleLoading(true);
    setDailyBundleError(null);
    void fetchDailyPuzzle(dailyDay)
      .then((bundle) => {
        if (cancelled) return;
        setDailyBundle(bundle);
        setDailyBundleLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setDailyBundleError(
          err instanceof Error ? err.message : 'Unable to load daily scripture puzzle.',
        );
        setDailyBundleLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dailyDay]);

  // Configure native dark status bar on iOS / Android
  useEffect(() => {
    async function configureNativeStatusBar() {
      try {
        if (!Capacitor.isNativePlatform()) return;
        if (!Capacitor.isPluginAvailable('StatusBar')) return;
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setOverlaysWebView({ overlay: true });
        if (Capacitor.getPlatform() === 'android') {
          await StatusBar.setBackgroundColor({ color: '#020308' });
        }
      } catch {
        // Safe no-op on web or unsupported environments
      }
    }
    void configureNativeStatusBar();
  }, []);

  // Track window dimensions for responsive Phone/Tablet/Full preview & rotation
  useEffect(() => {
    if (isNative || typeof window === 'undefined') return;
    const update = () => setWindowSize(getWindowSize());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [isNative]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DEVICE_MODE_KEY, deviceMode);
    } catch {
      // Ignore storage write errors
    }
  }, [deviceMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(JOURNEY_STEP_KEY, String(journeyStep));
    } catch {
      // Ignore storage write errors
    }
  }, [journeyStep]);

  useLayoutEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.screenRotation = String(rotationDeg);
    }
    try {
      window.localStorage.setItem(ROTATION_KEY, String(rotationDeg));
    } catch {
      // Ignore storage write errors
    }
  }, [rotationDeg]);

  const selectedBook = useMemo(() => getBookById(selectedBookId), [selectedBookId]);

  const tendrils = useMemo(
    () =>
      selectedBook
        ? buildVerseTendrils(selectedBook, chapter, ALL_MANUSCRIPTS, MANUSCRIPTS_BY_ID)
        : [],
    [selectedBook, chapter],
  );

  const activeIntermediarySource = useMemo(
    () => getIntermediarySourceById(activeIntermediarySourceId),
    [activeIntermediarySourceId],
  );

  const activeTelemetryScreen = useMemo(() => {
    if (activeIntermediarySourceId) return 'codex';
    if (wordSearchQuery) return 'search';
    if (activeDailyGame) return activeDailyGame;
    if (howToUseOpen) return 'howto';
    if (journeyOpen) return 'journey';
    if (sourcesListOpen && stage === 'bible') return 'codices_list';
    if (stage === 'scroll' && provenanceOpen) return 'provenance';
    if (stage === 'scroll') return 'scroll';
    if (stage === 'exploded') return 'exploded';
    return 'landing';
  }, [
    activeDailyGame,
    activeIntermediarySourceId,
    howToUseOpen,
    journeyOpen,
    provenanceOpen,
    sourcesListOpen,
    stage,
    wordSearchQuery,
  ]);

  useEffect(() => {
    telemetry.init();
    return () => telemetry.destroy();
  }, []);

  useEffect(() => {
    telemetry.setContext({
      screen: activeTelemetryScreen,
      bookId: selectedBookId,
      chapter: stage === 'scroll' ? chapter : null,
      verse: stage === 'scroll' ? activeVerse : null,
      sourceId: activeIntermediarySourceId,
      journeyStep: journeyOpen ? journeyStep + 1 : null,
    });
  }, [
    activeIntermediarySourceId,
    activeTelemetryScreen,
    activeVerse,
    chapter,
    journeyOpen,
    journeyStep,
    selectedBookId,
    stage,
  ]);

  const intermediaryReturnLabel = useMemo(() => {
    if (intermediaryReturnContext?.from === 'journey') {
      return 'Guided Journey';
    }
    if (intermediaryReturnContext?.from === 'landing_list') {
      return 'Codices';
    }
    if (intermediaryReturnContext?.from === 'verse') {
      return 'Provenance';
    }
    return '3D Bible';
  }, [intermediaryReturnContext]);

  const intermediaryDirectReturnLabel = useMemo(() => {
    if (intermediaryReturnContext?.from === 'verse') {
      const retBook = getBookById(intermediaryReturnContext.bookId ?? selectedBookId);
      const retChapter = intermediaryReturnContext.chapter ?? chapter;
      if (retBook) {
        const displayName =
          retBook.name.length > 10 || retBook.name.includes(' ')
            ? retBook.abbreviation
            : retBook.name;
        return `Read ${displayName} ${retChapter}`;
      }
      return 'Read Bible';
    }
    return 'Back to Bible';
  }, [intermediaryReturnContext, selectedBookId, chapter]);

  const handleChangeStage = useCallback((nextStage: CosmicStage) => {
    setJourneyOpen(false);
    setHowToUseOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setStage(nextStage);
    if (nextStage !== 'scroll') {
      setOpenedAtCenter(false);
      setScrollZoomMode('framed');
      setProvenanceOpen(false);
      setProvenanceFocusWord(null);
      setWordSearchQuery(null);
    }
  }, []);

  const handleSelectBook = useCallback((bookId: string | null) => {
    setSelectedBookId(bookId);
  }, []);

  const handleOpenBookScroll = useCallback((bookId: string) => {
    const targetBook = getBookById(bookId);
    if (!targetBook) return;
    const middleChapter = Math.max(1, Math.ceil((targetBook.chapterCount ?? 1) / 2));
    telemetry.trackScrollOpen(targetBook.id, middleChapter);
    setJourneyOpen(false);
    setHowToUseOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setSelectedBookId(targetBook.id);
    setChapter(middleChapter);
    setActiveVerse(1);
    setOpenedAtCenter(true);
    setScrollZoomMode('framed');
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setWordSearchQuery(null);
    setStage('scroll');
  }, []);

  const handleChangeChapter = useCallback(
    (nextChapter: number) => {
      const maxCh = selectedBook?.chapterCount ?? nextChapter;
      const clamped = Math.max(1, Math.min(maxCh, nextChapter));
      if (selectedBook) {
        telemetry.trackScrollOpen(selectedBook.id, clamped);
      }
      setChapter(clamped);
      setActiveVerse(1);
      setOpenedAtCenter(false);
      setProvenanceOpen(false);
      setProvenanceFocusWord(null);
    },
    [selectedBook],
  );

  const handleChangeTranslation = useCallback((nextTranslationId: string) => {
    setTranslationId(nextTranslationId);
  }, []);

  const handleSelectVerse = useCallback(
    (verse: number) => {
      setActiveVerse(verse);
      if (selectedBookId) {
        telemetry.trackVerseOpen(selectedBookId, chapter, verse);
      }
    },
    [chapter, selectedBookId],
  );

  const handleSwipeUpProvenance = useCallback(
    (verse: number) => {
      setActiveVerse(verse);
      setProvenanceFocusWord(null);
      setProvenanceOpen(true);
      if (selectedBookId) {
        telemetry.trackVerseOpen(selectedBookId, chapter, verse);
      }
    },
    [chapter, selectedBookId],
  );

  const handleInspectWordOnScroll = useCallback(
    (query: WordSearchQuery, verse: number) => {
      setActiveVerse(verse);
      setProvenanceFocusWord(query);
      setProvenanceOpen(true);
      if (selectedBookId) {
        telemetry.trackVerseOpen(selectedBookId, chapter, verse);
      }
    },
    [chapter, selectedBookId],
  );

  const handleClickWord = useCallback((query: WordSearchQuery) => {
    const term =
      query.englishWord ||
      query.originalWord ||
      query.transliteration ||
      query.gloss ||
      query.strongs ||
      '';
    if (term) telemetry.trackSearch(term);
    setWordSearchQuery(query);
  }, []);

  const handleCloseProvenance = useCallback(() => {
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
  }, []);

  const handleZoomOutFromProvenance = useCallback(() => {
    setScrollZoomMode('expanded');
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
  }, []);

  const handleCloseWordSearch = useCallback(() => {
    setWordSearchQuery(null);
  }, []);

  // Swipe-up / tap on Stage 0 landing dock opens Codices, Scrolls & Lexicons sheet
  const handleOpenSourcesList = useCallback(() => {
    setJourneyOpen(false);
    setHowToUseOpen(false);
    setSourcesListOpen(true);
  }, []);

  const handleCloseSourcesList = useCallback(() => {
    setSourcesListOpen(false);
  }, []);

  // Guided Introductory Journey handlers ("How We Got the Bible")
  const handleOpenJourney = useCallback(() => {
    void hapticLight();
    setSourcesListOpen(false);
    setHowToUseOpen(false);
    setJourneyOpen(true);
    telemetry.trackJourneyStep(journeyStep + 1, INTRO_JOURNEY_STEPS[journeyStep]?.title);
  }, [journeyStep]);

  const handleCloseJourney = useCallback(() => {
    setJourneyOpen(false);
  }, []);

  const handleContinueIntroToHowToUse = useCallback(() => {
    setJourneyOpen(false);
    setJourneyStep(0);
    setSourcesListOpen(false);
    setHowToUseOpen(true);
  }, []);

  const handleOpenHowToUse = useCallback(() => {
    void hapticLight();
    setJourneyOpen(false);
    setSourcesListOpen(false);
    setHowToUseOpen(true);
  }, []);

  const handleCloseHowToUse = useCallback(() => {
    setHowToUseOpen(false);
  }, []);

  const handleJourneyStepChange = useCallback((nextIndex: number) => {
    const clamped = Math.max(0, Math.min(INTRO_JOURNEY_STEPS.length - 1, nextIndex));
    setJourneyStep(clamped);
    telemetry.trackJourneyStep(clamped + 1, INTRO_JOURNEY_STEPS[clamped]?.title);
  }, []);

  const handleInspectCodexFromJourney = useCallback((sourceId: string, stepIndex: number) => {
    const clamped = Math.max(0, Math.min(INTRO_JOURNEY_STEPS.length - 1, stepIndex));
    telemetry.trackCodexOpen(sourceId);
    setJourneyStep(clamped);
    setJourneyOpen(false);
    setHowToUseOpen(false);
    setSourcesListOpen(false);
    setIntermediaryReturnContext({ from: 'journey', journeyStep: clamped });
    setActiveIntermediarySourceId(sourceId);
  }, []);

  const handleJumpToVerseFromJourney = useCallback(
    (bookId: string, targetChapter: number, targetVerse: number) => {
      const targetBook = getBookById(bookId);
      if (!targetBook) return;
      const clampedChapter = Math.max(1, Math.min(targetBook.chapterCount, targetChapter));
      const clampedVerse = Math.max(1, targetVerse);
      telemetry.trackVerseOpen(targetBook.id, clampedChapter, clampedVerse);

      setJourneyOpen(false);
      setHowToUseOpen(false);
      setSourcesListOpen(false);
      setActiveIntermediarySourceId(null);
      setIntermediaryReturnContext(null);
      setWordSearchQuery(null);
      setProvenanceFocusWord(null);
      setOpenedAtCenter(false);
      setScrollZoomMode('framed');
      setSelectedBookId(targetBook.id);
      setChapter(clampedChapter);
      setActiveVerse(clampedVerse);
      setStage('scroll');
      setProvenanceOpen(true);
    },
    [],
  );

  const handleExploreAllFromJourney = useCallback(() => {
    setJourneyOpen(false);
    setHowToUseOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setOpenedAtCenter(false);
    setScrollZoomMode('framed');
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setWordSearchQuery(null);
    setStage('exploded');
  }, []);

  // Select any codex or lexicon from the swipe-up IntermediarySourcesSheet
  const handleSelectSourceFromList = useCallback((sourceId: string) => {
    telemetry.trackCodexOpen(sourceId);
    setSourcesListOpen(false);
    setIntermediaryReturnContext({ from: 'landing_list' });
    setActiveIntermediarySourceId(sourceId);
  }, []);

  // Jump from ReverseProvenanceSheet Contributing Sources Bookshelf or Lexicon/Critical badge
  const handleOpenIntermediaryFromVerse = useCallback(
    (sourceId: string) => {
      telemetry.trackCodexOpen(sourceId);
      setSourcesListOpen(false);
      setIntermediaryReturnContext({
        from: 'verse',
        bookId: selectedBookId,
        chapter,
        verse: activeVerse,
        reopenProvenance: true,
        selectedWord: provenanceFocusWord,
      });
      setProvenanceOpen(false);
      setActiveIntermediarySourceId(sourceId);
    },
    [selectedBookId, chapter, activeVerse, provenanceFocusWord],
  );

  const handleSelectSiblingIntermediary = useCallback((sourceId: string) => {
    telemetry.trackCodexOpen(sourceId);
    setActiveIntermediarySourceId(sourceId);
  }, []);

  const handleReturnFromIntermediary = useCallback(() => {
    const ret = intermediaryReturnContext;
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    if (!ret) return;

    if (ret.from === 'journey') {
      setStage('bible');
      if (ret.journeyStep !== undefined) {
        const clamped = Math.max(0, Math.min(INTRO_JOURNEY_STEPS.length - 1, ret.journeyStep));
        setJourneyStep(clamped);
      }
      setJourneyOpen(true);
      return;
    }

    if (ret.from === 'landing_list') {
      setStage('bible');
      setSourcesListOpen(true);
      return;
    }

    setStage('scroll');
    if (ret.bookId) {
      setSelectedBookId(ret.bookId);
    }
    if (ret.chapter !== undefined) {
      setChapter(ret.chapter);
    }
    if (ret.verse !== undefined) {
      setActiveVerse(ret.verse);
    }
    setProvenanceFocusWord(ret.selectedWord ?? null);
    setProvenanceOpen(Boolean(ret.reopenProvenance));
  }, [intermediaryReturnContext]);

  const handleDirectReturnFromIntermediary = useCallback(() => {
    const ret = intermediaryReturnContext;
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);

    if (ret?.from === 'verse') {
      if (ret.bookId) {
        setSelectedBookId(ret.bookId);
      }
      if (ret.chapter !== undefined) {
        setChapter(ret.chapter);
      }
      if (ret.verse !== undefined) {
        setActiveVerse(ret.verse);
      }
      setProvenanceFocusWord(null);
      setProvenanceOpen(false);
      setWordSearchQuery(null);
      setSourcesListOpen(false);
      setJourneyOpen(false);
      setHowToUseOpen(false);
      setStage('scroll');
      return;
    }

    setJourneyOpen(false);
    setHowToUseOpen(false);
    setSourcesListOpen(false);
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setWordSearchQuery(null);
    setStage('bible');
  }, [intermediaryReturnContext]);

  // Seamless Cross-Bible Jump from WordSearchSheet directly to book, chapter, and verse on the scroll
  const handleJumpToVerse = useCallback(
    (bookId: string, targetChapter: number, targetVerse: number) => {
      const targetBook = getBookById(bookId);
      if (!targetBook) return;
      const clampedChapter = Math.max(1, Math.min(targetBook.chapterCount, targetChapter));
      const clampedVerse = Math.max(1, targetVerse);

      setJourneyOpen(false);
      setHowToUseOpen(false);
      setSourcesListOpen(false);
      setActiveDailyGame(null);
      setActiveDailyChallenge(null);
      setActiveIntermediarySourceId(null);
      setIntermediaryReturnContext(null);
      setWordSearchQuery(null);
      setProvenanceOpen(false);
      setProvenanceFocusWord(null);
      setOpenedAtCenter(false);
      setScrollZoomMode('framed');
      setSelectedBookId(targetBook.id);
      setChapter(clampedChapter);
      setActiveVerse(clampedVerse);
      setStage('scroll');
    },
    [],
  );

  const dailyGamesSummary = useMemo(() => {
    void dailySummaryRevision;
    const s = getDailyGamesSummary(dailyDay);
    return {
      scrollSeekCompleted: s.scrollSeek.completed,
      scrollSeekScore: s.scrollSeek.score,
      rootBranchStreak: s.rootAndBranch.streak,
      rootBranchDoneToday: s.rootAndBranch.completedToday,
      dailyRun: s.dailyRun,
    };
  }, [dailyDay, dailySummaryRevision]);

  const handleOpenDailyGame = useCallback((game: DailyGameId) => {
    void hapticSelection();
    setJourneyOpen(false);
    setHowToUseOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setWordSearchQuery(null);
    setDailyFlight(null);
    setActiveDailyChallenge((prev) => (prev?.game === game ? prev : null));
    setDailyDay(getTodayDateStr());
    setActiveDailyGame(game);
  }, []);

  const handleCloseDailyGame = useCallback(() => {
    setDailyFlight(null);
    setActiveDailyGame(null);
    setActiveDailyChallenge(null);
    setStage('bible');
    setDailySummaryRevision((v) => v + 1);
    if (typeof window !== 'undefined' && window.location.search) {
      try {
        const params = new URLSearchParams(window.location.search);
        if (
          params.has('game') ||
          params.has('run') ||
          params.has('challengeScore') ||
          params.has('challengeStreak')
        ) {
          params.delete('game');
          params.delete('run');
          params.delete('challengeScore');
          params.delete('challengeStreak');
          const nextSearch = params.toString();
          const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
          window.history.replaceState({}, '', nextUrl);
        }
      } catch {
        // Ignore history errors
      }
    }
  }, []);

  const handleStartDailyFlight = useCallback((spec: Omit<DailyFlightSpec, 'active'>) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setDailyFlight(null);
      return;
    }
    setDailyFlight({ ...spec, active: true });
  }, []);

  const handleCompleteDailyFlight = useCallback(() => {
    setDailyFlight(null);
  }, []);

  const handleCompleteUnifiedRun = useCallback(
    (payload: {
      day: string;
      runId: string;
      runNumber: number;
      score: number;
      streak: number;
      completedRunIds: string[];
    }) => {
      saveUnifiedDailyRunResult(payload.day, {
        runId: payload.runId,
        score: payload.score,
        streak: payload.streak,
        completedRunIds: payload.completedRunIds,
      });
      setDailySummaryRevision((v) => v + 1);
    },
    [],
  );

  const handleScrollSeekComplete = useCallback((summary: ScrollSeekCompletionPayload) => {
    const bonusStatus: 'unplayed' | 'verified' | 'flagged' =
      summary.witnessStatus === 'Verified'
        ? 'verified'
        : summary.witnessStatus === 'Flagged'
          ? 'flagged'
          : summary.witnessStatus === 'Skipped'
            ? 'unplayed'
            : 'verified';
    saveScrollSeekDailyResult(summary.day, {
      score: summary.dailyScore,
      accuracyPts: summary.dailyAccuracy,
      speedPts: summary.dailySpeed,
      bonusStatus,
      completed: true,
    });
    setDailySummaryRevision((v) => v + 1);
  }, []);

  const handleRootBranchStreakChange = useCallback((info: RootBranchStreakInfo) => {
    saveRootBranchDailyResult(info.day, {
      puzzleId: info.puzzleId,
      completed: info.completedToday,
      accurate: info.accurateCount > 0,
      streak: info.solvedCount,
      completedDaysCount: info.solvedCount,
      accurateCount: info.accurateCount,
    });
    setDailySummaryRevision((v) => v + 1);
  }, []);

  const handleExploreConcordanceFromGame = useCallback(
    (query: WordSearchQuery) => {
      handleClickWord({
        ...query,
        sourceVerseRef: query.sourceVerseRef || 'From Daily Scroll Run',
      });
    },
    [handleClickWord],
  );

  const handleBackToExploded = useCallback(() => {
    setJourneyOpen(false);
    setHowToUseOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setOpenedAtCenter(false);
    setScrollZoomMode('framed');
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setWordSearchQuery(null);
    setStage('exploded');
  }, []);

  const handleSelectDeviceMode = useCallback((nextMode: DeviceMode) => {
    void hapticSelection();
    setDeviceMode(nextMode);
  }, []);

  const handleToggleRotate = useCallback(() => {
    void hapticLight();
    setRotationDeg((prev) => ((prev + 90) % 360) as ScreenRotationDeg);
  }, []);

  const showDesktopToggle = isDesktopViewport && !isNative;
  const showDesktopFrame = showDesktopToggle && deviceMode !== 'full';
  const isQuarterTurn = rotationDeg === 90 || rotationDeg === 270;

  const frameMetrics = useMemo(() => {
    if (deviceMode === 'full') return null;
    const targetW = deviceMode === 'phone' ? 390 : 768;
    const targetH = deviceMode === 'phone' ? 844 : 1024;
    const visualW = isQuarterTurn ? targetH : targetW;
    const visualH = isQuarterTurn ? targetW : targetH;

    const availW = Math.max(280, windowSize.width - 28);
    const availH = Math.max(240, windowSize.height - 68);
    const scale = Math.min(1, availW / visualW, availH / visualH);
    return {
      targetW: visualW,
      targetH: visualH,
      width: Math.max(220, Math.round(targetW * scale)),
      height: Math.max(220, Math.round(targetH * scale)),
    };
  }, [deviceMode, isQuarterTurn, windowSize.height, windowSize.width]);

  const fullBarTop =
    journeyOpen || howToUseOpen
      ? '104px'
      : activeDailyGame && !wordSearchQuery
        ? '60px'
        : activeIntermediarySourceId || sourcesListOpen
          ? '12px'
          : stage === 'bible'
            ? '12px'
            : stage === 'exploded'
              ? '78px'
              : '86px';

  const introButtonAriaLabel =
    journeyStep > 0
      ? `Intro: How We Got the Bible (page ${journeyStep + 1} of ${INTRO_JOURNEY_STEPS.length})`
      : 'Intro: How We Got the Bible';

  const appViewportContent = (
    <main className="mobile-app-shell" aria-label="Where did it come from Bible">
      {/* Persistent 3D Outer-Space Cosmos + Leather Bible + 66-Book Constellation + Standalone Hero 3D Source */}
      <CosmicBibleScene
        stage={stage}
        books={ALL_BOOKS}
        selectedBookId={selectedBookId}
        onChangeStage={handleChangeStage}
        onSelectBook={handleSelectBook}
        onOpenBookScroll={handleOpenBookScroll}
        activeIntermediarySourceId={activeIntermediarySourceId}
        onOpenSourcesList={handleOpenSourcesList}
        onOpenDailyGame={handleOpenDailyGame}
        dailyGamesSummary={dailyGamesSummary}
        paused={Boolean((activeDailyGame && !dailyFlight?.active) || wordSearchQuery)}
        dailyFlight={dailyFlight}
        onDailyFlightComplete={handleCompleteDailyFlight}
      />

      {/* Non-overlapping Landing Page Floating Intro + How to Use Pills (Stage 0) */}
      {stage === 'bible' &&
        !activeIntermediarySourceId &&
        !sourcesListOpen &&
        !journeyOpen &&
        !howToUseOpen &&
        !wordSearchQuery &&
        !activeDailyGame && (
          <div className="landing-journey-cta-wrap" role="navigation" aria-label="Orientation">
            <button
              type="button"
              className="landing-nav-pill landing-journey-btn"
              data-testid="landing-intro-btn"
              onClick={handleOpenJourney}
              aria-label={introButtonAriaLabel}
            >
              <span className="landing-journey-btn-sparkle" aria-hidden="true">
                ✦
              </span>
              <span>Intro</span>
            </button>

            <button
              type="button"
              className="landing-nav-pill landing-howto-btn"
              data-testid="landing-howto-btn"
              onClick={handleOpenHowToUse}
              aria-label="How to Use this app"
            >
              <HelpCircle size={12} strokeWidth={1.85} className="landing-howto-btn-icon" aria-hidden="true" />
              <span>How to Use</span>
            </button>
          </div>
        )}

      {/* Daily Scripture Games (Full-height inside .mobile-app-shell, respecting Phone|Tablet|Full) */}
      {activeDailyGame === 'daily-run' && (
        <UnifiedDailyRunGame
          bundle={dailyBundle}
          day={dailyDay}
          loading={dailyBundleLoading}
          error={dailyBundleError}
          challenge={activeDailyChallenge}
          flightActive={Boolean(dailyFlight?.active)}
          onStartFlight={handleStartDailyFlight}
          onSkipFlight={handleCompleteDailyFlight}
          onClose={handleCloseDailyGame}
          onCompleteRun={handleCompleteUnifiedRun}
          onExploreConcordance={handleExploreConcordanceFromGame}
          buildShareUrl={buildChallengeShareUrl}
        />
      )}

      {activeDailyGame === 'scroll-seek' && (
        <ScrollSeekGame
          bundle={dailyBundle}
          day={dailyDay}
          loading={dailyBundleLoading}
          error={dailyBundleError}
          challenge={activeDailyChallenge}
          onClose={handleCloseDailyGame}
          onCompleteRun={handleScrollSeekComplete}
          onSubmitWitness={submitWitnessBox}
          buildShareUrl={buildChallengeShareUrl}
        />
      )}

      {activeDailyGame === 'root-and-branch' && (
        <RootBranchGame
          bundle={dailyBundle}
          day={dailyDay}
          loading={dailyBundleLoading}
          error={dailyBundleError}
          challenge={activeDailyChallenge}
          onClose={handleCloseDailyGame}
          onExploreConcordance={handleExploreConcordanceFromGame}
          onStreakChange={handleRootBranchStreakChange}
          buildShareUrl={buildChallengeShareUrl}
        />
      )}

      {/* Stage 2: Floating Center-Opening Chiasm Scroll & Verse Light Tendrils */}
      {stage === 'scroll' && selectedBook && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 15,
            display: activeIntermediarySourceId ? 'none' : undefined,
          }}
        >
          <FloatingScrollReader
            book={selectedBook}
            chapter={chapter}
            activeVerse={activeVerse}
            openedAtCenter={openedAtCenter}
            zoomMode={scrollZoomMode}
            onZoomModeChange={setScrollZoomMode}
            translationId={translationId}
            manuscripts={ALL_MANUSCRIPTS}
            manuscriptsById={MANUSCRIPTS_BY_ID}
            verseProvenances={VERSE_PROVENANCES}
            onChangeChapter={handleChangeChapter}
            onChangeTranslation={handleChangeTranslation}
            onSelectVerse={handleSelectVerse}
            onSwipeUpProvenance={handleSwipeUpProvenance}
            onClickWord={handleClickWord}
            onInspectWordOnScroll={handleInspectWordOnScroll}
            onBackToExploded={handleBackToExploded}
          />
        </div>
      )}

      {/* Swipe-Up Reverse Provenance Stack (English -> Exact Witnesses + Bookshelf -> Script -> Critical -> Lineage) */}
      {stage === 'scroll' && selectedBook && (
        <ReverseProvenanceSheet
          isOpen={provenanceOpen && !activeIntermediarySourceId}
          book={selectedBook}
          chapter={chapter}
          verse={activeVerse}
          translationId={translationId}
          manuscripts={ALL_MANUSCRIPTS}
          manuscriptsById={MANUSCRIPTS_BY_ID}
          verseProvenances={VERSE_PROVENANCES}
          tendrils={tendrils}
          initialSelectedWord={provenanceFocusWord}
          onClose={handleCloseProvenance}
          onZoomOutToScroll={handleZoomOutFromProvenance}
          onClickWord={handleClickWord}
          onOpenIntermediarySource={handleOpenIntermediaryFromVerse}
        />
      )}

      {/* Swipe-Up Codices, Scrolls & Lexicons Bottom Sheet (from Whole-Bible Landing Page) */}
      <IntermediarySourcesSheet
        isOpen={
          sourcesListOpen &&
          stage === 'bible' &&
          !activeIntermediarySourceId &&
          !journeyOpen &&
          !howToUseOpen
        }
        onClose={handleCloseSourcesList}
        onSelectSource={handleSelectSourceFromList}
      />

      {/* Standalone Floating Intermediary Source Inspection + 1-Tap Return */}
      <IntermediarySourceView
        source={activeIntermediarySource}
        returnLabel={intermediaryReturnLabel}
        onBack={handleReturnFromIntermediary}
        directReturnLabel={intermediaryDirectReturnLabel}
        onDirectReturn={handleDirectReturnFromIntermediary}
        onSelectSiblingSource={handleSelectSiblingIntermediary}
      />

      {/* Guided Introductory Journey Mode ("How We Got the Bible") */}
      <IntroJourneyOverlay
        isOpen={journeyOpen && !activeIntermediarySourceId}
        activeStepIndex={journeyStep}
        onStepChange={handleJourneyStepChange}
        onClose={handleCloseJourney}
        onContinueToHowToUse={handleContinueIntroToHowToUse}
        onSkip={handleCloseJourney}
        onInspectCodexFromJourney={handleInspectCodexFromJourney}
        onJumpToVerseFromJourney={handleJumpToVerseFromJourney}
        onExploreAllBooks={handleExploreAllFromJourney}
      />

      {/* Animated Visual Gesture Carousel ("How to Use") */}
      <HowToUseOverlay
        isOpen={howToUseOpen && !activeIntermediarySourceId}
        onClose={handleCloseHowToUse}
        onSkip={handleCloseHowToUse}
        onFinish={handleCloseHowToUse}
        onJumpToHeroVerse={handleJumpToVerseFromJourney}
      />

      {/* Cross-Bible Word Search Sheet (from any clicked word on scroll or provenance stack) */}
      <WordSearchSheet
        query={activeIntermediarySourceId ? null : wordSearchQuery}
        translationId={translationId}
        onClose={handleCloseWordSearch}
        onJumpToVerse={handleJumpToVerse}
      />

      {/* Non-intrusive Annotated Screenshot + Voice/Text Feedback Studio */}
      <FeedbackComposer
        app="mobile"
        captureRootSelector=".mobile-app-shell"
        triggerPosition={
          howToUseOpen
            ? 'journey'
            : activeDailyGame && !wordSearchQuery
              ? 'daily_game'
              : activeTelemetryScreen
        }
        context={{
          stage,
          screen: activeTelemetryScreen,
          bookId: selectedBookId,
          bookName: selectedBook?.name ?? null,
          chapter: stage === 'scroll' ? chapter : null,
          verse: stage === 'scroll' ? activeVerse : null,
          sourceId: activeIntermediarySourceId,
          sourceName: activeIntermediarySource?.title ?? null,
          journeyStep: journeyOpen ? journeyStep : null,
        }}
      />
    </main>
  );

  return (
    <>
      {showDesktopToggle && (
        <div
          className={`desktop-tester-bar ${
            showDesktopFrame ? 'desktop-tester-bar--framed' : 'desktop-tester-bar--full'
          }`}
          style={showDesktopFrame ? undefined : { top: rotationDeg === 0 ? fullBarTop : '12px' }}
          role="toolbar"
          aria-label="Device and rotation preview switcher"
          data-testid="device-tester-bar"
        >
          <button
            type="button"
            className={`desktop-tester-btn${
              deviceMode === 'phone' ? ' desktop-tester-btn--active' : ''
            }`}
            data-testid="device-mode-phone"
            onClick={() => handleSelectDeviceMode('phone')}
            title="Phone Preview (390×844)"
            aria-pressed={deviceMode === 'phone'}
          >
            <Smartphone size={13} />
            <span className="desktop-tester-label-hide-narrow">Phone</span>
          </button>

          <button
            type="button"
            className={`desktop-tester-btn${
              deviceMode === 'tablet' ? ' desktop-tester-btn--active' : ''
            }`}
            data-testid="device-mode-tablet"
            onClick={() => handleSelectDeviceMode('tablet')}
            title="Tablet Preview (768×1024)"
            aria-pressed={deviceMode === 'tablet'}
          >
            <Tablet size={13} />
            <span className="desktop-tester-label-hide-narrow">Tablet</span>
          </button>

          <span className="desktop-tester-sep" aria-hidden="true" />

          <button
            type="button"
            className={`desktop-tester-btn${
              rotationDeg !== 0 ? ' desktop-tester-btn--rotate-landscape' : ''
            }`}
            data-testid="device-rotate-btn"
            onClick={handleToggleRotate}
            title={`Rotate rendering (${rotationDeg}° — click to rotate 90° clockwise)`}
            aria-label={`Rotate screen (currently ${rotationDeg}°)`}
            aria-pressed={rotationDeg !== 0}
          >
            <RotateCw size={13} />
            <span className="desktop-tester-label-hide-narrow">
              {rotationDeg === 0 ? 'Rotate' : `↻ ${rotationDeg}°`}
            </span>
          </button>

          <span className="desktop-tester-sep" aria-hidden="true" />

          <button
            type="button"
            className={`desktop-tester-btn${
              deviceMode === 'full' ? ' desktop-tester-btn--active' : ''
            }`}
            data-testid="device-mode-full"
            onClick={() => handleSelectDeviceMode('full')}
            title="Full Viewport Mode"
            aria-pressed={deviceMode === 'full'}
          >
            <Maximize2 size={13} />
            <span className="desktop-tester-label-hide-narrow">Full</span>
          </button>

          {frameMetrics && (
            <span className="desktop-tester-dims" aria-hidden="true">
              {frameMetrics.targetW}×{frameMetrics.targetH}
            </span>
          )}
        </div>
      )}

      {showDesktopFrame && frameMetrics ? (
        <div className="desktop-shell-backdrop">
          <div
            className={`desktop-device-frame desktop-device-frame--${deviceMode}`}
            data-testid="desktop-device-frame"
            data-device-mode={deviceMode}
            data-rotation={rotationDeg}
            style={{
              width: `${frameMetrics.width}px`,
              height: `${frameMetrics.height}px`,
              transform: rotationDeg !== 0 ? `rotate(${rotationDeg}deg)` : undefined,
            }}
          >
            {appViewportContent}
          </div>
        </div>
      ) : (
        <div
          className={`app-rotation-stage${rotationDeg !== 0 ? ' app-rotation-stage--rotated' : ''}`}
          data-testid="app-rotation-stage"
          data-rotation={rotationDeg}
          style={
            rotationDeg !== 0
              ? {
                  width: isQuarterTurn ? '100dvh' : '100dvw',
                  height: isQuarterTurn ? '100dvw' : '100dvh',
                  position: 'fixed',
                  top: '50%',
                  left: '50%',
                  transform: `translate(-50%, -50%) rotate(${rotationDeg}deg)`,
                }
              : undefined
          }
        >
          {appViewportContent}
        </div>
      )}
    </>
  );
}

export default App;
