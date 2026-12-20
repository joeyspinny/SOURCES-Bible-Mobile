import { Capacitor } from '@capacitor/core';

export type NativePlatform = 'ios' | 'android' | 'web';

export const DEFAULT_REMOTE_ASSET_ORIGIN = 'https://sources-bible-mobile.pages.dev';
export const NATIVE_OAUTH_CALLBACK_SCHEME = 'sourcesbible://auth/callback';

const REMOTE_MANUSCRIPT_DIR_RE =
  /^(?:\/images\/(?:vaticanus|leningrad|sinaiticus|dss|manuscripts)\/|\/pixel-map\/[^/]+\/)/i;

/**
 * Returns true when running inside a native Capacitor iOS/Android shell.
 */
export function isNativeCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Returns the active runtime platform ('ios' | 'android' | 'web').
 */
export function getNativePlatform(): NativePlatform {
  try {
    const platform = Capacitor.getPlatform();
    if (platform === 'ios' || platform === 'android') {
      return platform;
    }
  } catch {
    // Fallback to web
  }
  return 'web';
}

/**
 * Origin serving heavy manuscript imagery for native / dynamic builds.
 */
export function getRemoteAssetOrigin(): string {
  const configured = (import.meta.env.VITE_REMOTE_ASSET_ORIGIN as string | undefined)?.trim();
  const origin = configured || DEFAULT_REMOTE_ASSET_ORIGIN;
  return origin.replace(/\/+$/, '');
}

let latchedQueryDynamicImagery = false;

function checkAndLatchQueryDynamicImagery(): boolean {
  if (latchedQueryDynamicImagery) return true;
  if (typeof window !== 'undefined' && window.location?.search) {
    try {
      const params = new URLSearchParams(window.location.search);
      const dynamicFlag = params.get('dynamicImagery');
      const nativeFlag = params.get('native');
      if (
        dynamicFlag === '1' ||
        dynamicFlag === 'true' ||
        nativeFlag === '1' ||
        nativeFlag === 'true'
      ) {
        latchedQueryDynamicImagery = true;
        return true;
      }
    } catch {
      // Ignore malformed query strings
    }
  }
  return false;
}

checkAndLatchQueryDynamicImagery();

/**
 * True when heavy manuscript imagery should load dynamically over HTTPS (with
 * local offline cache priority) rather than expecting files in the app bundle.
 */
export function isDynamicImageryMode(): boolean {
  if (isNativeCapacitor()) return true;

  if (import.meta.env.VITE_DYNAMIC_IMAGERY === 'true') {
    return true;
  }

  return checkAndLatchQueryDynamicImagery();
}

/**
 * Normalizes a local public asset path into a relative path without leading slash
 * or Vite BASE_URL prefix (e.g. "images/vaticanus/p_1235.jpg").
 */
export function normalizeAssetRelativePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return '';

  const remoteOrigin = getRemoteAssetOrigin();
  let working = trimmed;
  if (working.startsWith(remoteOrigin)) {
    working = working.slice(remoteOrigin.length);
  }

  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  if (normalizedBase !== '/' && working.startsWith(normalizedBase)) {
    working = working.slice(normalizedBase.length);
  }

  return working.replace(/^\.?\//, '').replace(/^\/+/, '');
}

/**
 * Canonical leading-slash path (e.g. "/images/vaticanus/p_1235.jpg").
 */
export function toCanonicalAssetPath(path: string): string {
  const rel = normalizeAssetRelativePath(path);
  return rel ? `/${rel}` : '';
}

/**
 * Returns true if the asset path targets heavy manuscript folio directories
 * or per-book pixel-map shards that are stripped from native binaries and
 * served dynamically / offline-cached (while keeping /pixel-map/manifest.json
 * and /images/scroll-ui/ bundled locally).
 */
export function isRemoteManuscriptAsset(path: string): boolean {
  if (!path) return false;
  const trimmed = path.trim();
  if (!trimmed) return false;

  if (/^(data:|blob:|mailto:|tel:|#|capacitor:|file:)/i.test(trimmed)) {
    return false;
  }

  let candidate = trimmed;
  if (/^(https?:|\/\/)/i.test(candidate)) {
    const remoteOrigin = getRemoteAssetOrigin();
    if (candidate.startsWith(remoteOrigin)) {
      candidate = candidate.slice(remoteOrigin.length);
    } else {
      return false;
    }
  }

  const withoutQuery = candidate.split(/[?#]/)[0] || '';
  const rel = normalizeAssetRelativePath(withoutQuery);
  const canonical = `/${rel}`;
  if (canonical.toLowerCase() === '/pixel-map/manifest.json') {
    return false;
  }
  return REMOTE_MANUSCRIPT_DIR_RE.test(canonical);
}
