import { Capacitor } from '@capacitor/core';
import {
  getRemoteAssetOrigin,
  isDynamicImageryMode,
  isNativeCapacitor,
  normalizeAssetRelativePath,
  toCanonicalAssetPath,
} from './nativePlatform';

export const MANUSCRIPT_CACHE_NAME = 'sources-bible-manuscripts-v1';
export const OFFLINE_PACKS_META_STORAGE_KEY = 'sb_offline_packs_meta_v1';
const RECENT_CACHE_LRU_STORAGE_KEY = 'sb_recent_manuscript_cache_v1';
const CACHE_KEY_ORIGIN = 'https://sources-bible.offline';
const DOWNLOAD_CONCURRENCY = 4;
const MAX_RECENT_LRU_ENTRIES = 60;
const MAX_IN_MEMORY_BLOB_URLS = 96;

export type OfflinePackId = 'highlights' | 'vaticanus' | 'sinaiticus' | 'leningrad';

export type OfflinePackStatus = 'idle' | 'downloading' | 'paused' | 'complete' | 'error';

export interface OfflinePackState {
  id: OfflinePackId;
  title: string;
  subtitle: string;
  era: string;
  estimatedMb: number;
  totalFiles: number;
  downloadedFiles: number;
  bytesDownloaded: number;
  status: OfflinePackStatus;
  error?: string;
}

interface PackDefinition {
  id: OfflinePackId;
  title: string;
  subtitle: string;
  era: string;
  estimatedMb: number;
  defaultTotalFiles: number;
  manifestPath?: string;
  staticFiles?: readonly string[];
}

interface CodexFolioManifestJson {
  codexId?: string;
  totalFolios?: number;
  folios?: Array<{
    folio?: string;
    imagePath?: string;
  }>;
}

interface CapFilesystemPlugin {
  writeFile(options: {
    path: string;
    data: string;
    directory?: string;
    recursive?: boolean;
  }): Promise<{ uri: string }>;
  getUri(options: { path: string; directory?: string }): Promise<{ uri: string }>;
  deleteFile(options: { path: string; directory?: string }): Promise<void>;
}

const HIGHLIGHTS_CURATED_PATHS: readonly string[] = [
  // Codex Vaticanus (9 iconic folios)
  '/images/vaticanus/p_1235.jpg', // Matthew 1
  '/images/vaticanus/p_1303.jpg', // Mark 16:8 ending
  '/images/vaticanus/p_1307.jpg', // Luke 2
  '/images/vaticanus/p_1349.jpg', // Luke 24 - John 1:14
  '/images/vaticanus/p_1350.jpg', // John 1:14-41
  '/images/vaticanus/p_1453.jpg', // Romans 8
  '/images/vaticanus/p_1472.jpg', // 1 Corinthians 13
  '/images/vaticanus/p_1512.jpg', // Hebrews 1
  '/images/vaticanus/p_1518.jpg', // Hebrews 9:14 lacuna
  // Leningrad Codex (6 iconic folios)
  '/images/leningrad/folio_001v.jpg', // Genesis 1
  '/images/leningrad/folio_043r.jpg', // Exodus 20
  '/images/leningrad/folio_103r.jpg', // Deuteronomy 6 Shema
  '/images/leningrad/folio_241r.jpg', // Isaiah 53
  '/images/leningrad/folio_312v.jpg', // 1 Chronicles
  '/images/leningrad/folio_369v.jpg', // Psalm 23
  // Codex Sinaiticus (7 iconic folios)
  '/images/sinaiticus/folio_200r.jpg', // Matthew 1
  '/images/sinaiticus/folio_228r.jpg', // Mark 16
  '/images/sinaiticus/folio_247r.jpg', // John 1
  '/images/sinaiticus/folio_264r.jpg', // Romans 8
  '/images/sinaiticus/folio_289r.jpg', // Hebrews 1
  '/images/sinaiticus/folio_291v.jpg', // Hebrews 9:15 bridge
  '/images/sinaiticus/folio_333v.jpg', // Revelation 21-22
  // Dead Sea Scrolls & Key Early Witnesses (6 iconic plates)
  '/images/dss/1qisa-a/col_01.jpg',
  '/images/dss/1qisa-a/col_44.jpg',
  '/images/manuscripts/ketef-hinnom.jpg',
  '/images/manuscripts/nash-papyrus.jpg',
  '/images/manuscripts/p52.jpg',
  '/images/manuscripts/1qisa-a.jpg',
];

const PACK_DEFINITIONS: readonly PackDefinition[] = [
  {
    id: 'highlights',
    title: 'Essential Highlights Pack',
    subtitle: '28 iconic OT & NT folios across Vaticanus, Leningrad, Sinaiticus & DSS',
    era: '3rd BCE – 1008 CE',
    estimatedMb: 5,
    defaultTotalFiles: HIGHLIGHTS_CURATED_PATHS.length,
    staticFiles: HIGHLIGHTS_CURATED_PATHS,
  },
  {
    id: 'vaticanus',
    title: 'Codex Vaticanus (NT)',
    subtitle: 'All 284 New Testament folios (Matthew through Hebrews 9:14)',
    era: 'c. 300–325 CE',
    estimatedMb: 46,
    defaultTotalFiles: 284,
    manifestPath: '/bible-text/codex-vaticanus-folios.json',
  },
  {
    id: 'sinaiticus',
    title: 'Codex Sinaiticus (NT)',
    subtitle: 'All 266 complete New Testament folios (Matthew to Revelation)',
    era: 'c. 330–360 CE',
    estimatedMb: 49,
    defaultTotalFiles: 266,
    manifestPath: '/bible-text/codex-sinaiticus-folios.json',
  },
  {
    id: 'leningrad',
    title: 'Leningrad Codex (OT)',
    subtitle: 'All 920 complete Hebrew Bible folios (Torah, Prophets, Writings)',
    era: '1008 CE',
    estimatedMb: 138,
    defaultTotalFiles: 920,
    manifestPath: '/bible-text/leningrad-codex-folios.json',
  },
];

const PACK_DEF_BY_ID = new Map<OfflinePackId, PackDefinition>(
  PACK_DEFINITIONS.map((def) => [def.id, def]),
);

const resolvedBlobUrlCache = new Map<string, string>();
const knownCachedPaths = new Set<string>();
const resolvedManifestFiles = new Map<OfflinePackId, string[]>();
const manifestLoadPromises = new Map<OfflinePackId, Promise<string[]>>();

const stateListeners = new Set<(packs: OfflinePackState[]) => void>();
const completionListeners = new Set<(pack: OfflinePackState) => void>();
let completionCallback: ((pack: OfflinePackState) => void) | null = null;

interface ActiveTransfer {
  controller: AbortController;
  reason: 'running' | 'paused' | 'cancelled';
}

const activeTransfers = new Map<OfflinePackId, ActiveTransfer>();
const activeDownloadPromises = new Map<OfflinePackId, Promise<void>>();
const inflightObjectUrlRequests = new Map<string, Promise<string | null>>();

let capFsPromise: Promise<CapFilesystemPlugin | null> | null = null;
let hydratePromise: Promise<OfflinePackState[]> | null = null;

function createInitialPackState(def: PackDefinition): OfflinePackState {
  return {
    id: def.id,
    title: def.title,
    subtitle: def.subtitle,
    era: def.era,
    estimatedMb: def.estimatedMb,
    totalFiles: def.defaultTotalFiles,
    downloadedFiles: 0,
    bytesDownloaded: 0,
    status: 'idle',
  };
}

function loadInitialPacksFromStorage(): Map<OfflinePackId, OfflinePackState> {
  const map = new Map<OfflinePackId, OfflinePackState>();
  for (const def of PACK_DEFINITIONS) {
    map.set(def.id, createInitialPackState(def));
  }

  if (typeof localStorage === 'undefined') {
    return map;
  }

  try {
    const raw = localStorage.getItem(OFFLINE_PACKS_META_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return map;

    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<OfflinePackState>;
      if (!rec.id || !PACK_DEF_BY_ID.has(rec.id)) continue;
      const base = map.get(rec.id)!;
      const restoredStatus: OfflinePackStatus =
        rec.status === 'downloading'
          ? 'paused'
          : rec.status === 'paused' ||
              rec.status === 'complete' ||
              rec.status === 'error' ||
              rec.status === 'idle'
            ? rec.status
            : 'idle';

      map.set(rec.id, {
        ...base,
        totalFiles:
          typeof rec.totalFiles === 'number' && rec.totalFiles > 0
            ? rec.totalFiles
            : base.totalFiles,
        downloadedFiles:
          typeof rec.downloadedFiles === 'number' && rec.downloadedFiles >= 0
            ? rec.downloadedFiles
            : 0,
        bytesDownloaded:
          typeof rec.bytesDownloaded === 'number' && rec.bytesDownloaded >= 0
            ? rec.bytesDownloaded
            : 0,
        status: restoredStatus,
        error: typeof rec.error === 'string' ? rec.error : undefined,
      });
    }
  } catch {
    // Ignore corrupt localStorage entries
  }

  return map;
}

const packStates = loadInitialPacksFromStorage();

function clonePacksSnapshot(): OfflinePackState[] {
  return PACK_DEFINITIONS.map((def) => {
    const st = packStates.get(def.id) || createInitialPackState(def);
    return { ...st };
  });
}

function persistPackMeta(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(OFFLINE_PACKS_META_STORAGE_KEY, JSON.stringify(clonePacksSnapshot()));
  } catch {
    // Ignore storage quota errors
  }
}

function emitStateChange(): void {
  const snapshot = clonePacksSnapshot();
  persistPackMeta();
  for (const listener of stateListeners) {
    try {
      listener(snapshot);
    } catch {
      // Isolate subscriber errors
    }
  }
}

function buildLocalPublicUrl(canonicalPath: string): string {
  const rel = normalizeAssetRelativePath(canonicalPath);
  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalizedBase}${rel}`;
}

function buildImageFetchUrl(canonicalPath: string): string {
  const rel = normalizeAssetRelativePath(canonicalPath);
  if (isDynamicImageryMode()) {
    return `${getRemoteAssetOrigin()}/${rel}`;
  }
  return buildLocalPublicUrl(canonicalPath);
}

function getCacheKeyUrl(canonicalPath: string): string {
  return `${CACHE_KEY_ORIGIN}${canonicalPath}`;
}

function extractCanonicalPathFromCacheRequest(req: Request): string | null {
  try {
    const url = new URL(req.url);
    return toCanonicalAssetPath(url.pathname);
  } catch {
    return null;
  }
}

async function openManuscriptCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(MANUSCRIPT_CACHE_NAME);
  } catch {
    return null;
  }
}

async function tryLoadCapacitorFilesystem(): Promise<CapFilesystemPlugin | null> {
  if (!isNativeCapacitor()) return null;
  if (capFsPromise) return capFsPromise;

  capFsPromise = (async () => {
    try {
      const capGlobal = (
        globalThis as {
          Capacitor?: {
            isPluginAvailable?: (name: string) => boolean;
            Plugins?: { Filesystem?: CapFilesystemPlugin };
          };
        }
      ).Capacitor;

      if (capGlobal?.Plugins?.Filesystem) {
        return capGlobal.Plugins.Filesystem;
      }

      if (capGlobal?.isPluginAvailable && !capGlobal.isPluginAvailable('Filesystem')) {
        return null;
      }

      const moduleName = '@capacitor/' + 'filesystem';
      const mod = (await import(/* @vite-ignore */ moduleName)) as {
        Filesystem?: CapFilesystemPlugin;
      };
      return mod?.Filesystem ?? null;
    } catch {
      return null;
    }
  })();

  return capFsPromise;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to encode blob'));
    reader.readAsDataURL(blob);
  });
}

async function mirrorBlobToNativeFs(canonicalPath: string, blob: Blob): Promise<string | null> {
  const fs = await tryLoadCapacitorFilesystem();
  if (!fs) return null;
  try {
    const rel = normalizeAssetRelativePath(canonicalPath);
    const data = await blobToBase64(blob);
    const written = await fs.writeFile({
      path: `sb-manuscripts/${rel}`,
      data,
      directory: 'DATA',
      recursive: true,
    });
    if (written?.uri) {
      return Capacitor.convertFileSrc(written.uri);
    }
  } catch {
    // Graceful fallback to Cache API
  }
  return null;
}

async function tryReadNativeFsUri(canonicalPath: string): Promise<string | null> {
  const fs = await tryLoadCapacitorFilesystem();
  if (!fs) return null;
  try {
    const rel = normalizeAssetRelativePath(canonicalPath);
    const result = await fs.getUri({
      path: `sb-manuscripts/${rel}`,
      directory: 'DATA',
    });
    if (result?.uri) {
      return Capacitor.convertFileSrc(result.uri);
    }
  } catch {
    // Not stored in native FS
  }
  return null;
}

async function deleteNativeFsFile(canonicalPath: string): Promise<void> {
  const fs = await tryLoadCapacitorFilesystem();
  if (!fs) return;
  try {
    const rel = normalizeAssetRelativePath(canonicalPath);
    await fs.deleteFile({
      path: `sb-manuscripts/${rel}`,
      directory: 'DATA',
    });
  } catch {
    // Ignore missing file
  }
}

function setResolvedUrlInMemory(canonicalPath: string, objectUrl: string): void {
  if (!canonicalPath || !objectUrl) return;
  if (resolvedBlobUrlCache.has(canonicalPath)) {
    // Refresh insertion order for LRU
    const existing = resolvedBlobUrlCache.get(canonicalPath)!;
    if (existing === objectUrl) {
      resolvedBlobUrlCache.delete(canonicalPath);
      resolvedBlobUrlCache.set(canonicalPath, objectUrl);
      return;
    }
    if (existing.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(existing);
      } catch {
        // Ignore
      }
    }
    resolvedBlobUrlCache.delete(canonicalPath);
  }

  resolvedBlobUrlCache.set(canonicalPath, objectUrl);

  while (resolvedBlobUrlCache.size > MAX_IN_MEMORY_BLOB_URLS) {
    const oldest = resolvedBlobUrlCache.entries().next().value as [string, string] | undefined;
    if (!oldest) break;
    const [oldKey, oldVal] = oldest;
    resolvedBlobUrlCache.delete(oldKey);
    if (oldVal.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(oldVal);
      } catch {
        // Ignore
      }
    }
  }
}

function clearResolvedUrlFromMemory(canonicalPath: string): void {
  const existing = resolvedBlobUrlCache.get(canonicalPath);
  if (!existing) return;
  resolvedBlobUrlCache.delete(canonicalPath);
  if (existing.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(existing);
    } catch {
      // Ignore
    }
  }
}

function readRecentLruList(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_CACHE_LRU_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeRecentLruList(list: string[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(RECENT_CACHE_LRU_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

function isProtectedByAnyPack(canonicalPath: string): boolean {
  for (const def of PACK_DEFINITIONS) {
    const st = packStates.get(def.id);
    if (!st || st.status === 'idle') continue;
    const files = resolvedManifestFiles.get(def.id) || def.staticFiles;
    if (files && files.includes(canonicalPath)) {
      return true;
    }
  }
  return false;
}

async function resolvePackFiles(packId: OfflinePackId): Promise<string[]> {
  const cached = resolvedManifestFiles.get(packId);
  if (cached && cached.length > 0) return cached;

  const inflight = manifestLoadPromises.get(packId);
  if (inflight) return inflight;

  const def = PACK_DEF_BY_ID.get(packId);
  if (!def) return [];

  if (def.staticFiles) {
    const normalized = Array.from(new Set(def.staticFiles.map((p) => toCanonicalAssetPath(p))));
    resolvedManifestFiles.set(packId, normalized);
    return normalized;
  }

  const promise = (async () => {
    if (!def.manifestPath) return [];
    const localUrl = buildLocalPublicUrl(def.manifestPath);
    const remoteUrl = `${getRemoteAssetOrigin()}${def.manifestPath}`;

    let data: CodexFolioManifestJson | null = null;
    for (const url of [localUrl, remoteUrl]) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          data = (await res.json()) as CodexFolioManifestJson;
          break;
        }
      } catch {
        // Try fallback URL
      }
    }

    const rawPaths = (data?.folios ?? [])
      .map((f) => (f?.imagePath ? toCanonicalAssetPath(f.imagePath) : ''))
      .filter(Boolean);
    const deduped = Array.from(new Set(rawPaths));
    if (deduped.length > 0) {
      resolvedManifestFiles.set(packId, deduped);
      const existing = packStates.get(packId);
      if (existing && existing.totalFiles !== deduped.length) {
        packStates.set(packId, {
          ...existing,
          totalFiles: deduped.length,
        });
      }
    }
    return deduped;
  })();

  manifestLoadPromises.set(packId, promise);
  try {
    return await promise;
  } finally {
    manifestLoadPromises.delete(packId);
  }
}

function notifyPackCompleted(pack: OfflinePackState): void {
  const snapshot = { ...pack };
  if (completionCallback) {
    try {
      completionCallback(snapshot);
    } catch {
      // Ignore callback error
    }
  }
  for (const listener of completionListeners) {
    try {
      listener(snapshot);
    } catch {
      // Ignore listener error
    }
  }
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent('sb:offline-pack-complete', {
          detail: {
            packId: snapshot.id,
            pack: snapshot,
            eventKey: 'download_offline_pack',
          },
        }),
      );
    } catch {
      // Ignore
    }
  }
}

export function onOfflinePackCompleted(
  listener: (pack: OfflinePackState) => void,
): () => void {
  completionListeners.add(listener);
  return () => {
    completionListeners.delete(listener);
  };
}

export function setOfflinePackCompletedCallback(
  cb: ((pack: OfflinePackState) => void) | null,
): void {
  completionCallback = cb;
}

export function subscribeOfflineState(
  listener: (packs: OfflinePackState[]) => void,
): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

export function getOfflinePacksSnapshot(): OfflinePackState[] {
  return clonePacksSnapshot();
}

export function isPathKnownCachedSync(path: string): boolean {
  const canonical = toCanonicalAssetPath(path);
  if (!canonical) return false;
  return resolvedBlobUrlCache.has(canonical) || knownCachedPaths.has(canonical);
}

export function getCachedObjectUrlSync(path: string): string | null {
  const canonical = toCanonicalAssetPath(path);
  if (!canonical) return null;
  return resolvedBlobUrlCache.get(canonical) ?? null;
}

export async function ensureCachedObjectUrl(path: string): Promise<string | null> {
  const canonical = toCanonicalAssetPath(path);
  if (!canonical) return null;

  const inMem = resolvedBlobUrlCache.get(canonical);
  if (inMem) return inMem;

  const inflight = inflightObjectUrlRequests.get(canonical);
  if (inflight) return inflight;

  const task = (async (): Promise<string | null> => {
    const cache = await openManuscriptCache();
    if (cache) {
      try {
        const match =
          (await cache.match(getCacheKeyUrl(canonical))) || (await cache.match(canonical));
        if (match) {
          knownCachedPaths.add(canonical);
          const blob = await match.blob();
          const blobUrl = URL.createObjectURL(blob);
          setResolvedUrlInMemory(canonical, blobUrl);
          return blobUrl;
        }
      } catch {
        // Fall through
      }
    }

    const nativeUri = await tryReadNativeFsUri(canonical);
    if (nativeUri) {
      knownCachedPaths.add(canonical);
      setResolvedUrlInMemory(canonical, nativeUri);
      return nativeUri;
    }

    return null;
  })();

  inflightObjectUrlRequests.set(canonical, task);
  try {
    return await task;
  } finally {
    inflightObjectUrlRequests.delete(canonical);
  }
}

export async function cacheRecentManuscriptResponse(
  path: string,
  response: Response,
): Promise<string | null> {
  const canonical = toCanonicalAssetPath(path);
  if (!canonical || !response.ok) return null;

  try {
    const blob = await response.blob();
    if (!blob || blob.size === 0) return null;

    const cache = await openManuscriptCache();
    if (cache) {
      const headers = new Headers();
      headers.set('Content-Type', blob.type || 'image/jpeg');
      await cache.put(
        getCacheKeyUrl(canonical),
        new Response(blob, { status: 200, headers }),
      );
      knownCachedPaths.add(canonical);
    }

    const nativeUri = await mirrorBlobToNativeFs(canonical, blob);
    const localUrl = nativeUri || URL.createObjectURL(blob);
    setResolvedUrlInMemory(canonical, localUrl);

    // Track in on-demand LRU without evicting files owned by downloaded packs
    const lru = readRecentLruList().filter((item) => item !== canonical);
    lru.push(canonical);
    while (lru.length > MAX_RECENT_LRU_ENTRIES) {
      const candidate = lru.shift();
      if (!candidate) break;
      if (!isProtectedByAnyPack(candidate)) {
        if (cache) {
          await cache.delete(getCacheKeyUrl(candidate)).catch(() => false);
        }
        knownCachedPaths.delete(candidate);
        clearResolvedUrlFromMemory(candidate);
        await deleteNativeFsFile(candidate);
      }
    }
    writeRecentLruList(lru);

    return localUrl;
  } catch {
    return null;
  }
}

export async function hydrateOfflineState(): Promise<OfflinePackState[]> {
  if (hydratePromise) return hydratePromise;

  hydratePromise = (async () => {
    const cache = await openManuscriptCache();
    knownCachedPaths.clear();

    if (cache) {
      try {
        const keys = await cache.keys();
        for (const req of keys) {
          const canonical = extractCanonicalPathFromCacheRequest(req);
          if (canonical) {
            knownCachedPaths.add(canonical);
          }
        }
      } catch {
        // Ignore cache enumeration errors
      }
    }

    // Resolve pack file lists in parallel so counts verify accurately against cache
    await Promise.all(
      PACK_DEFINITIONS.map(async (def) => {
        const current = packStates.get(def.id) || createInitialPackState(def);
        // Only eagerly fetch heavy codex JSONs if the pack has progress or we're checking verification
        const shouldLoadManifest =
          Boolean(def.staticFiles) ||
          current.status !== 'idle' ||
          knownCachedPaths.size > 0;
        if (!shouldLoadManifest) return;

        const files = await resolvePackFiles(def.id);
        if (files.length === 0) return;

        const presentCount = files.reduce(
          (acc, f) => (knownCachedPaths.has(f) ? acc + 1 : acc),
          0,
        );

        let nextStatus = current.status;
        if (!activeTransfers.has(def.id)) {
          if (presentCount >= files.length && files.length > 0) {
            nextStatus = 'complete';
          } else if (current.status === 'complete' && presentCount < files.length) {
            nextStatus = presentCount > 0 ? 'paused' : 'idle';
          } else if (current.status === 'downloading') {
            nextStatus = presentCount > 0 ? 'paused' : 'idle';
          }
        }

        packStates.set(def.id, {
          ...current,
          totalFiles: files.length,
          downloadedFiles: presentCount,
          bytesDownloaded:
            presentCount === 0
              ? 0
              : current.bytesDownloaded > 0
                ? current.bytesDownloaded
                : Math.round(
                    (presentCount / files.length) * def.estimatedMb * 1024 * 1024,
                  ),
          status: nextStatus,
        });
      }),
    );

    // Warm small Highlights pack blob URLs for instant offline synchronous rendering
    const highlightsFiles = resolvedManifestFiles.get('highlights') || [];
    for (const file of highlightsFiles) {
      if (knownCachedPaths.has(file) && !resolvedBlobUrlCache.has(file)) {
        void ensureCachedObjectUrl(file);
      }
    }

    emitStateChange();
    return clonePacksSnapshot();
  })();

  try {
    return await hydratePromise;
  } finally {
    hydratePromise = null;
  }
}

function readTransferReason(transfer: ActiveTransfer): ActiveTransfer['reason'] {
  return transfer.reason;
}

export async function downloadPack(packId: OfflinePackId): Promise<void> {
  const existingPromise = activeDownloadPromises.get(packId);
  if (existingPromise) return existingPromise;

  const def = PACK_DEF_BY_ID.get(packId);
  if (!def) return;

  const run = (async () => {
    const controller = new AbortController();
    const transfer: ActiveTransfer = { controller, reason: 'running' };
    activeTransfers.set(packId, transfer);

    const prevState = packStates.get(packId) || createInitialPackState(def);
    packStates.set(packId, {
      ...prevState,
      status: 'downloading',
      error: undefined,
    });
    emitStateChange();

    const files = await resolvePackFiles(packId);
    if (files.length === 0) {
      activeTransfers.delete(packId);
      packStates.set(packId, {
        ...(packStates.get(packId) || prevState),
        status: 'error',
        error: 'Could not load manuscript folio manifest.',
      });
      emitStateChange();
      return;
    }

    const cache = await openManuscriptCache();
    if (!cache) {
      activeTransfers.delete(packId);
      packStates.set(packId, {
        ...(packStates.get(packId) || prevState),
        totalFiles: files.length,
        status: 'error',
        error: 'Offline browser cache is unavailable in this environment.',
      });
      emitStateChange();
      return;
    }

    // Scan already-cached files first so pause/resume skips completed folios
    const missingFiles: string[] = [];
    let completedCount = 0;
    let totalBytes = 0;

    for (const canonicalPath of files) {
      if (transfer.reason !== 'running' || controller.signal.aborted) break;
      try {
        const hit =
          (await cache.match(getCacheKeyUrl(canonicalPath))) ||
          (await cache.match(canonicalPath));
        if (hit) {
          knownCachedPaths.add(canonicalPath);
          const lenHeader = hit.headers.get('Content-Length');
          const bytes = lenHeader ? Number(lenHeader) : 0;
          totalBytes += Number.isFinite(bytes) && bytes > 0 ? bytes : 155_000;
          completedCount++;
        } else {
          missingFiles.push(canonicalPath);
        }
      } catch {
        missingFiles.push(canonicalPath);
      }
    }

    if (transfer.reason !== 'running' || controller.signal.aborted) {
      activeTransfers.delete(packId);
      return;
    }

    packStates.set(packId, {
      ...(packStates.get(packId) || prevState),
      totalFiles: files.length,
      downloadedFiles: completedCount,
      bytesDownloaded: totalBytes,
      status: 'downloading',
      error: undefined,
    });
    emitStateChange();

    if (missingFiles.length === 0) {
      activeTransfers.delete(packId);
      const doneState: OfflinePackState = {
        ...(packStates.get(packId) || prevState),
        totalFiles: files.length,
        downloadedFiles: files.length,
        bytesDownloaded: totalBytes,
        status: 'complete',
        error: undefined,
      };
      packStates.set(packId, doneState);
      emitStateChange();
      notifyPackCompleted(doneState);
      return;
    }

    let cursor = 0;
    let lastEmitAt = 0;
    let firstError: string | null = null;

    const flushProgress = (force = false) => {
      if (transfer.reason !== 'running') return;
      const now = Date.now();
      if (!force && now - lastEmitAt < 140) return;
      lastEmitAt = now;
      const current = packStates.get(packId) || prevState;
      packStates.set(packId, {
        ...current,
        totalFiles: files.length,
        downloadedFiles: completedCount,
        bytesDownloaded: totalBytes,
        status: 'downloading',
        error: undefined,
      });
      emitStateChange();
    };

    const worker = async () => {
      while (cursor < missingFiles.length) {
        if (transfer.reason !== 'running' || controller.signal.aborted) return;
        const idx = cursor++;
        const canonicalPath = missingFiles[idx];
        if (!canonicalPath) return;

        const fetchUrl = buildImageFetchUrl(canonicalPath);
        try {
          const response = await fetch(fetchUrl, { signal: controller.signal });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status} fetching ${canonicalPath}`);
          }
          const blob = await response.blob();
          if (transfer.reason !== 'running' || controller.signal.aborted) return;

          const headers = new Headers();
          headers.set('Content-Type', blob.type || 'image/jpeg');
          headers.set('Content-Length', String(blob.size));
          await cache.put(
            getCacheKeyUrl(canonicalPath),
            new Response(blob, { status: 200, headers }),
          );
          knownCachedPaths.add(canonicalPath);

          if (packId === 'highlights') {
            const nativeUri = await mirrorBlobToNativeFs(canonicalPath, blob);
            setResolvedUrlInMemory(canonicalPath, nativeUri || URL.createObjectURL(blob));
          } else {
            void mirrorBlobToNativeFs(canonicalPath, blob);
          }

          completedCount++;
          totalBytes += blob.size;
          flushProgress(false);
        } catch (err) {
          if (controller.signal.aborted || transfer.reason !== 'running') {
            return;
          }
          firstError =
            err instanceof Error ? err.message : 'Network error downloading manuscript pack';
          controller.abort();
          return;
        }
      }
    };

    const workerCount = Math.min(DOWNLOAD_CONCURRENCY, missingFiles.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    const endReason = readTransferReason(transfer);
    activeTransfers.delete(packId);

    if (endReason === 'paused') {
      const current = packStates.get(packId) || prevState;
      packStates.set(packId, {
        ...current,
        totalFiles: files.length,
        downloadedFiles: completedCount,
        bytesDownloaded: totalBytes,
        status: 'paused',
        error: undefined,
      });
      emitStateChange();
      return;
    }

    if (endReason === 'cancelled') {
      return;
    }

    if (firstError) {
      const current = packStates.get(packId) || prevState;
      packStates.set(packId, {
        ...current,
        totalFiles: files.length,
        downloadedFiles: completedCount,
        bytesDownloaded: totalBytes,
        status: 'error',
        error: firstError,
      });
      emitStateChange();
      return;
    }

    const doneState: OfflinePackState = {
      ...(packStates.get(packId) || prevState),
      totalFiles: files.length,
      downloadedFiles: completedCount,
      bytesDownloaded: totalBytes,
      status: completedCount >= files.length ? 'complete' : 'paused',
      error: undefined,
    };
    packStates.set(packId, doneState);
    emitStateChange();

    if (doneState.status === 'complete') {
      notifyPackCompleted(doneState);
    }
  })();

  activeDownloadPromises.set(packId, run);
  try {
    await run;
  } finally {
    activeDownloadPromises.delete(packId);
  }
}

export function pausePack(packId: OfflinePackId): void {
  const transfer = activeTransfers.get(packId);
  if (transfer) {
    transfer.reason = 'paused';
    transfer.controller.abort();
  }
  const current = packStates.get(packId);
  if (current && current.status === 'downloading') {
    packStates.set(packId, {
      ...current,
      status: 'paused',
      error: undefined,
    });
    emitStateChange();
  }
}

async function removePackExclusiveFiles(packId: OfflinePackId): Promise<void> {
  const files = await resolvePackFiles(packId);
  if (files.length === 0) return;

  const protectedFiles = new Set<string>();
  for (const def of PACK_DEFINITIONS) {
    if (def.id === packId) continue;
    const other = packStates.get(def.id);
    if (!other || other.status === 'idle') continue;
    const otherFiles = await resolvePackFiles(def.id);
    for (const f of otherFiles) {
      protectedFiles.add(f);
    }
  }

  const cache = await openManuscriptCache();
  for (const canonicalPath of files) {
    if (protectedFiles.has(canonicalPath)) continue;
    if (cache) {
      await cache.delete(getCacheKeyUrl(canonicalPath)).catch(() => false);
      await cache.delete(canonicalPath).catch(() => false);
    }
    knownCachedPaths.delete(canonicalPath);
    clearResolvedUrlFromMemory(canonicalPath);
    await deleteNativeFsFile(canonicalPath);
  }
}

export async function cancelPack(packId: OfflinePackId): Promise<void> {
  const transfer = activeTransfers.get(packId);
  if (transfer) {
    transfer.reason = 'cancelled';
    transfer.controller.abort();
    const pending = activeDownloadPromises.get(packId);
    if (pending) {
      await pending.catch(() => {});
    }
  }

  const def = PACK_DEF_BY_ID.get(packId);
  if (!def) return;

  const prev = packStates.get(packId) || createInitialPackState(def);
  packStates.set(packId, {
    ...prev,
    downloadedFiles: 0,
    bytesDownloaded: 0,
    status: 'idle',
    error: undefined,
  });
  emitStateChange();

  await removePackExclusiveFiles(packId);
}

export async function deletePack(packId: OfflinePackId): Promise<void> {
  await cancelPack(packId);
}

export async function clearAllOfflineImagery(): Promise<void> {
  for (const [packId, transfer] of activeTransfers.entries()) {
    transfer.reason = 'cancelled';
    transfer.controller.abort();
    activeTransfers.delete(packId);
  }

  await Promise.all(
    Array.from(activeDownloadPromises.values()).map((p) => p.catch(() => {})),
  );

  for (const [key, val] of resolvedBlobUrlCache.entries()) {
    if (val.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(val);
      } catch {
        // Ignore
      }
    }
    resolvedBlobUrlCache.delete(key);
  }
  knownCachedPaths.clear();

  if (typeof caches !== 'undefined') {
    await caches.delete(MANUSCRIPT_CACHE_NAME).catch(() => false);
  }

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(OFFLINE_PACKS_META_STORAGE_KEY);
      localStorage.removeItem(RECENT_CACHE_LRU_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  for (const def of PACK_DEFINITIONS) {
    const existing = resolvedManifestFiles.get(def.id);
    const base = createInitialPackState(def);
    packStates.set(def.id, {
      ...base,
      totalFiles: existing?.length || def.defaultTotalFiles,
    });
  }

  emitStateChange();
}
