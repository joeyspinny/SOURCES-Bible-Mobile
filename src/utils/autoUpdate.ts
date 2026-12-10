declare const __APP_BUILD_ID__: string;

const CHECK_INTERVAL_MS = 2 * 60 * 1000;
const BOOT_DELAY_MS = 800;
const RELOAD_GUARD_PREFIX = 'sources-bible-reloaded-for:';

let initialized = false;

function safeGetSessionItem(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetSessionItem(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function stripVersionParamFromAddressBar(): string | null {
  try {
    const url = new URL(window.location.href);
    const landedWithBuildParam = url.searchParams.get('_bv');
    if (url.searchParams.has('_bv')) {
      url.searchParams.delete('_bv');
      window.history.replaceState(window.history.state, '', url.toString());
      return landedWithBuildParam;
    }
    const legacyV = url.searchParams.get('v');
    if (
      legacyV &&
      !url.searchParams.has('book') &&
      !url.searchParams.has('ch') &&
      !url.searchParams.has('chapter') &&
      /^\d{8,}$/.test(legacyV)
    ) {
      url.searchParams.delete('v');
      window.history.replaceState(window.history.state, '', url.toString());
      return legacyV;
    }
    return null;
  } catch {
    return null;
  }
}

async function clearCacheStorage(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return;
  }
  try {
    const keys = await window.caches.keys();
    await Promise.all(keys.map((key) => window.caches.delete(key)));
  } catch {
    // Ignore Cache Storage errors
  }
}

export function initAutoUpdate(): void {
  if (initialized) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (import.meta.env.DEV) return;
  if (
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:'
  ) {
    return;
  }

  initialized = true;

  // Strip any stale or one-shot ?_bv= query param immediately so share links stay clean.
  const landedWithVersion = stripVersionParamFromAddressBar();

  const currentBuildId =
    typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : '';
  if (!currentBuildId) return;

  const baseUrl = (import.meta.env.BASE_URL || '/').endsWith('/')
    ? import.meta.env.BASE_URL || '/'
    : `${import.meta.env.BASE_URL}/`;

  let checking = false;
  let reloading = false;

  const checkForUpdate = async (): Promise<void> => {
    if (checking || reloading) return;
    checking = true;

    try {
      const response = await fetch(`${baseUrl}version.json?t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!response.ok) return;

      const remote = (await response.json()) as { buildId?: unknown };
      const remoteBuildId =
        typeof remote?.buildId === 'string' ? remote.buildId.trim() : '';

      if (!remoteBuildId || remoteBuildId === currentBuildId) {
        return;
      }

      const guardKey = `${RELOAD_GUARD_PREFIX}${remoteBuildId}`;
      if (
        safeGetSessionItem(guardKey) === '1' ||
        landedWithVersion === remoteBuildId
      ) {
        return;
      }

      reloading = true;
      safeSetSessionItem(guardKey, '1');

      await clearCacheStorage();

      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('_bv', remoteBuildId);
      window.location.replace(nextUrl.toString());
    } catch {
      // Ignore transient network / offline errors
    } finally {
      checking = false;
    }
  };

  window.setTimeout(() => {
    void checkForUpdate();
  }, BOOT_DELAY_MS);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdate();
    }
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForUpdate();
    }
  }, CHECK_INTERVAL_MS);
}
