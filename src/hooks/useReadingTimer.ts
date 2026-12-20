import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getOfflinePacksSnapshot,
  subscribeOfflineState,
  type OfflinePackState,
} from '../utils/offlineImageryManager';

export const OFFLINE_DOWNLOAD_UNLOCK_SECONDS = 300;
export const READING_SECONDS_STORAGE_KEY = 'sb_bible_reading_seconds_v1';
export const OFFLINE_OFFER_DISMISSED_STORAGE_KEY = 'sb_offline_offer_dismissed_v1';

const INTERACTION_IDLE_WINDOW_MS = 90_000;
const STORAGE_FLUSH_INTERVAL_SECONDS = 5;

export interface UseReadingTimerOptions {
  isReadingBible: boolean;
}

export interface UseReadingTimerResult {
  readingSeconds: number;
  formattedReadingTime: string;
  offlineOfferUnlocked: boolean;
  showOfflineOfferBanner: boolean;
  dismissOfflineOffer: () => void;
  markOfflineOfferOpened: () => void;
  unlockProgressPct: number;
  remainingSeconds: number;
}

function readInitialReadingSeconds(): number {
  if (typeof window !== 'undefined' && window.location?.search) {
    try {
      const params = new URLSearchParams(window.location.search);
      const overrideRaw = params.get('readingSeconds');
      if (overrideRaw !== null && overrideRaw.trim() !== '') {
        const parsedOverride = Number(overrideRaw);
        if (Number.isFinite(parsedOverride) && parsedOverride >= 0) {
          const floored = Math.floor(parsedOverride);
          try {
            localStorage.setItem(READING_SECONDS_STORAGE_KEY, String(floored));
          } catch {
            // Ignore storage errors
          }
          return floored;
        }
      }
    } catch {
      // Ignore URL parse errors
    }
  }

  if (typeof localStorage === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(READING_SECONDS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function readInitialDismissed(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(OFFLINE_OFFER_DISMISSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function persistReadingSeconds(seconds: number): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(READING_SECONDS_STORAGE_KEY, String(Math.max(0, Math.floor(seconds))));
  } catch {
    // Ignore storage errors
  }
}

export function formatReadingDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${seconds}s`;
}

function hasAnyCompletedPack(packs: OfflinePackState[]): boolean {
  return packs.some((p) => p.status === 'complete');
}

export function useReadingTimer({
  isReadingBible,
}: UseReadingTimerOptions): UseReadingTimerResult {
  const [readingSeconds, setReadingSeconds] = useState<number>(() =>
    readInitialReadingSeconds(),
  );
  const [dismissed, setDismissed] = useState<boolean>(() => readInitialDismissed());
  const [hasCompletedAnyPack, setHasCompletedAnyPack] = useState<boolean>(() =>
    hasAnyCompletedPack(getOfflinePacksSnapshot()),
  );

  const readingSecondsRef = useRef(readingSeconds);
  readingSecondsRef.current = readingSeconds;

  const lastInteractionAtRef = useRef<number>(Date.now());
  const dirtyTicksRef = useRef<number>(0);

  // Subscribe to offline pack completion state
  useEffect(() => {
    setHasCompletedAnyPack(hasAnyCompletedPack(getOfflinePacksSnapshot()));
    return subscribeOfflineState((packs) => {
      setHasCompletedAnyPack(hasAnyCompletedPack(packs));
    });
  }, []);

  // Track user interactions + flush on blur/unload
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const markInteraction = () => {
      lastInteractionAtRef.current = Date.now();
    };

    const flush = () => {
      persistReadingSeconds(readingSecondsRef.current);
      dirtyTicksRef.current = 0;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        lastInteractionAtRef.current = Date.now();
      } else {
        flush();
      }
    };

    const interactionEvents: Array<keyof WindowEventMap> = [
      'touchstart',
      'pointerdown',
      'scroll',
      'keydown',
      'wheel',
    ];

    for (const evt of interactionEvents) {
      window.addEventListener(evt, markInteraction, { passive: true, capture: true });
    }
    window.addEventListener('blur', flush);
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      for (const evt of interactionEvents) {
        window.removeEventListener(evt, markInteraction, { capture: true });
      }
      window.removeEventListener('blur', flush);
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flush();
    };
  }, []);

  // Refresh interaction timestamp when entering active Bible reading
  useEffect(() => {
    if (isReadingBible) {
      lastInteractionAtRef.current = Date.now();
    } else {
      persistReadingSeconds(readingSecondsRef.current);
      dirtyTicksRef.current = 0;
    }
  }, [isReadingBible]);

  // 1Hz active Bible reading timer
  useEffect(() => {
    if (!isReadingBible) return;
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastInteractionAtRef.current > INTERACTION_IDLE_WINDOW_MS) {
        return;
      }

      setReadingSeconds((prev) => {
        const next = prev + 1;
        readingSecondsRef.current = next;
        dirtyTicksRef.current += 1;
        if (dirtyTicksRef.current >= STORAGE_FLUSH_INTERVAL_SECONDS) {
          persistReadingSeconds(next);
          dirtyTicksRef.current = 0;
        }
        return next;
      });
    }, 1000);

    return () => {
      window.clearInterval(timer);
      persistReadingSeconds(readingSecondsRef.current);
      dirtyTicksRef.current = 0;
    };
  }, [isReadingBible]);

  const dismissOfflineOffer = useCallback(() => {
    setDismissed(true);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(OFFLINE_OFFER_DISMISSED_STORAGE_KEY, '1');
      } catch {
        // Ignore
      }
    }
  }, []);

  const markOfflineOfferOpened = useCallback(() => {
    setDismissed(true);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(OFFLINE_OFFER_DISMISSED_STORAGE_KEY, '1');
      } catch {
        // Ignore
      }
    }
  }, []);

  const offlineOfferUnlocked = readingSeconds >= OFFLINE_DOWNLOAD_UNLOCK_SECONDS;
  const showOfflineOfferBanner =
    offlineOfferUnlocked && !dismissed && !hasCompletedAnyPack;
  const remainingSeconds = Math.max(0, OFFLINE_DOWNLOAD_UNLOCK_SECONDS - readingSeconds);
  const unlockProgressPct = Math.min(
    100,
    Math.round((readingSeconds / OFFLINE_DOWNLOAD_UNLOCK_SECONDS) * 100),
  );

  const formattedReadingTime = useMemo(
    () => formatReadingDuration(readingSeconds),
    [readingSeconds],
  );

  return {
    readingSeconds,
    formattedReadingTime,
    offlineOfferUnlocked,
    showOfflineOfferBanner,
    dismissOfflineOffer,
    markOfflineOfferOpened,
    unlockProgressPct,
    remainingSeconds,
  };
}
