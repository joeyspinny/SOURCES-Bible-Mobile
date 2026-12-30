import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Maximize2, RotateCw, Smartphone, Tablet } from 'lucide-react';
import type { ManuscriptTradition } from './types/bible';
import type { CosmicStage, NavDestination, ScrollMode, WordSearchQuery } from './types/mobile';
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
import { GuidedTour, TOUR_SEEN_STORAGE_KEY, type GuidedTourStepId } from './components/GuidedTour';
import { IntermediarySourcesSheet } from './components/IntermediarySourcesSheet';
import { IntermediarySourceView } from './components/IntermediarySourceView';
import { IntroJourneyOverlay } from './components/IntroJourneyOverlay';
import { ReverseProvenanceSheet } from './components/ReverseProvenanceSheet';
import { CodexReaderView, type CodexJumpOrigin } from './components/CodexReaderView';
import { FeedbackComposer } from './components/FeedbackComposer';
import { TopNavBar } from './components/TopNavBar';
import { WordSearchSheet } from './components/WordSearchSheet';
import { RootBranchGame, type RootBranchStreakInfo } from './components/RootBranchGame';
import { DailyPlaytestHub } from './components/DailyPlaytestHub';
import { CampaignHub } from './components/CampaignHub';
import {
  ScrollSeekExpedition,
  type ExpeditionCompletePayload,
} from './components/ScrollSeekExpedition';
import {
  OptionalLoginPrompt,
  type OptionalLoginReason,
} from './components/OptionalLoginPrompt';
import {
  EngagementProfileDrawer,
  type EngagementProfileTab,
} from './components/EngagementProfileDrawer';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OfflineDownloadBanner } from './components/OfflineDownloadBanner';
import { INTRO_JOURNEY_STEPS } from './data/introJourney';
import {
  INTERMEDIARY_SOURCES_BY_ID,
  getIntermediarySourceById,
} from './data/intermediarySources';
import type { SupportedCodexId } from './hooks/useCodexFolioData';
import { useReadingTimer } from './hooks/useReadingTimer';
import {
  initAuthEngagement,
  subscribeAuthEngagement,
  getAuthEngagementSnapshot,
  shouldShowFirstActionLoginPrompt,
  markFirstActionLoginPromptSeen,
  trackEngagementEvent,
  fetchImprovementsFeed,
  type AuthEngagementSnapshot,
  type AppNotification,
} from './utils/authEngagementApi';
import {
  hydrateOfflineState,
  onOfflinePackCompleted,
} from './utils/offlineImageryManager';
import { parseDeepLink, syncDeepLink } from './utils/deepLink';
import { hapticLight, hapticSelection } from './utils/haptics';
import { normalizeScreenRotation } from './utils/screenRotation';
import type { ScreenRotationDeg } from './utils/screenRotation';
import { telemetry } from './utils/telemetry';
import {
  DEFAULT_FEATURED_CAMPAIGN,
  fetchCampaignsSummary,
  type CampaignSummary,
} from './utils/campaignApi';
import {
  buildChallengeShareUrl,
  fetchDailyPuzzle,
  getDailyGamesSummary,
  getTodayDateStr,
  parseChallengeFromUrl,
  saveExpeditionResult,
  saveRootBranchDailyResult,
} from './utils/dailyGamesApi';

type DeviceMode = 'phone' | 'tablet' | 'full';

interface IntermediaryReturnContext {
  from: 'landing_list' | 'verse' | 'journey' | 'overview' | 'exploded';
  bookId?: string | null;
  chapter?: number;
  verse?: number;
  reopenProvenance?: boolean;
  selectedWord?: WordSearchQuery | null;
  journeyStep?: number;
}

interface ProvenanceReviewTarget {
  manuscriptId: string | null;
  wordIndex: number | null;
  wordText: string | null;
  autoHighlightReview: boolean;
}

interface CodexReaderState {
  codexId: SupportedCodexId;
  initialFolio?: string | null;
  initialVerse?: {
    bookId: string;
    chapter: number;
    verse: number;
    wordIndex?: number;
  } | null;
  originLabel?: string;
}

function resolveDeepLinkBook(rawBook: string | null | undefined) {
  if (!rawBook) return null;
  const clean = decodeURIComponent(rawBook).trim().toLowerCase();
  if (!clean) return null;
  const hyphenated = clean.replace(/[\s_]+/g, '-');
  return (
    getBookById(clean) ??
    getBookById(hyphenated) ??
    ALL_BOOKS.find(
      (b) =>
        b.id.toLowerCase() === clean ||
        b.id.toLowerCase() === hyphenated ||
        b.name.toLowerCase() === clean ||
        b.abbreviation.toLowerCase() === clean,
    ) ??
    null
  );
}

function parseWordIndexParam(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.floor(num);
}

function parseInitialProvenanceReviewTarget(): ProvenanceReviewTarget | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const hasBook = Boolean(params.get('book')?.trim());
    const hasVerse = params.has('verse') || params.has('v');
    if (!hasBook || !hasVerse) return null;
    const ms = (params.get('ms') ?? params.get('manuscript'))?.trim() || null;
    const wi = parseWordIndexParam(params.get('wi') ?? params.get('wordIndex'));
    const word = (params.get('word') ?? params.get('w'))?.trim() || null;
    const review = params.get('review') === '1' || params.get('review') === 'true';
    if (!ms && wi === null && !word && !review) return null;
    return {
      manuscriptId: ms,
      wordIndex: wi,
      wordText: word,
      autoHighlightReview: review || Boolean(ms || wi !== null || word),
    };
  } catch {
    return null;
  }
}

function parseInitialCodexDeepLink(): CodexReaderState | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const rawCodex = (params.get('codex') || '').trim().toLowerCase();
    if (
      rawCodex !== 'codex-vaticanus' &&
      rawCodex !== 'codex-sinaiticus' &&
      rawCodex !== 'leningrad-codex'
    ) {
      return null;
    }
    const rawFolio = params.get('folio')?.trim() || null;
    return {
      codexId: rawCodex,
      initialFolio: rawFolio,
      originLabel: '3D Bible',
    };
  } catch {
    return null;
  }
}

const DEVICE_MODE_KEY = 'codexScroll.deviceMode';
const ROTATION_KEY = 'codexScroll.rotationDeg';
const JOURNEY_STEP_KEY = 'sources_bible_journey_step';
const TRANSLATION_PREF_KEY = 'sources_bible_mobile_translation_v2';

function normalizeTranslationPref(raw: string | null | undefined): 'esv' | 'bsb' | 'web' | null {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'esv' || clean === 'bsb' || clean === 'web') {
    return clean;
  }
  return null;
}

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

function mapTraditionToIntermediaryId(tradition: ManuscriptTradition): string {
  switch (tradition) {
    case 'pre_dss_hebrew':
    case 'dead_sea_scrolls':
      return 'dead-sea-scrolls';
    case 'septuagint':
      return 'septuagint-lxx';
    case 'masoretic':
      return 'leningrad-codex';
    case 'syriac_peshitta':
      return 'syriac-peshitta';
    case 'latin_vulgate':
      return 'latin-vulgate';
    case 'alexandrian_uncials':
      return 'codex-sinaiticus';
    case 'nt_papyri':
    case 'byzantine_western':
      return 'na28';
    case 'samaritan_pentateuch':
    case 'ancient_versions':
    default:
      return 'bhs';
  }
}

function mapManuscriptOrSourceToIntermediaryId(idOrMs: string): string {
  const clean = idOrMs.trim().toLowerCase();
  if (INTERMEDIARY_SOURCES_BY_ID[clean]) return clean;

  if (clean === 'peshitta-syriac') return 'syriac-peshitta';
  if (clean.includes('vaticanus')) return 'codex-vaticanus';
  if (clean.includes('sinaiticus')) return 'codex-sinaiticus';
  if (clean.includes('alexandrinus')) return 'codex-alexandrinus';
  if (clean.includes('aleppo')) return 'aleppo-codex';
  if (clean.includes('leningrad')) return 'leningrad-codex';
  if (clean === 'p-fouad-266' || clean === 'p-rylands-458' || clean === '4qlxxlev-b') {
    return 'septuagint-lxx';
  }

  const ms = MANUSCRIPTS_BY_ID.get(clean);
  if (ms) {
    return mapTraditionToIntermediaryId(ms.tradition);
  }
  if (/^(1q|4q|6q|11q|mur-)/i.test(clean)) {
    return 'dead-sea-scrolls';
  }
  return 'dead-sea-scrolls';
}

export function App() {
  const isNative = useMemo(() => isNativePlatformSafe(), []);
  const initialDeepLink = useMemo(() => parseDeepLink(), []);
  const initialCodexDeepLink = useMemo(() => parseInitialCodexDeepLink(), []);
  const initialBook = useMemo(() => {
    if (!initialDeepLink.book) return null;
    return (
      getBookById(initialDeepLink.book) ??
      ALL_BOOKS.find(
        (b) =>
          b.name.toLowerCase() === initialDeepLink.book ||
          b.abbreviation.toLowerCase() === initialDeepLink.book,
      ) ??
      null
    );
  }, [initialDeepLink.book]);

  const [windowSize, setWindowSize] = useState<{ width: number; height: number }>(getWindowSize);
  const [deviceMode, setDeviceMode] = useState<DeviceMode>(readStoredDeviceMode);
  const [rotationDeg, setRotationDeg] = useState<ScreenRotationDeg>(readStoredRotationDeg);

  const isDesktopViewport = windowSize.width > 540;

  // Unified cosmic journey state (Overview Folio now lives directly inside the unrolled Scroll)
  const [stage, setStage] = useState<CosmicStage>(() => {
    if (initialDeepLink.view === 'exploded') return 'exploded';
    if (initialBook) return 'scroll';
    return 'bible';
  });
  const [scrollMode, setScrollMode] = useState<ScrollMode>(() => {
    if (
      initialBook &&
      (initialDeepLink.view === 'scroll' ||
        initialDeepLink.ch !== undefined ||
        initialDeepLink.v !== undefined)
    ) {
      return 'read';
    }
    return 'overview';
  });
  const [selectedBookId, setSelectedBookId] = useState<string | null>(
    () => initialBook?.id ?? null,
  );
  const [chapter, setChapter] = useState<number>(() => {
    if (!initialBook) return 1;
    const raw = initialDeepLink.ch ?? 1;
    return Math.max(1, Math.min(initialBook.chapterCount, raw));
  });
  const [activeVerse, setActiveVerse] = useState<number>(() =>
    Math.max(1, initialDeepLink.v ?? 1),
  );
  const [translationId, setTranslationId] = useState<string>(() => {
    const fromUrl = normalizeTranslationPref(initialDeepLink.t);
    if (fromUrl) return fromUrl;
    try {
      const stored = normalizeTranslationPref(window.localStorage.getItem(TRANSLATION_PREF_KEY));
      if (stored) return stored;
    } catch {
      // Ignore storage read errors
    }
    return 'esv';
  });
  const [scrollZoomMode, setScrollZoomMode] = useState<'framed' | 'expanded'>('framed');
  const [provenanceOpen, setProvenanceOpen] = useState<boolean>(() =>
    Boolean(initialBook && initialDeepLink.v !== undefined),
  );
  const [provenanceFocusWord, setProvenanceFocusWord] = useState<WordSearchQuery | null>(null);
  const [provenanceReviewTarget, setProvenanceReviewTarget] =
    useState<ProvenanceReviewTarget | null>(() => parseInitialProvenanceReviewTarget());
  const [searchOpen, setSearchOpen] = useState<boolean>(() => Boolean(initialDeepLink.q));
  const [wordSearchQuery, setWordSearchQuery] = useState<WordSearchQuery | null>(() =>
    initialDeepLink.q ? { englishWord: initialDeepLink.q } : null,
  );
  const [sourcesListOpen, setSourcesListOpen] = useState<boolean>(
    () => initialDeepLink.view === 'sources' && !initialDeepLink.source,
  );
  const [activeIntermediarySourceId, setActiveIntermediarySourceId] = useState<string | null>(() =>
    initialDeepLink.source
      ? mapManuscriptOrSourceToIntermediaryId(initialDeepLink.source)
      : null,
  );
  const [intermediaryReturnContext, setIntermediaryReturnContext] =
    useState<IntermediaryReturnContext | null>(null);
  const [codexReaderState, setCodexReaderState] = useState<CodexReaderState | null>(
    () => initialCodexDeepLink,
  );
  const [codexReturnContext, setCodexReturnContext] = useState<CodexReaderState | null>(null);
  const [journeyOpen, setJourneyOpen] = useState<boolean>(
    () => initialDeepLink.view === 'story',
  );
  const [journeyStep, setJourneyStep] = useState<number>(readStoredJourneyStep);
  const [tourOpen, setTourOpen] = useState<boolean>(
    () => Boolean(initialDeepLink.tour && !initialDeepLink.hasDeepLink && !initialCodexDeepLink),
  );
  const [tourStep, setTourStep] = useState<number>(0);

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
  const [feedbackOpenNonce, setFeedbackOpenNonce] = useState<number>(0);
  const [featuredCampaign, setFeaturedCampaign] = useState<CampaignSummary>(
    DEFAULT_FEATURED_CAMPAIGN,
  );
  const [campaignSlugOverride, setCampaignSlugOverride] = useState<string | null>(null);

  // Optional OAuth, 5-Tier Engagement Ladder, Notifications & Offline Packs
  const [authEngagement, setAuthEngagement] = useState<AuthEngagementSnapshot>(() =>
    getAuthEngagementSnapshot(),
  );
  const initialFeedRequested = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      const params = new URLSearchParams(window.location.search);
      return (
        params.get('feed') === '1' ||
        params.get('drawer') === 'feed' ||
        params.get('tab') === 'feed'
      );
    } catch {
      return false;
    }
  }, []);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState<boolean>(initialFeedRequested);
  const [profileInitialTab, setProfileInitialTab] = useState<EngagementProfileTab>(
    initialFeedRequested ? 'feed' : 'journey',
  );
  const [notificationsDrawerOpen, setNotificationsDrawerOpen] = useState<boolean>(false);
  const [optionalLoginState, setOptionalLoginState] = useState<{
    isOpen: boolean;
    reason: OptionalLoginReason;
  }>({ isOpen: false, reason: 'manual' });
  const pendingFirstActionRef = useRef<(() => void) | null>(null);
  const trackedOneTimeEventsRef = useRef<Set<string>>(new Set());
  const trackedRead5MinRef = useRef<boolean>(false);

  const trackEngagementOnce = useCallback(
    (eventKey: string, meta?: Record<string, unknown>) => {
      if (trackedOneTimeEventsRef.current.has(eventKey)) return;
      trackedOneTimeEventsRef.current.add(eventKey);
      void trackEngagementEvent(eventKey, meta);
    },
    [],
  );

  useEffect(() => {
    const unsubAuth = subscribeAuthEngagement(setAuthEngagement);
    const cleanupAuth = initAuthEngagement();
    void hydrateOfflineState();
    const unsubOfflineComplete = onOfflinePackCompleted((pack) => {
      void trackEngagementEvent('download_offline_pack', { packId: pack.id });
    });
    return () => {
      unsubAuth();
      cleanupAuth();
      unsubOfflineComplete();
    };
  }, []);

  const requestOptionalLoginOnce = useCallback(
    (reason: 'fix_mapping' | 'feedback', proceed: () => void) => {
      if (!shouldShowFirstActionLoginPrompt()) {
        proceed();
        return;
      }
      pendingFirstActionRef.current = proceed;
      setOptionalLoginState({ isOpen: true, reason });
    },
    [],
  );

  const handleOptionalLoginClose = useCallback(() => {
    if (optionalLoginState.reason !== 'manual') {
      markFirstActionLoginPromptSeen();
    }
    setOptionalLoginState((prev) => ({ ...prev, isOpen: false }));
    const nextAction = pendingFirstActionRef.current;
    pendingFirstActionRef.current = null;
    nextAction?.();
  }, [optionalLoginState.reason]);

  const handleOptionalLoginContinueGuest = useCallback(() => {
    markFirstActionLoginPromptSeen();
    setOptionalLoginState((prev) => ({ ...prev, isOpen: false }));
    const nextAction = pendingFirstActionRef.current;
    pendingFirstActionRef.current = null;
    nextAction?.();
  }, []);

  const handleOptionalLoginAuthenticated = useCallback(() => {
    markFirstActionLoginPromptSeen();
    setOptionalLoginState((prev) => ({ ...prev, isOpen: false }));
    const nextAction = pendingFirstActionRef.current;
    pendingFirstActionRef.current = null;
    nextAction?.();
  }, []);

  const refreshFeaturedCampaign = useCallback(() => {
    void Promise.all([
      fetchCampaignsSummary().catch(() => DEFAULT_FEATURED_CAMPAIGN),
      fetchImprovementsFeed('needs_review', 1).catch(() => null),
    ]).then(([summary, feedRes]) => {
      const feedProposed = feedRes?.stats?.mappingsProposed ?? 0;
      const summaryProposed =
        summary.proposedCount ??
        summary.remainingProposed ??
        summary.awaitingSecondWitnessCount ??
        summary.proposedWords ??
        0;
      const safeSummary =
        summary.slug === 'advent-nativity' ? DEFAULT_FEATURED_CAMPAIGN : summary;
      if (feedProposed > 0 && summaryProposed === 0) {
        setFeaturedCampaign({
          ...safeSummary,
          proposedCount: feedProposed,
          remainingProposed: feedProposed,
          awaitingSecondWitnessCount: feedProposed,
        });
      } else {
        setFeaturedCampaign(safeSummary);
      }
    });
  }, []);

  useEffect(() => {
    refreshFeaturedCampaign();
  }, [refreshFeaturedCampaign]);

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

  const isReadingBible = Boolean(
    (stage === 'scroll' && selectedBook) ||
      codexReaderState ||
      activeIntermediarySourceId ||
      (provenanceOpen && selectedBook),
  );
  const readingTimer = useReadingTimer({ isReadingBible });

  useEffect(() => {
    if (readingTimer.offlineOfferUnlocked && !trackedRead5MinRef.current) {
      trackedRead5MinRef.current = true;
      void trackEngagementEvent('read_5_minutes', {
        readingSeconds: readingTimer.readingSeconds,
      });
    }
  }, [readingTimer.offlineOfferUnlocked, readingTimer.readingSeconds]);

  useEffect(() => {
    if (stage === 'scroll' && selectedBookId) {
      trackEngagementOnce('explore_3d_bible', { bookId: selectedBookId });
    }
  }, [selectedBookId, stage, trackEngagementOnce]);

  useEffect(() => {
    if ((provenanceOpen && selectedBookId) || activeIntermediarySourceId) {
      trackEngagementOnce('open_manuscript', {
        bookId: selectedBookId ?? null,
        sourceId: activeIntermediarySourceId ?? null,
      });
    }
  }, [activeIntermediarySourceId, provenanceOpen, selectedBookId, trackEngagementOnce]);

  useEffect(() => {
    if (codexReaderState) {
      trackEngagementOnce('open_codex_reader', {
        codexId: codexReaderState.codexId,
      });
    }
  }, [codexReaderState, trackEngagementOnce]);

  useEffect(() => {
    if (searchOpen) {
      trackEngagementOnce('run_unified_search', {
        hasQuery: Boolean(wordSearchQuery),
      });
    }
  }, [searchOpen, trackEngagementOnce, wordSearchQuery]);

  const activeNavDestination: NavDestination = useMemo(() => {
    if (activeIntermediarySourceId || sourcesListOpen) return 'sources';
    if (journeyOpen) return 'story';
    return 'explore';
  }, [activeIntermediarySourceId, journeyOpen, sourcesListOpen]);

  const activeTelemetryScreen = useMemo(() => {
    if (codexReaderState) return 'codex_reader';
    if (activeIntermediarySourceId) return 'codex';
    if (searchOpen || wordSearchQuery) return 'search';
    if (activeDailyGame) return activeDailyGame;
    if (tourOpen) return 'tour';
    if (journeyOpen) return 'journey';
    if (sourcesListOpen) return 'codices_list';
    if (stage === 'scroll' && provenanceOpen) return 'provenance';
    if (stage === 'scroll' && scrollMode === 'overview') return 'overview';
    if (stage === 'scroll') return 'scroll';
    if (stage === 'overview') return 'overview';
    if (stage === 'exploded') return 'exploded';
    return 'landing';
  }, [
    activeDailyGame,
    activeIntermediarySourceId,
    codexReaderState,
    journeyOpen,
    provenanceOpen,
    scrollMode,
    searchOpen,
    sourcesListOpen,
    stage,
    tourOpen,
    wordSearchQuery,
  ]);

  const feedbackPositionHint = useMemo(() => {
    if (codexReaderState) return 'codex';
    if (activeIntermediarySourceId) return 'codex';
    if (searchOpen || wordSearchQuery) return 'search';
    if (activeDailyGame === 'campaign') return 'campaign';
    if (activeDailyGame) return 'daily_game';
    if (journeyOpen) return 'journey';
    if (sourcesListOpen) return 'codices_list';
    if (stage === 'scroll' && provenanceOpen) return 'provenance';
    if (stage === 'scroll') return 'scroll';
    if (stage === 'exploded') return 'exploded';
    return 'landing';
  }, [
    activeDailyGame,
    activeIntermediarySourceId,
    codexReaderState,
    journeyOpen,
    provenanceOpen,
    searchOpen,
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
      chapter: stage === 'scroll' && scrollMode === 'read' ? chapter : null,
      verse: stage === 'scroll' && scrollMode === 'read' ? activeVerse : null,
      sourceId: codexReaderState?.codexId ?? activeIntermediarySourceId,
      journeyStep: journeyOpen ? journeyStep + 1 : null,
    });
  }, [
    activeIntermediarySourceId,
    activeTelemetryScreen,
    activeVerse,
    chapter,
    codexReaderState?.codexId,
    journeyOpen,
    journeyStep,
    scrollMode,
    selectedBookId,
    stage,
  ]);

  // Deterministic URL deep-link sync (P6)
  useEffect(() => {
    if (activeDailyGame) return;
    if (codexReaderState) {
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        try {
          const url = new URL(window.location.href);
          const q = new URLSearchParams();
          q.set('codex', codexReaderState.codexId);
          if (codexReaderState.initialFolio) {
            q.set('folio', codexReaderState.initialFolio);
          }
          url.search = `?${q.toString()}`;
          if (window.location.href !== url.toString()) {
            window.history.replaceState(window.history.state, '', url.toString());
          }
        } catch {
          // Ignore history restrictions in sandboxed environments
        }
      }
      return;
    }
    const isScrollRead = stage === 'scroll' && scrollMode === 'read';
    const syncedView = sourcesListOpen
      ? 'sources'
      : journeyOpen
        ? 'story'
        : stage === 'scroll'
          ? scrollMode === 'overview'
            ? 'overview'
            : 'scroll'
          : stage;

    syncDeepLink({
      book:
        stage === 'overview' || stage === 'scroll' || stage === 'exploded'
          ? selectedBookId
          : null,
      view: syncedView,
      ch: isScrollRead ? chapter : null,
      v: isScrollRead && (provenanceOpen || activeVerse > 1) ? activeVerse : null,
      source: activeIntermediarySourceId,
      t: isScrollRead ? translationId : null,
    });
    if (tourOpen && typeof window !== 'undefined' && window.history?.replaceState) {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.get('tour') !== '1') {
          url.searchParams.set('tour', '1');
          window.history.replaceState(window.history.state, '', url.toString());
        }
      } catch {
        // Ignore history restrictions
      }
    }
  }, [
    activeDailyGame,
    activeIntermediarySourceId,
    activeVerse,
    chapter,
    codexReaderState,
    journeyOpen,
    provenanceOpen,
    scrollMode,
    selectedBookId,
    sourcesListOpen,
    stage,
    tourOpen,
    translationId,
  ]);

  const isReturningToOverview =
    intermediaryReturnContext?.from === 'overview' ||
    (!intermediaryReturnContext &&
      stage === 'scroll' &&
      scrollMode === 'overview' &&
      Boolean(selectedBookId));

  const intermediaryReturnLabel = useMemo(() => {
    if (intermediaryReturnContext?.from === 'journey') return 'Story';
    if (intermediaryReturnContext?.from === 'landing_list') return 'Sources';
    if (isReturningToOverview) {
      const b = getBookById(intermediaryReturnContext?.bookId ?? selectedBookId);
      return b ? `Back to ${b.name}` : 'Back to Overview';
    }
    if (intermediaryReturnContext?.from === 'exploded') return 'Canon';
    if (intermediaryReturnContext?.from === 'verse') return 'Provenance';
    if (stage === 'exploded') return 'Canon';
    return '3D Bible';
  }, [intermediaryReturnContext, isReturningToOverview, selectedBookId, stage]);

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
    if (isReturningToOverview) {
      return '';
    }
    return 'Back to Bible';
  }, [intermediaryReturnContext, isReturningToOverview, selectedBookId, chapter]);

  const handleGoHome = useCallback(() => {
    void hapticLight();
    setProfileDrawerOpen(false);
    setNotificationsDrawerOpen(false);
    setCampaignSlugOverride(null);
    setJourneyOpen(false);
    setSourcesListOpen(false);
    setActiveDailyGame(null);
    setActiveDailyChallenge(null);
    setDailyFlight(null);
    setCodexReaderState(null);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setProvenanceReviewTarget(null);
    setSearchOpen(false);
    setWordSearchQuery(null);
    setSelectedBookId(null);
    setStage('bible');
  }, []);

  const handleSelectNavDestination = useCallback(
    (dest: NavDestination) => {
      void hapticSelection();
      if (dest === 'explore') {
        const wasOnSecondary = Boolean(
          sourcesListOpen || journeyOpen || activeIntermediarySourceId,
        );
        setSourcesListOpen(false);
        setJourneyOpen(false);
        setActiveIntermediarySourceId(null);
        setIntermediaryReturnContext(null);
        if (!wasOnSecondary && stage === 'bible') {
          setStage('exploded');
        }
        return;
      }
      if (dest === 'sources') {
        setJourneyOpen(false);
        setActiveIntermediarySourceId(null);
        setIntermediaryReturnContext(null);
        setSourcesListOpen(true);
        return;
      }
      if (dest === 'story') {
        setSourcesListOpen(false);
        setActiveIntermediarySourceId(null);
        setIntermediaryReturnContext(null);
        setJourneyOpen(true);
        telemetry.trackJourneyStep(journeyStep + 1, INTRO_JOURNEY_STEPS[journeyStep]?.title);
      }
    },
    [activeIntermediarySourceId, journeyOpen, journeyStep, sourcesListOpen, stage],
  );

  const handleChangeStage = useCallback((nextStage: CosmicStage) => {
    setJourneyOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setStage(nextStage);
    if (nextStage !== 'scroll') {
      setScrollZoomMode('framed');
      setProvenanceOpen(false);
      setProvenanceFocusWord(null);
      setProvenanceReviewTarget(null);
      setSearchOpen(false);
      setWordSearchQuery(null);
    }
  }, []);

  const handleSelectBook = useCallback((bookId: string | null) => {
    setSelectedBookId(bookId);
  }, []);

  // Stage 1 / Search -> Unrolled Scroll Overview Folio (linear funnel, P2)
  const handleOpenBookOverview = useCallback((bookId: string) => {
    const targetBook = getBookById(bookId);
    if (!targetBook) return;
    void hapticSelection();
    setJourneyOpen(false);
    setSourcesListOpen(false);
    setCodexReaderState(null);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setSearchOpen(false);
    setWordSearchQuery(null);
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setProvenanceReviewTarget(null);
    setSelectedBookId(targetBook.id);
    setChapter(1);
    setActiveVerse(1);
    setScrollZoomMode('framed');
    setScrollMode('overview');
    setStage('scroll');
  }, []);

  const handleChangeScrollMode = useCallback(
    (nextMode: ScrollMode) => {
      setScrollMode(nextMode);
      if (nextMode === 'read') {
        if (selectedBook) {
          telemetry.trackScrollOpen(selectedBook.id, chapter);
        }
      } else {
        setProvenanceOpen(false);
        setProvenanceFocusWord(null);
        setProvenanceReviewTarget(null);
      }
    },
    [chapter, selectedBook],
  );

  const handleChangeChapter = useCallback(
    (nextChapter: number) => {
      const maxCh = selectedBook?.chapterCount ?? nextChapter;
      const clamped = Math.max(1, Math.min(maxCh, nextChapter));
      if (selectedBook) {
        telemetry.trackScrollOpen(selectedBook.id, clamped);
      }
      setChapter(clamped);
      setActiveVerse(1);
      setProvenanceOpen(false);
      setProvenanceFocusWord(null);
      setProvenanceReviewTarget(null);
    },
    [selectedBook],
  );

  const handleChangeTranslation = useCallback((nextTranslationId: string) => {
    const normalized = normalizeTranslationPref(nextTranslationId) ?? 'esv';
    setTranslationId(normalized);
    try {
      window.localStorage.setItem(TRANSLATION_PREF_KEY, normalized);
    } catch {
      // Ignore storage write errors
    }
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
      setProvenanceReviewTarget(null);
      setProvenanceOpen(true);
      if (selectedBookId) {
        telemetry.trackVerseOpen(selectedBookId, chapter, verse);
      }
    },
    [chapter, selectedBookId],
  );

  const handleInspectWordOnScroll = useCallback(
    (query: WordSearchQuery, verse: number) => {
      trackEngagementOnce('tap_original_word', {
        bookId: selectedBookId ?? null,
        chapter,
        verse,
      });
      setActiveVerse(verse);
      setProvenanceFocusWord(query);
      setProvenanceReviewTarget(null);
      setProvenanceOpen(true);
      if (selectedBookId) {
        telemetry.trackVerseOpen(selectedBookId, chapter, verse);
      }
    },
    [chapter, selectedBookId, trackEngagementOnce],
  );

  const handleOpenUnifiedSearch = useCallback(() => {
    void hapticSelection();
    setWordSearchQuery(null);
    setSearchOpen(true);
  }, []);

  const handleClickWord = useCallback(
    (query: WordSearchQuery) => {
      const term =
        query.englishWord ||
        query.originalWord ||
        query.transliteration ||
        query.gloss ||
        query.strongs ||
        '';
      if (term) {
        telemetry.trackSearch(term);
        trackEngagementOnce('tap_original_word', { term });
      }
      setWordSearchQuery(query);
      setSearchOpen(true);
    },
    [trackEngagementOnce],
  );

  const handleCloseProvenance = useCallback(() => {
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setProvenanceReviewTarget(null);
  }, []);

  const handleZoomOutFromProvenance = useCallback(() => {
    setScrollZoomMode('expanded');
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setProvenanceReviewTarget(null);
  }, []);

  const handleCloseWordSearch = useCallback(() => {
    setSearchOpen(false);
    setWordSearchQuery(null);
  }, []);

  const handleOpenSourcesList = useCallback(() => {
    setJourneyOpen(false);
    setSourcesListOpen(true);
  }, []);

  const handleCloseSourcesList = useCallback(() => {
    setSourcesListOpen(false);
  }, []);

  const handleCloseJourney = useCallback(() => {
    setJourneyOpen(false);
  }, []);

  const handleStartGuidedTour = useCallback(() => {
    void hapticLight();
    setJourneyOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setTourStep(0);
    setTourOpen(true);
  }, []);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    try {
      window.localStorage.setItem(TOUR_SEEN_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleNavigateForTourStep = useCallback(
    (stepId: GuidedTourStepId) => {
      if (stepId === 'explore-shelf') {
        setJourneyOpen(false);
        setSourcesListOpen(false);
        setActiveIntermediarySourceId(null);
        setProvenanceOpen(false);
        if (!selectedBookId) setSelectedBookId('isaiah');
        setStage('exploded');
      } else if (stepId === 'trace-flow') {
        setJourneyOpen(false);
        setSourcesListOpen(false);
        setActiveIntermediarySourceId(null);
        setProvenanceOpen(false);
        setSelectedBookId('isaiah');
        setChapter(1);
        setActiveVerse(1);
        setScrollZoomMode('framed');
        setScrollMode('overview');
        setStage('scroll');
      } else if (stepId === 'read-scroll') {
        setJourneyOpen(false);
        setSourcesListOpen(false);
        setActiveIntermediarySourceId(null);
        setProvenanceOpen(false);
        setSelectedBookId('isaiah');
        setChapter(53);
        setActiveVerse(11);
        setScrollZoomMode('framed');
        setScrollMode('read');
        setStage('scroll');
      }
    },
    [selectedBookId],
  );

  const handleJourneyStepChange = useCallback((nextIndex: number) => {
    const clamped = Math.max(0, Math.min(INTRO_JOURNEY_STEPS.length - 1, nextIndex));
    setJourneyStep(clamped);
    telemetry.trackJourneyStep(clamped + 1, INTRO_JOURNEY_STEPS[clamped]?.title);
  }, []);

  const handleInspectCodexFromJourney = useCallback((sourceId: string, stepIndex: number) => {
    const clamped = Math.max(0, Math.min(INTRO_JOURNEY_STEPS.length - 1, stepIndex));
    const resolved = mapManuscriptOrSourceToIntermediaryId(sourceId);
    telemetry.trackCodexOpen(resolved);
    setJourneyStep(clamped);
    setJourneyOpen(false);
    setSourcesListOpen(false);
    setIntermediaryReturnContext({ from: 'journey', journeyStep: clamped });
    setActiveIntermediarySourceId(resolved);
  }, []);

  const handleJumpToVerseFromJourney = useCallback(
    (bookId: string, targetChapter: number, targetVerse: number) => {
      const targetBook = getBookById(bookId);
      if (!targetBook) return;
      const clampedChapter = Math.max(1, Math.min(targetBook.chapterCount, targetChapter));
      const clampedVerse = Math.max(1, targetVerse);
      telemetry.trackVerseOpen(targetBook.id, clampedChapter, clampedVerse);

      setJourneyOpen(false);
      setSourcesListOpen(false);
      setActiveIntermediarySourceId(null);
      setIntermediaryReturnContext(null);
      setSearchOpen(false);
      setWordSearchQuery(null);
      setProvenanceFocusWord(null);
      setScrollZoomMode('framed');
      setSelectedBookId(targetBook.id);
      setChapter(clampedChapter);
      setActiveVerse(clampedVerse);
      setScrollMode('read');
      setStage('scroll');
      setProvenanceOpen(true);
    },
    [],
  );

  const handleExploreAllFromJourney = useCallback(() => {
    setJourneyOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setScrollZoomMode('framed');
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setSearchOpen(false);
    setWordSearchQuery(null);
    setStage('exploded');
  }, []);

  const handleSelectSourceFromList = useCallback((sourceId: string) => {
    const resolved = mapManuscriptOrSourceToIntermediaryId(sourceId);
    telemetry.trackCodexOpen(resolved);
    setSourcesListOpen(false);
    setIntermediaryReturnContext({ from: 'landing_list' });
    setActiveIntermediarySourceId(resolved);
  }, []);

  const handleInspectSourceFromOverview = useCallback(
    (idOrMs: string) => {
      const resolved = mapManuscriptOrSourceToIntermediaryId(idOrMs);
      telemetry.trackCodexOpen(resolved);
      setSearchOpen(false);
      setWordSearchQuery(null);
      setSourcesListOpen(false);
      setJourneyOpen(false);
      setIntermediaryReturnContext({ from: 'overview', bookId: selectedBookId });
      setActiveIntermediarySourceId(resolved);
    },
    [selectedBookId],
  );

  const handleInspectSourceOrManuscript = useCallback(
    (idOrMs: string) => {
      const resolved = mapManuscriptOrSourceToIntermediaryId(idOrMs);
      telemetry.trackCodexOpen(resolved);
      setSearchOpen(false);
      setWordSearchQuery(null);
      setSourcesListOpen(false);
      setJourneyOpen(false);
      if (stage === 'overview' || (stage === 'scroll' && scrollMode === 'overview')) {
        setIntermediaryReturnContext({ from: 'overview', bookId: selectedBookId });
      } else if (stage === 'scroll') {
        setIntermediaryReturnContext({
          from: 'verse',
          bookId: selectedBookId,
          chapter,
          verse: activeVerse,
          reopenProvenance: provenanceOpen,
          selectedWord: provenanceFocusWord,
        });
      } else if (stage === 'exploded') {
        setIntermediaryReturnContext({ from: 'exploded', bookId: selectedBookId });
      } else {
        setIntermediaryReturnContext({ from: 'landing_list' });
      }
      setActiveIntermediarySourceId(resolved);
    },
    [activeVerse, chapter, provenanceFocusWord, provenanceOpen, scrollMode, selectedBookId, stage],
  );

  const handleInspectTradition = useCallback(
    (tradition: ManuscriptTradition) => {
      const resolved = mapTraditionToIntermediaryId(tradition);
      handleInspectSourceOrManuscript(resolved);
    },
    [handleInspectSourceOrManuscript],
  );

  const handleOpenIntermediaryFromVerse = useCallback(
    (sourceId: string) => {
      const resolved = mapManuscriptOrSourceToIntermediaryId(sourceId);
      telemetry.trackCodexOpen(resolved);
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
      setActiveIntermediarySourceId(resolved);
    },
    [selectedBookId, chapter, activeVerse, provenanceFocusWord],
  );

  const handleSelectSiblingIntermediary = useCallback((sourceId: string) => {
    const resolved = mapManuscriptOrSourceToIntermediaryId(sourceId);
    telemetry.trackCodexOpen(resolved);
    setActiveIntermediarySourceId(resolved);
  }, []);

  const handleReturnFromIntermediary = useCallback(() => {
    const ret = intermediaryReturnContext;
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    if (!ret) return;

    if (ret.from === 'journey') {
      if (ret.journeyStep !== undefined) {
        const clamped = Math.max(0, Math.min(INTRO_JOURNEY_STEPS.length - 1, ret.journeyStep));
        setJourneyStep(clamped);
      }
      setJourneyOpen(true);
      return;
    }

    if (ret.from === 'landing_list') {
      setSourcesListOpen(true);
      return;
    }

    if (ret.from === 'overview') {
      if (ret.bookId) setSelectedBookId(ret.bookId);
      setScrollMode('overview');
      setStage('scroll');
      return;
    }

    if (ret.from === 'exploded') {
      if (ret.bookId) setSelectedBookId(ret.bookId);
      setStage('exploded');
      return;
    }

    setScrollMode('read');
    setStage('scroll');
    if (ret.bookId) setSelectedBookId(ret.bookId);
    if (ret.chapter !== undefined) setChapter(ret.chapter);
    if (ret.verse !== undefined) setActiveVerse(ret.verse);
    setProvenanceFocusWord(ret.selectedWord ?? null);
    setProvenanceOpen(Boolean(ret.reopenProvenance));
  }, [intermediaryReturnContext]);

  const handleDirectReturnFromIntermediary = useCallback(() => {
    const ret = intermediaryReturnContext;
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);

    if (ret?.from === 'verse') {
      if (ret.bookId) setSelectedBookId(ret.bookId);
      if (ret.chapter !== undefined) setChapter(ret.chapter);
      if (ret.verse !== undefined) setActiveVerse(ret.verse);
      setProvenanceFocusWord(null);
      setProvenanceOpen(false);
      setSearchOpen(false);
      setWordSearchQuery(null);
      setSourcesListOpen(false);
      setJourneyOpen(false);
      setScrollMode('read');
      setStage('scroll');
      return;
    }

    if (
      ret?.from === 'overview' ||
      (!ret && stage === 'scroll' && scrollMode === 'overview' && selectedBookId)
    ) {
      if (ret?.bookId) setSelectedBookId(ret.bookId);
      setScrollMode('overview');
      setStage('scroll');
      return;
    }

    if (ret?.from === 'exploded' || (!ret && stage === 'exploded')) {
      if (ret?.bookId) setSelectedBookId(ret.bookId);
      setStage('exploded');
      return;
    }

    setJourneyOpen(false);
    setSourcesListOpen(false);
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setSearchOpen(false);
    setWordSearchQuery(null);
    setStage('bible');
  }, [intermediaryReturnContext, scrollMode, selectedBookId, stage]);

  const handleJumpToVerse = useCallback(
    (bookId: string, targetChapter: number, targetVerse: number) => {
      const targetBook = resolveDeepLinkBook(bookId);
      if (!targetBook) return;
      const clampedChapter = Math.max(1, Math.min(targetBook.chapterCount, targetChapter));
      const clampedVerse = Math.max(1, targetVerse);

      setJourneyOpen(false);
      setSourcesListOpen(false);
      setActiveDailyGame(null);
      setActiveDailyChallenge(null);
      setCampaignSlugOverride(null);
      setCodexReaderState(null);
      setCodexReturnContext(null);
      setActiveIntermediarySourceId(null);
      setIntermediaryReturnContext(null);
      setSearchOpen(false);
      setWordSearchQuery(null);
      setProvenanceOpen(false);
      setProvenanceFocusWord(null);
      setProvenanceReviewTarget(null);
      setScrollZoomMode('framed');
      setSelectedBookId(targetBook.id);
      setChapter(clampedChapter);
      setActiveVerse(clampedVerse);
      setScrollMode('read');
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
      expeditionCompleted: s.expedition.completed,
      expeditionScore: s.expedition.score,
      rootBranchStreak: s.rootAndBranch.streak,
      rootBranchDoneToday: s.rootAndBranch.completedToday,
      playtestCompletedCount: s.playtestCompletedCount,
      votedChoice: s.votedChoice,
      dailyRun: s.dailyRun,
    };
  }, [dailyDay, dailySummaryRevision]);

  const handleOpenDailyGame = useCallback((game: DailyGameId) => {
    void hapticSelection();
    setCampaignSlugOverride(null);
    setJourneyOpen(false);
    setTourOpen(false);
    setSourcesListOpen(false);
    setCodexReaderState(null);
    setCodexReturnContext(null);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setSearchOpen(false);
    setWordSearchQuery(null);
    setDailyFlight(null);
    setActiveDailyChallenge((prev) => (prev?.game === game ? prev : null));
    setDailyDay(getTodayDateStr());
    setActiveDailyGame(game);
  }, []);

  const handleOpenCodexFromSource = useCallback(
    (codexId: SupportedCodexId, initialFolio?: string | null) => {
      const sourceObj = getIntermediarySourceById(codexId);
      const label =
        sourceObj?.shortTitle ||
        sourceObj?.title ||
        (codexId === 'codex-vaticanus'
          ? 'Codex Vaticanus'
          : codexId === 'codex-sinaiticus'
            ? 'Codex Sinaiticus'
            : 'Leningrad Codex');
      setCodexReturnContext(null);
      setCodexReaderState({
        codexId,
        initialFolio: initialFolio ?? null,
        initialVerse: null,
        originLabel: label,
      });
    },
    [],
  );

  const handleOpenCodexFromVerse = useCallback(
    (params: {
      codexId: SupportedCodexId;
      folio: string;
      verseRef: string;
      wordIndex?: number;
    }) => {
      if (!selectedBook) return;
      setCodexReturnContext(null);
      setCodexReaderState({
        codexId: params.codexId,
        initialFolio: params.folio,
        initialVerse: {
          bookId: selectedBook.id,
          chapter,
          verse: activeVerse,
          wordIndex: params.wordIndex,
        },
        originLabel: params.verseRef || `${selectedBook.name} ${chapter}:${activeVerse}`,
      });
    },
    [selectedBook, chapter, activeVerse],
  );

  const handleCloseCodexReader = useCallback(() => {
    setCodexReaderState(null);
  }, []);

  const handleSwitchCodex = useCallback(
    (
      nextCodexId: SupportedCodexId,
      initialVerse?: { bookId: string; chapter: number; verse: number },
    ) => {
      setCodexReaderState((prev) => ({
        codexId: nextCodexId,
        initialFolio: null,
        initialVerse: initialVerse ?? null,
        originLabel: prev?.originLabel,
      }));
    },
    [],
  );

  const handleJumpToVerseFromCodex = useCallback(
    (
      targetBookId: string,
      targetChapter: number,
      targetVerse: number,
      origin?: CodexJumpOrigin,
    ) => {
      const prevCodex = codexReaderState;
      handleJumpToVerse(targetBookId, targetChapter, targetVerse);
      const returnCodexId = origin?.codexId ?? prevCodex?.codexId;
      if (returnCodexId) {
        setCodexReturnContext({
          codexId: returnCodexId,
          initialFolio: origin?.folio ?? prevCodex?.initialFolio ?? null,
          initialVerse: {
            bookId: targetBookId,
            chapter: targetChapter,
            verse: targetVerse,
            wordIndex: origin?.wordIndex,
          },
          originLabel: prevCodex?.originLabel,
        });
      }
    },
    [codexReaderState, handleJumpToVerse],
  );

  const handleCompareVerseSourcesFromCodex = useCallback(
    (
      targetBookId: string,
      targetChapter: number,
      targetVerse: number,
      focusWord?: { strongs?: string; originalWord?: string; englishWord?: string },
      origin?: CodexJumpOrigin,
    ) => {
      const targetBook = getBookById(targetBookId);
      if (!targetBook) return;
      const prevCodex = codexReaderState;
      handleJumpToVerse(targetBookId, targetChapter, targetVerse);
      if (focusWord && (focusWord.strongs || focusWord.originalWord || focusWord.englishWord)) {
        setProvenanceFocusWord({
          strongs: focusWord.strongs,
          originalWord: focusWord.originalWord,
          englishWord: focusWord.englishWord,
        });
      } else {
        setProvenanceFocusWord(null);
      }
      setProvenanceOpen(true);
      const returnCodexId = origin?.codexId ?? prevCodex?.codexId;
      if (returnCodexId) {
        setCodexReturnContext({
          codexId: returnCodexId,
          initialFolio: origin?.folio ?? prevCodex?.initialFolio ?? null,
          initialVerse: {
            bookId: targetBookId,
            chapter: targetChapter,
            verse: targetVerse,
            wordIndex: origin?.wordIndex,
          },
          originLabel: prevCodex?.originLabel,
        });
      }
    },
    [codexReaderState, handleJumpToVerse],
  );

  const handleOpenCampaignFromCodex = useCallback(
    (_manuscriptId: string) => {
      setCodexReaderState(null);
      setProvenanceOpen(false);
      setProvenanceFocusWord(null);
      handleOpenDailyGame('campaign');
    },
    [handleOpenDailyGame],
  );

  const handleOpenWordSearchFromCodex = useCallback(
    (payload: { query: string; strongs?: string }) => {
      setCodexReaderState(null);
      const trimmed = payload.query.trim();
      const hasAncientChars = /[\u0370-\u03FF\u1F00-\u1FFF\u0590-\u05FF]/.test(trimmed);
      handleClickWord({
        strongs: payload.strongs || undefined,
        originalWord: hasAncientChars && trimmed ? trimmed : undefined,
        englishWord: !hasAncientChars && trimmed ? trimmed : undefined,
      });
    },
    [handleClickWord],
  );

  const handleCloseDailyGame = useCallback(() => {
    setCampaignSlugOverride(null);
    setDailyFlight(null);
    setActiveDailyGame(null);
    setActiveDailyChallenge(null);
    setStage('bible');
    setDailySummaryRevision((v) => v + 1);
    refreshFeaturedCampaign();
    if (typeof window !== 'undefined' && window.location.search) {
      try {
        const params = new URLSearchParams(window.location.search);
        if (
          params.has('game') ||
          params.has('campaign') ||
          params.has('expedition') ||
          params.has('run') ||
          params.has('challengeScore') ||
          params.has('challengeStreak')
        ) {
          params.delete('game');
          params.delete('campaign');
          params.delete('expedition');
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
  }, [refreshFeaturedCampaign]);

  const handleExpeditionComplete = useCallback((payload: ExpeditionCompletePayload) => {
    saveExpeditionResult(payload.score, payload.rank, payload.pioneerXp);
    setDailySummaryRevision((v) => v + 1);
  }, []);

  const handleOpenFeedbackFromExpedition = useCallback(() => {
    setFeedbackOpenNonce((n) => n + 1);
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

  const handlePlaytestProgressChange = useCallback(() => {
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

  const codexReturnBackLabel = useMemo(() => {
    if (!codexReturnContext) return 'Scrolls';
    if (codexReturnContext.codexId === 'codex-vaticanus') return 'Vaticanus';
    if (codexReturnContext.codexId === 'codex-sinaiticus') return 'Sinaiticus';
    return 'Leningrad';
  }, [codexReturnContext]);

  const handleBackFromScroll = useCallback(() => {
    setJourneyOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setScrollZoomMode('framed');
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setSearchOpen(false);
    setWordSearchQuery(null);
    if (codexReturnContext) {
      setCodexReaderState(codexReturnContext);
      setCodexReturnContext(null);
    }
    // Always leave the scroll stage: the reader has already played its roll-up
    // animation, so keeping stage === 'scroll' would leave a stuck, empty rolled
    // scroll behind the codex (visible once the codex is closed). Closing the
    // codex now lands on the books of the Bible.
    setStage('exploded');
  }, [codexReturnContext]);

  // Pinch zoom-out from the reader always goes to the books of the Bible, even
  // when the reader was reached from a codex / source (only Back returns there).
  const handleZoomOutFromScroll = useCallback(() => {
    setJourneyOpen(false);
    setSourcesListOpen(false);
    setActiveIntermediarySourceId(null);
    setIntermediaryReturnContext(null);
    setCodexReaderState(null);
    setCodexReturnContext(null);
    setScrollZoomMode('framed');
    setProvenanceOpen(false);
    setProvenanceFocusWord(null);
    setSearchOpen(false);
    setWordSearchQuery(null);
    setStage('exploded');
  }, []);

  const handleNavigateProfileAction = useCallback(
    (actionKey: string) => {
      if (actionKey === 'download_offline_pack') {
        setProfileInitialTab('offline');
        setProfileDrawerOpen(true);
        return;
      }
      setProfileDrawerOpen(false);
      switch (actionKey) {
        case 'explore_3d_bible':
          handleOpenBookOverview(selectedBookId || 'genesis');
          break;
        case 'open_manuscript':
          handleJumpToVerse('isaiah', 53, 11);
          setProvenanceOpen(true);
          break;
        case 'open_codex_reader':
          handleOpenCodexFromSource('codex-vaticanus');
          break;
        case 'tap_original_word':
        case 'read_5_minutes':
          handleJumpToVerse(selectedBookId || 'john', 1, 1);
          break;
        case 'run_unified_search':
          handleOpenUnifiedSearch();
          break;
        case 'validate_word':
        case 'propose_mapping_fix':
          handleOpenDailyGame('campaign');
          break;
        case 'submit_feedback':
          setFeedbackOpenNonce((n) => n + 1);
          break;
        default:
          break;
      }
    },
    [
      handleJumpToVerse,
      handleOpenBookOverview,
      handleOpenCodexFromSource,
      handleOpenDailyGame,
      handleOpenUnifiedSearch,
      selectedBookId,
    ],
  );

  const handleNavigateNotificationDeepLink = useCallback(
    (deepLink: string, _notification?: AppNotification) => {
      setNotificationsDrawerOpen(false);
      if (!deepLink) return;
      try {
        const origin =
          typeof window !== 'undefined' ? window.location.origin : 'https://sources-bible-mobile.pages.dev';
        const parsed = new URL(deepLink, origin);
        const params = parsed.searchParams;
        const drawer = params.get('drawer') || params.get('tab');
        if (drawer === 'profile' || drawer === 'journey') {
          setProfileInitialTab('journey');
          setProfileDrawerOpen(true);
          return;
        }
        if (drawer === 'feed' || params.get('feed') === '1') {
          setProfileInitialTab('feed');
          setProfileDrawerOpen(true);
          return;
        }
        if (drawer === 'leaderboard') {
          setProfileInitialTab('leaderboard');
          setProfileDrawerOpen(true);
          return;
        }
        if (drawer === 'offline') {
          setProfileInitialTab('offline');
          setProfileDrawerOpen(true);
          return;
        }

        setProfileDrawerOpen(false);

        const codex = params.get('codex');
        if (
          codex === 'codex-vaticanus' ||
          codex === 'codex-sinaiticus' ||
          codex === 'leningrad-codex'
        ) {
          handleOpenCodexFromSource(codex, params.get('folio'));
          return;
        }

        const bookParam = params.get('book');
        const resolvedBook = resolveDeepLinkBook(bookParam);
        if (resolvedBook) {
          const parsedCh = Number(params.get('chapter') ?? params.get('ch') ?? '1');
          const parsedV = Number(params.get('verse') ?? params.get('v') ?? '1');
          const safeCh = Number.isFinite(parsedCh) && parsedCh >= 1 ? Math.floor(parsedCh) : 1;
          const safeV = Number.isFinite(parsedV) && parsedV >= 1 ? Math.floor(parsedV) : 1;
          const msParam = (params.get('ms') ?? params.get('manuscript'))?.trim() || null;
          const wiParam = parseWordIndexParam(params.get('wi') ?? params.get('wordIndex'));
          const wordParam = (params.get('word') ?? params.get('w'))?.trim() || null;
          const reviewRequested =
            params.get('review') === '1' || params.get('review') === 'true';

          handleJumpToVerse(resolvedBook.id, safeCh, safeV);

          const shouldOpenProvenance =
            params.has('verse') ||
            params.has('v') ||
            Boolean(msParam) ||
            wiParam !== null ||
            Boolean(wordParam) ||
            reviewRequested;

          if (msParam || wiParam !== null || wordParam || reviewRequested) {
            setProvenanceReviewTarget({
              manuscriptId: msParam,
              wordIndex: wiParam,
              wordText: wordParam,
              autoHighlightReview: reviewRequested || Boolean(msParam || wiParam !== null || wordParam),
            });
          }
          if (shouldOpenProvenance) {
            setProvenanceOpen(true);
          }
          return;
        }

        const campaignParam = params.get('campaign');
        const gameParam = params.get('game');
        if (campaignParam || gameParam === 'campaign' || params.get('review') === '1') {
          handleOpenDailyGame('campaign');
          if (campaignParam) {
            setCampaignSlugOverride(
              campaignParam === 'advent-nativity' ? 'community-second-witness' : campaignParam,
            );
          }
          return;
        }

        const sourceParam = params.get('source');
        if (sourceParam) {
          handleInspectSourceOrManuscript(sourceParam);
        }
      } catch {
        // Ignore malformed notification deep link
      }
    },
    [
      handleInspectSourceOrManuscript,
      handleJumpToVerse,
      handleOpenCodexFromSource,
      handleOpenDailyGame,
    ],
  );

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

  const appViewportContent = (
    <main className="mobile-app-shell" aria-label="SOURCES Bible">
      {/* Slim 48px 3-Destination Top Header (Explore | Sources | Story + Logo-as-Home + Search + Profile + Bell) */}
      {stage !== 'scroll' &&
        !activeIntermediarySourceId &&
        !activeDailyGame &&
        !codexReaderState && (
          <TopNavBar
            activeDestination={activeNavDestination}
            stage={stage}
            onGoHome={handleGoHome}
            onSelectDestination={handleSelectNavDestination}
            onOpenSearch={handleOpenUnifiedSearch}
            tierLevel={authEngagement.engagement.tierLevel}
            tierName={authEngagement.engagement.tierName}
            displayName={
              authEngagement.user?.displayName ?? authEngagement.engagement.displayName
            }
            authenticated={authEngagement.authenticated}
            unreadCount={authEngagement.unreadCount}
            onOpenProfile={() => {
              void hapticSelection();
              setProfileInitialTab('journey');
              setProfileDrawerOpen(true);
            }}
            onOpenNotifications={() => {
              void hapticSelection();
              setNotificationsDrawerOpen(true);
            }}
          />
        )}

      {/* Persistent 3D Cosmos + Leather Bible + 66-Scroll Shelf + 3D Artifacts */}
      <CosmicBibleScene
        stage={stage}
        books={ALL_BOOKS}
        selectedBookId={selectedBookId}
        onChangeStage={handleChangeStage}
        onSelectBook={handleSelectBook}
        onOpenBookOverview={handleOpenBookOverview}
        onInspectTradition={handleInspectTradition}
        activeIntermediarySourceId={activeIntermediarySourceId}
        onOpenSourcesList={handleOpenSourcesList}
        onOpenDailyGame={handleOpenDailyGame}
        dailyGamesSummary={dailyGamesSummary}
        featuredCampaign={featuredCampaign}
        paused={Boolean(
          (activeDailyGame && !dailyFlight?.active) ||
            searchOpen ||
            wordSearchQuery ||
            codexReaderState ||
            profileDrawerOpen ||
            notificationsDrawerOpen ||
            optionalLoginState.isOpen,
        )}
        dailyFlight={dailyFlight}
        onDailyFlightComplete={handleCompleteDailyFlight}
      />

      {/* Civic Manuscript-Validation Campaign Hub */}
      {activeDailyGame === 'campaign' && (
        <CampaignHub
          initialCampaignSlug={
            campaignSlugOverride || activeDailyChallenge?.campaignSlug || 'community-second-witness'
          }
          onClose={handleCloseDailyGame}
          onOpenClassicExpedition={() => handleOpenDailyGame('expedition')}
          onExploreConcordance={handleExploreConcordanceFromGame}
          onCampaignUpdated={refreshFeaturedCampaign}
          onBeforeFirstFix={(proceed) => requestOptionalLoginOnce('fix_mapping', proceed)}
        />
      )}

      {/* Daily Scroll Lab 3-Mode Playtest Hub (Full-height inside .mobile-app-shell, respecting Phone|Tablet|Full) */}
      {(activeDailyGame === 'daily-run' ||
        activeDailyGame === 'scroll-seek' ||
        activeDailyGame === 'witness' ||
        activeDailyGame === 'vote') && (
        <DailyPlaytestHub
          bundle={dailyBundle}
          initialGame={activeDailyGame}
          flightActive={Boolean(dailyFlight?.active)}
          onStartFlight={handleStartDailyFlight}
          onSkipFlight={handleCompleteDailyFlight}
          onClose={handleCloseDailyGame}
          onProgressChange={handlePlaytestProgressChange}
          onExploreConcordance={handleExploreConcordanceFromGame}
        />
      )}

      {activeDailyGame === 'expedition' && (
        <ScrollSeekExpedition
          onClose={handleCloseDailyGame}
          onComplete={handleExpeditionComplete}
          onOpenFeedback={handleOpenFeedbackFromExpedition}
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

      {/* Stage 2/3: Unrolled Parchment Scroll (Illuminated Overview Folio & Scripture Reader) */}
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
            mode={scrollMode}
            onChangeMode={handleChangeScrollMode}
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
            onInspectSource={handleInspectSourceFromOverview}
            onInspectTradition={handleInspectTradition}
            onBackToExploded={handleBackFromScroll}
            onZoomOutExit={handleZoomOutFromScroll}
            backLabel={codexReturnBackLabel}
          />
        </div>
      )}

      {/* Swipe-Up Reverse Provenance Stack */}
      {stage === 'scroll' && scrollMode === 'read' && selectedBook && (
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
          initialManuscriptId={provenanceReviewTarget?.manuscriptId ?? null}
          initialWordIndex={provenanceReviewTarget?.wordIndex ?? null}
          initialWordText={provenanceReviewTarget?.wordText ?? null}
          autoHighlightReview={provenanceReviewTarget?.autoHighlightReview ?? false}
          onClose={handleCloseProvenance}
          onZoomOutToScroll={handleZoomOutFromProvenance}
          onClickWord={handleClickWord}
          onOpenIntermediarySource={handleOpenIntermediaryFromVerse}
          onOpenCodexFolio={handleOpenCodexFromVerse}
          codexReaderOpen={Boolean(codexReaderState)}
          onBeforeFirstFix={(proceed) => requestOptionalLoginOnce('fix_mapping', proceed)}
        />
      )}

      {/* Codices, Scrolls & Lexicons Sheet */}
      <IntermediarySourcesSheet
        isOpen={sourcesListOpen && !activeIntermediarySourceId && !journeyOpen && !codexReaderState}
        onClose={handleCloseSourcesList}
        onSelectSource={handleSelectSourceFromList}
      />

      {/* Standalone Floating Intermediary Source 3D Inspection + 1-Tap Return */}
      <IntermediarySourceView
        source={activeIntermediarySource}
        returnLabel={intermediaryReturnLabel}
        onBack={handleReturnFromIntermediary}
        directReturnLabel={intermediaryDirectReturnLabel}
        onDirectReturn={handleDirectReturnFromIntermediary}
        onSelectSiblingSource={handleSelectSiblingIntermediary}
        onOpenCodexReader={handleOpenCodexFromSource}
        codexReaderOpen={Boolean(codexReaderState)}
      />

      {/* Source-First Continuous Codex Reader (Codex Vaticanus + Codex Sinaiticus + Leningrad Codex) */}
      {codexReaderState && (
        <CodexReaderView
          isOpen={true}
          codexId={codexReaderState.codexId}
          initialFolio={codexReaderState.initialFolio}
          initialVerse={codexReaderState.initialVerse}
          originLabel={codexReaderState.originLabel}
          onClose={handleCloseCodexReader}
          onSwitchCodex={handleSwitchCodex}
          onJumpToEnglishVerse={handleJumpToVerseFromCodex}
          onCompareVerseSources={handleCompareVerseSourcesFromCodex}
          onOpenCampaign={handleOpenCampaignFromCodex}
          onOpenWordSearch={handleOpenWordSearchFromCodex}
        />
      )}

      {/* Story: Continuous Literary Narrative ("How We Got the Bible") */}
      <IntroJourneyOverlay
        isOpen={journeyOpen && !activeIntermediarySourceId && !codexReaderState}
        activeStepIndex={journeyStep}
        onStepChange={handleJourneyStepChange}
        onClose={handleCloseJourney}
        onStartGuidedTour={handleStartGuidedTour}
        onSkip={handleCloseJourney}
        onInspectCodexFromJourney={handleInspectCodexFromJourney}
        onJumpToVerseFromJourney={handleJumpToVerseFromJourney}
        onExploreAllBooks={handleExploreAllFromJourney}
      />

      {/* Live 4-Step In-Context Guided Tour */}
      <GuidedTour
        isActive={tourOpen}
        stepIndex={tourStep}
        stage={stage}
        scrollMode={scrollMode}
        selectedBookId={selectedBookId}
        onStepChange={setTourStep}
        onClose={handleCloseTour}
        onNavigateForStep={handleNavigateForTourStep}
      />

      {/* Unified Search & Cross-Bible Concordance Sheet */}
      <WordSearchSheet
        isOpen={searchOpen && !activeIntermediarySourceId && !codexReaderState}
        query={activeIntermediarySourceId || codexReaderState ? null : wordSearchQuery}
        translationId={translationId}
        books={ALL_BOOKS}
        manuscripts={ALL_MANUSCRIPTS}
        onClose={handleCloseWordSearch}
        onSelectBook={handleOpenBookOverview}
        onSelectManuscript={handleInspectSourceOrManuscript}
        onJumpToVerse={handleJumpToVerse}
      />

      {/* Non-intrusive Annotated Screenshot + Voice/Text Feedback Studio */}
      <FeedbackComposer
        app="mobile"
        captureRootSelector=".mobile-app-shell"
        openRequestNonce={feedbackOpenNonce}
        onBeforeFirstFeedback={(proceed) => requestOptionalLoginOnce('feedback', proceed)}
        hideTrigger={
          Boolean(codexReaderState) ||
          profileDrawerOpen ||
          notificationsDrawerOpen ||
          optionalLoginState.isOpen ||
          (activeDailyGame === 'campaign' &&
            !searchOpen &&
            !wordSearchQuery &&
            !activeIntermediarySourceId)
        }
        triggerPosition={
          activeDailyGame === 'expedition' && !wordSearchQuery
            ? 'expedition'
            : feedbackPositionHint
        }
        context={{
          stage: activeTelemetryScreen,
          screen: activeTelemetryScreen,
          bookId: selectedBookId,
          bookName: selectedBook?.name ?? null,
          chapter: stage === 'scroll' && scrollMode === 'read' ? chapter : null,
          verse: stage === 'scroll' && scrollMode === 'read' ? activeVerse : null,
          sourceId: codexReaderState?.codexId ?? activeIntermediarySourceId,
          sourceName: activeIntermediarySource?.title ?? null,
          journeyStep: journeyOpen ? journeyStep : null,
        }}
      />

      {/* >5-Minute Bible Reading Offline Scroll Imagery Offer */}
      <OfflineDownloadBanner
        visible={
          readingTimer.showOfflineOfferBanner &&
          !profileDrawerOpen &&
          !notificationsDrawerOpen &&
          !optionalLoginState.isOpen
        }
        formattedReadingTime={readingTimer.formattedReadingTime}
        onOpenOfflinePacks={() => {
          readingTimer.markOfflineOfferOpened();
          setProfileInitialTab('offline');
          setProfileDrawerOpen(true);
        }}
        onDismiss={readingTimer.dismissOfflineOffer}
      />

      {/* 5-Tier Engagement Ladder, Shipped Feed, Opt-In Leaderboard & Offline Packs Drawer */}
      <EngagementProfileDrawer
        isOpen={profileDrawerOpen}
        initialTab={profileInitialTab}
        formattedReadingTime={readingTimer.formattedReadingTime}
        readingSeconds={readingTimer.readingSeconds}
        onClose={() => setProfileDrawerOpen(false)}
        onOpenLogin={() => {
          setProfileDrawerOpen(false);
          pendingFirstActionRef.current = null;
          setOptionalLoginState({ isOpen: true, reason: 'manual' });
        }}
        onNavigateAction={handleNavigateProfileAction}
        onNavigateDeepLink={handleNavigateNotificationDeepLink}
      />

      {/* Notifications Drawer */}
      <NotificationsDrawer
        isOpen={notificationsDrawerOpen}
        onClose={() => setNotificationsDrawerOpen(false)}
        onNavigateDeepLink={handleNavigateNotificationDeepLink}
      />

      {/* Optional OAuth / 1-Click Magic-Link Prompt (only on first Fix or first Feedback) */}
      <OptionalLoginPrompt
        isOpen={optionalLoginState.isOpen}
        reason={optionalLoginState.reason}
        onClose={handleOptionalLoginClose}
        onContinueGuest={handleOptionalLoginContinueGuest}
        onAuthenticated={handleOptionalLoginAuthenticated}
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
