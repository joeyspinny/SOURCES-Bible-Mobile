import {
  getRemoteAssetOrigin,
  isDynamicImageryMode,
  isRemoteManuscriptAsset,
  normalizeAssetRelativePath,
  toCanonicalAssetPath,
} from './nativePlatform';
import {
  cacheRecentManuscriptResponse,
  ensureCachedObjectUrl,
  getCachedObjectUrlSync,
  isPathKnownCachedSync,
} from './offlineImageryManager';

/**
 * Resolves a local public asset path (e.g. "/images/...", "/models/...",
 * "/pixel-map/...", "/bible-text/...", "/lexicon/...", "/search-index/...")
 * against Vite's configured `import.meta.env.BASE_URL` so the app works both
 * at root ("/") and under any GitHub Pages repository subpath ("/<repo>/").
 *
 * In native / dynamic-imagery mode, heavy manuscript images
 * (`/images/vaticanus/`, `/images/leningrad/`, `/images/sinaiticus/`,
 * `/images/dss/`, `/images/manuscripts/`) resolve from the in-memory offline
 * blob cache if downloaded, or dynamically over HTTPS from `getRemoteAssetOrigin()`.
 *
 * External URLs (`http://`, `https://`, `//`), data/blob URIs, fragment refs,
 * and paths already prefixed with `BASE_URL` are returned untouched.
 */
export function assetUrl(path: string): string {
  if (!path) return '';
  const trimmed = path.trim();
  if (!trimmed) return '';

  if (/^(https?:|data:|blob:|mailto:|tel:|\/\/|#|capacitor:|file:)/i.test(trimmed)) {
    return trimmed;
  }

  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const relativePath = normalizeAssetRelativePath(trimmed);

  if (isDynamicImageryMode() && isRemoteManuscriptAsset(trimmed)) {
    const canonical = toCanonicalAssetPath(trimmed);
    const cachedSync = getCachedObjectUrlSync(canonical);
    if (cachedSync) {
      return cachedSync;
    }
    if (isPathKnownCachedSync(canonical)) {
      void ensureCachedObjectUrl(canonical);
    }
    return `${getRemoteAssetOrigin()}/${relativePath}`;
  }

  if (normalizedBase !== '/' && trimmed.startsWith(normalizedBase)) {
    return trimmed;
  }

  return `${normalizedBase}${relativePath}`;
}

/**
 * Asynchronously resolves a manuscript asset URL: checks local Cache API /
 * Capacitor Filesystem first (populating the synchronous `blob:` URL map), and
 * if online fetches dynamically from CDN/origin and transparently caches
 * recently viewed folios in `sources-bible-manuscripts-v1`.
 */
export async function resolveManuscriptAssetUrl(path: string): Promise<string> {
  if (!path) return '';
  const trimmed = path.trim();
  if (!trimmed) return '';

  if (/^(https?:|data:|blob:|mailto:|tel:|\/\/|#|capacitor:|file:)/i.test(trimmed)) {
    return trimmed;
  }

  if (!isRemoteManuscriptAsset(trimmed)) {
    return assetUrl(trimmed);
  }

  const canonical = toCanonicalAssetPath(trimmed);
  const localCached = await ensureCachedObjectUrl(canonical);
  if (localCached) {
    return localCached;
  }

  const relativePath = normalizeAssetRelativePath(trimmed);
  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const networkUrl = isDynamicImageryMode()
    ? `${getRemoteAssetOrigin()}/${relativePath}`
    : `${normalizedBase}${relativePath}`;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return networkUrl;
  }

  try {
    const response = await fetch(networkUrl);
    if (!response.ok) {
      return networkUrl;
    }
    const cachedUrl = await cacheRecentManuscriptResponse(canonical, response);
    return cachedUrl || networkUrl;
  } catch {
    return networkUrl;
  }
}
