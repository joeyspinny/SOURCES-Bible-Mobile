import { Capacitor } from '@capacitor/core';
import {
  getCampaignVoterUid,
  getStoredContributorName,
  sanitizeContributorName,
  setStoredContributorName,
} from './campaignApi';
import { OPS_WORKER_URL } from './dailyGamesApi';

export const OPS_BASE = OPS_WORKER_URL;
export const AUTH_TOKEN_STORAGE_KEY = 'sb_auth_token_v1';
export const FIRST_ACTION_LOGIN_PROMPTED_KEY = 'sb_first_action_login_prompted_v1';
export const ENGAGEMENT_CACHE_STORAGE_KEY = 'sb_engagement_state_cache_v1';
export const NOTIFICATIONS_CACHE_STORAGE_KEY = 'sb_notifications_cache_v1';
export const LEADERBOARD_OPTIN_CACHE_KEY = 'sb_leaderboard_optin_v1';
export const NATIVE_OAUTH_CALLBACK_SCHEME = 'sourcesbible://auth/callback';

export type AuthProviderId = 'google' | 'github';

export interface AuthProvidersStatus {
  ok: boolean;
  providers: {
    google: boolean;
    github: boolean;
    magicLink: boolean;
  };
  nativeCallbackScheme: string;
  authOptional: boolean;
}

export interface AuthUser {
  id: string;
  provider: 'google' | 'github' | 'email' | string;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  showOnLeaderboard: boolean;
  xp: number;
  tierLevel: number;
  createdAt?: string;
}

export type TierLevel = 1 | 2 | 3 | 4 | 5;

export interface TierDefinition {
  level: TierLevel;
  id: string;
  name: string;
  minXp: number;
  requirement: string;
  unlockSummary: string;
}

export const ENGAGEMENT_TIERS: TierDefinition[] = [
  {
    level: 1,
    id: 'explorer',
    name: 'Explorer',
    minXp: 0,
    requirement: 'Start exploring',
    unlockSummary: 'Interact with the 3D Bible, manuscripts, Codex Reader, word taps, or search.',
  },
  {
    level: 2,
    id: 'witness',
    name: 'Witness',
    minXp: 100,
    requirement: '100+ XP or 2 validations',
    unlockSummary: 'Validate manuscript word mappings & approve clean verses.',
  },
  {
    level: 3,
    id: 'scribe',
    name: 'Scribe',
    minXp: 250,
    requirement: '250+ XP or 1 proposed fix',
    unlockSummary: 'Suggest novel mapping fixes or share product feedback.',
  },
  {
    level: 4,
    id: 'steward',
    name: 'Steward',
    minXp: 500,
    requirement: '500+ XP or 2 accepted fixes',
    unlockSummary: 'Earn accepted mapping fixes & save offline manuscript packs.',
  },
  {
    level: 5,
    id: 'co_creator',
    name: 'Co-Creator',
    minXp: 900,
    requirement: '900+ XP or accepted fix + acted-on feedback',
    unlockSummary: 'Highest tier: accepted mapping fixes + product feedback acted on.',
  },
];

export interface EngagementMilestone {
  key: string;
  label: string;
  description: string;
  xp: number;
  completed: boolean;
  count?: number;
  actionKey?: string;
  repeatable?: boolean;
}

export interface EngagementCounts {
  validations: number;
  proposedFixes: number;
  acceptedFixes: number;
  feedbackSubmitted: number;
  feedbackActedOn: number;
  offlinePacks: number;
  explorationActions: number;
}

export interface EngagementProfile {
  xp: number;
  tierLevel: TierLevel;
  tierName: string;
  nextTierLevel: TierLevel | null;
  nextTierName: string | null;
  nextTierMinXp: number | null;
  xpToNextTier: number;
  progressPct: number;
  isCoCreator: boolean;
  showOnLeaderboard: boolean;
  displayName: string | null;
  rank: number | null;
  unreadNotifications: number;
  counts: EngagementCounts;
  milestones: EngagementMilestone[];
}

export interface AuthMeResponse {
  ok: boolean;
  authenticated: boolean;
  user: AuthUser | null;
  engagement: EngagementProfile;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  displayName: string;
  tierLevel: TierLevel;
  tierName: string;
  xp: number;
  acceptedFixes: number;
  feedbackActedOn: number;
  validationsCount: number;
  isSelf?: boolean;
  isAnonymous?: boolean;
  showOnLeaderboard?: boolean;
}

export interface LeaderboardResponse {
  ok: boolean;
  entries: LeaderboardEntry[];
  self: LeaderboardEntry | null;
  totalParticipants?: number;
  totalOptedIn: number;
}

export type NotificationKind = 'mapping_accepted' | 'feedback_acted_on' | 'tier_up' | string;

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  deepLink: string | null;
  relatedId: string | null;
  xpAwarded: number;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  ok: boolean;
  unreadCount: number;
  notifications: AppNotification[];
}

export interface AuthEngagementSnapshot {
  loading: boolean;
  initialized: boolean;
  offline: boolean;
  authenticated: boolean;
  token: string | null;
  providers: AuthProvidersStatus;
  user: AuthUser | null;
  engagement: EngagementProfile;
  notifications: AppNotification[];
  unreadCount: number;
}

interface LocalEngagementCache {
  xp: number;
  completedKeys: string[];
  counts: EngagementCounts;
  showOnLeaderboard: boolean;
  displayName: string | null;
  serverProfile?: EngagementProfile | null;
  updatedAt: number;
}

const DEFAULT_PROVIDERS: AuthProvidersStatus = {
  ok: false,
  providers: {
    google: false,
    github: false,
    magicLink: true,
  },
  nativeCallbackScheme: NATIVE_OAUTH_CALLBACK_SCHEME,
  authOptional: true,
};

const MILESTONE_DEFINITIONS: Array<{
  key: string;
  label: string;
  description: string;
  xp: number;
  actionKey?: string;
  repeatable?: boolean;
}> = [
  {
    key: 'explore_3d_bible',
    label: 'Explore the 3D Scroll Galaxy',
    description: 'Open a Bible book in the cosmic constellation',
    xp: 15,
    actionKey: 'explore_3d_bible',
  },
  {
    key: 'open_manuscript',
    label: 'Inspect an Ancient Manuscript',
    description: 'View manuscript provenance or folio imagery',
    xp: 15,
    actionKey: 'open_manuscript',
  },
  {
    key: 'open_codex_reader',
    label: 'Read in the Continuous Codex',
    description: 'Open Vaticanus, Sinaiticus, or Leningrad Codex',
    xp: 15,
    actionKey: 'open_codex_reader',
  },
  {
    key: 'tap_original_word',
    label: 'Tap an Original Hebrew/Greek Word',
    description: 'Inspect original lexicon & manuscript alignment',
    xp: 15,
    actionKey: 'tap_original_word',
  },
  {
    key: 'run_unified_search',
    label: 'Search Across Traditions',
    description: 'Search a verse, book, or manuscript folio',
    xp: 15,
    actionKey: 'run_unified_search',
  },
  {
    key: 'read_5_minutes',
    label: 'Spend 5+ Minutes in Scripture',
    description: 'Unlock offline ancient manuscript packs',
    xp: 25,
    actionKey: 'read_5_minutes',
  },
  {
    key: 'validate_word',
    label: 'Validate Manuscript Mappings',
    description: 'Confirm or verify word boxes in Campaigns',
    xp: 15,
    actionKey: 'validate_word',
    repeatable: true,
  },
  {
    key: 'propose_mapping_fix',
    label: 'Suggest a Mapping Fix',
    description: 'Propose a refined word bounding box on a folio',
    xp: 30,
    actionKey: 'propose_mapping_fix',
    repeatable: true,
  },
  {
    key: 'submit_feedback',
    label: 'Share Product Feedback',
    description: 'Send annotated screenshot or voice note',
    xp: 20,
    actionKey: 'submit_feedback',
    repeatable: true,
  },
  {
    key: 'download_offline_pack',
    label: 'Save an Offline Manuscript Pack',
    description: 'Cache ancient scroll folios for offline study',
    xp: 30,
    actionKey: 'download_offline_pack',
  },
  {
    key: 'mapping_accepted',
    label: 'Mapping Fix Accepted',
    description: 'Your suggested word alignment earned consensus',
    xp: 50,
    repeatable: true,
  },
  {
    key: 'feedback_acted_on',
    label: 'Product Feedback Acted On',
    description: 'Your feedback shipped into SOURCES Bible (Co-Creator)',
    xp: 100,
    repeatable: true,
  },
];

const EVENT_XP_MAP: Record<string, number> = {
  explore_3d_bible: 15,
  open_manuscript: 15,
  open_codex_reader: 15,
  tap_original_word: 15,
  run_unified_search: 15,
  read_5_minutes: 25,
  validate_word: 15,
  approve_clean_verse: 25,
  propose_mapping_fix: 30,
  submit_feedback: 20,
  download_offline_pack: 30,
  mapping_accepted: 50,
  feedback_acted_on: 100,
};

const ONE_TIME_MILESTONES = new Set([
  'explore_3d_bible',
  'open_manuscript',
  'open_codex_reader',
  'tap_original_word',
  'run_unified_search',
  'read_5_minutes',
  'download_offline_pack',
]);

export function getOrCreateVoterUid(): string {
  return getCampaignVoterUid();
}

export function getTierForLevel(level: number): TierDefinition {
  const clamped = Math.max(1, Math.min(5, Math.round(level || 1))) as TierLevel;
  return ENGAGEMENT_TIERS.find((t) => t.level === clamped) ?? ENGAGEMENT_TIERS[0];
}

export function getStoredAuthToken(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    const trimmed = raw ? raw.trim() : '';
    return trimmed || null;
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (token && token.trim()) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token.trim());
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredAuthToken(): void {
  setStoredAuthToken(null);
}

export function shouldShowFirstActionLoginPrompt(): boolean {
  if (snapshot.authenticated || Boolean(getStoredAuthToken())) {
    return false;
  }
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(FIRST_ACTION_LOGIN_PROMPTED_KEY) !== '1';
  } catch {
    return false;
  }
}

export function markFirstActionLoginPromptSeen(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(FIRST_ACTION_LOGIN_PROMPTED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function readLocalCache(): LocalEngagementCache {
  const fallback: LocalEngagementCache = {
    xp: 0,
    completedKeys: [],
    counts: {
      validations: 0,
      proposedFixes: 0,
      acceptedFixes: 0,
      feedbackSubmitted: 0,
      feedbackActedOn: 0,
      offlinePacks: 0,
      explorationActions: 0,
    },
    showOnLeaderboard: false,
    displayName: getStoredContributorName(),
    serverProfile: null,
    updatedAt: 0,
  };
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(ENGAGEMENT_CACHE_STORAGE_KEY);
    const optRaw = window.localStorage.getItem(LEADERBOARD_OPTIN_CACHE_KEY);
    if (!raw) {
      if (optRaw === '1') fallback.showOnLeaderboard = true;
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<LocalEngagementCache>;
    return {
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      completedKeys: Array.isArray(parsed.completedKeys) ? parsed.completedKeys : [],
      counts: {
        ...fallback.counts,
        ...(parsed.counts ?? {}),
      },
      showOnLeaderboard:
        typeof parsed.showOnLeaderboard === 'boolean'
          ? parsed.showOnLeaderboard
          : optRaw === '1',
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName.trim()
          : getStoredContributorName(),
      serverProfile: parsed.serverProfile ?? null,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return fallback;
  }
}

function writeLocalCache(cache: LocalEngagementCache): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ENGAGEMENT_CACHE_STORAGE_KEY, JSON.stringify(cache));
    window.localStorage.setItem(LEADERBOARD_OPTIN_CACHE_KEY, cache.showOnLeaderboard ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function readCachedNotifications(): AppNotification[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AppNotification[]) : [];
  } catch {
    return [];
  }
}

function writeCachedNotifications(items: AppNotification[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(NOTIFICATIONS_CACHE_STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // ignore storage errors
  }
}

function computeTierFromStats(xp: number, counts: EngagementCounts): TierLevel {
  if (xp >= 900 || (counts.acceptedFixes >= 1 && counts.feedbackActedOn >= 1)) {
    return 5;
  }
  if (xp >= 500 || counts.acceptedFixes >= 2) {
    return 4;
  }
  if (xp >= 250 || counts.proposedFixes >= 1) {
    return 3;
  }
  if (xp >= 100 || counts.validations >= 2) {
    return 2;
  }
  return 1;
}

export function buildEngagementProfileFromLocal(
  cache: LocalEngagementCache,
  unreadNotifications = 0,
): EngagementProfile {
  const tierLevel = computeTierFromStats(cache.xp, cache.counts);
  const currentTier = getTierForLevel(tierLevel);
  const nextTier = tierLevel < 5 ? getTierForLevel(tierLevel + 1) : null;
  const currentFloor = currentTier.minXp;
  const nextMin = nextTier ? nextTier.minXp : currentTier.minXp;
  const xpToNextTier = nextTier ? Math.max(0, nextMin - cache.xp) : 0;
  const progressPct = nextTier
    ? Math.max(
        0,
        Math.min(100, Math.round(((cache.xp - currentFloor) / Math.max(1, nextMin - currentFloor)) * 100)),
      )
    : 100;

  const completedSet = new Set(cache.completedKeys);
  const milestones: EngagementMilestone[] = MILESTONE_DEFINITIONS.map((def) => {
    let count = completedSet.has(def.key) ? 1 : 0;
    if (def.key === 'validate_word') count = Math.max(count, cache.counts.validations);
    if (def.key === 'propose_mapping_fix') count = Math.max(count, cache.counts.proposedFixes);
    if (def.key === 'mapping_accepted') count = Math.max(count, cache.counts.acceptedFixes);
    if (def.key === 'submit_feedback') count = Math.max(count, cache.counts.feedbackSubmitted);
    if (def.key === 'feedback_acted_on') count = Math.max(count, cache.counts.feedbackActedOn);
    if (def.key === 'download_offline_pack') count = Math.max(count, cache.counts.offlinePacks);
    return {
      ...def,
      completed: completedSet.has(def.key) || count > 0,
      count,
    };
  });

  return {
    xp: cache.xp,
    tierLevel,
    tierName: currentTier.name,
    nextTierLevel: nextTier ? nextTier.level : null,
    nextTierName: nextTier ? nextTier.name : null,
    nextTierMinXp: nextTier ? nextTier.minXp : null,
    xpToNextTier,
    progressPct,
    isCoCreator: tierLevel === 5,
    showOnLeaderboard: cache.showOnLeaderboard,
    displayName: cache.displayName,
    rank: null,
    unreadNotifications,
    counts: { ...cache.counts },
    milestones,
  };
}

function normalizeServerProfile(
  raw: Partial<EngagementProfile> | null | undefined,
  fallbackCache: LocalEngagementCache,
): EngagementProfile {
  const local = buildEngagementProfileFromLocal(fallbackCache);
  if (!raw || typeof raw !== 'object') return local;

  const xp = typeof raw.xp === 'number' ? raw.xp : local.xp;
  const counts: EngagementCounts = {
    ...local.counts,
    ...(raw.counts ?? {}),
  };
  const tierLevel = (
    typeof raw.tierLevel === 'number' && raw.tierLevel >= 1 && raw.tierLevel <= 5
      ? raw.tierLevel
      : computeTierFromStats(xp, counts)
  ) as TierLevel;
  const tierDef = getTierForLevel(tierLevel);
  const nextTier = tierLevel < 5 ? getTierForLevel(tierLevel + 1) : null;

  const serverMilestonesByKey = new Map<string, Partial<EngagementMilestone>>();
  if (Array.isArray(raw.milestones)) {
    for (const m of raw.milestones) {
      if (m && typeof m.key === 'string') {
        serverMilestonesByKey.set(m.key, m);
      }
    }
  }

  const milestones: EngagementMilestone[] = MILESTONE_DEFINITIONS.map((def) => {
    const s = serverMilestonesByKey.get(def.key);
    const localMatch = local.milestones.find((m) => m.key === def.key);
    const completed = Boolean(s?.completed ?? localMatch?.completed);
    const count = typeof s?.count === 'number' ? s.count : localMatch?.count ?? (completed ? 1 : 0);
    return {
      ...def,
      completed,
      count,
    };
  });

  const nextMin =
    typeof raw.nextTierMinXp === 'number'
      ? raw.nextTierMinXp
      : nextTier
        ? nextTier.minXp
        : null;
  const xpToNext =
    typeof raw.xpToNextTier === 'number'
      ? raw.xpToNextTier
      : nextMin !== null
        ? Math.max(0, nextMin - xp)
        : 0;
  const progressPct =
    typeof raw.progressPct === 'number'
      ? Math.max(0, Math.min(100, raw.progressPct))
      : nextTier
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round(((xp - tierDef.minXp) / Math.max(1, nextTier.minXp - tierDef.minXp)) * 100),
            ),
          )
        : 100;

  return {
    xp,
    tierLevel,
    tierName: typeof raw.tierName === 'string' && raw.tierName ? raw.tierName : tierDef.name,
    nextTierLevel:
      typeof raw.nextTierLevel === 'number'
        ? (raw.nextTierLevel as TierLevel)
        : nextTier
          ? nextTier.level
          : null,
    nextTierName:
      typeof raw.nextTierName === 'string'
        ? raw.nextTierName
        : nextTier
          ? nextTier.name
          : null,
    nextTierMinXp: nextMin,
    xpToNextTier: xpToNext,
    progressPct,
    isCoCreator: typeof raw.isCoCreator === 'boolean' ? raw.isCoCreator : tierLevel === 5,
    showOnLeaderboard:
      typeof raw.showOnLeaderboard === 'boolean'
        ? raw.showOnLeaderboard
        : fallbackCache.showOnLeaderboard,
    displayName:
      typeof raw.displayName === 'string'
        ? raw.displayName
        : fallbackCache.displayName,
    rank: typeof raw.rank === 'number' ? raw.rank : null,
    unreadNotifications:
      typeof raw.unreadNotifications === 'number'
        ? raw.unreadNotifications
        : local.unreadNotifications,
    counts,
    milestones,
  };
}

const initialCache = readLocalCache();
const initialNotifications = readCachedNotifications();

let snapshot: AuthEngagementSnapshot = {
  loading: false,
  initialized: false,
  offline: false,
  authenticated: Boolean(getStoredAuthToken()),
  token: getStoredAuthToken(),
  providers: DEFAULT_PROVIDERS,
  user: null,
  engagement: initialCache.serverProfile
    ? normalizeServerProfile(initialCache.serverProfile, initialCache)
    : buildEngagementProfileFromLocal(
        initialCache,
        initialNotifications.filter((n) => !n.isRead).length,
      ),
  notifications: initialNotifications,
  unreadCount: initialNotifications.filter((n) => !n.isRead).length,
};

const listeners = new Set<(next: AuthEngagementSnapshot) => void>();

function emitSnapshot(partial: Partial<AuthEngagementSnapshot>): AuthEngagementSnapshot {
  snapshot = {
    ...snapshot,
    ...partial,
  };
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // ignore subscriber errors
    }
  }
  return snapshot;
}

export function getAuthEngagementSnapshot(): AuthEngagementSnapshot {
  return snapshot;
}

export function subscribeAuthEngagement(
  cb: (next: AuthEngagementSnapshot) => void,
): () => void {
  listeners.add(cb);
  cb(snapshot);
  return () => {
    listeners.delete(cb);
  };
}

let opsEngageUnsupported = false;

export function isOpsEngagementUnsupported(): boolean {
  return opsEngageUnsupported;
}

async function fetchOpsJson<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 20000,
): Promise<T> {
  if (opsEngageUnsupported) {
    throw new Error('Ops engagement service unavailable');
  }

  const token = getStoredAuthToken();
  const headers = new Headers(init.headers ?? {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && timeoutMs > 0 ? window.setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(`${OPS_BASE}${path}`, {
      ...init,
      headers,
      signal: controller ? controller.signal : init.signal,
    });
    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      if (
        res.status === 404 &&
        (path.startsWith('/api/auth/me') ||
          path.startsWith('/api/notifications') ||
          path.startsWith('/api/auth/providers') ||
          path.startsWith('/api/engagement'))
      ) {
        opsEngageUnsupported = true;
      }
      if (res.status === 401 && token) {
        clearStoredAuthToken();
        emitSnapshot({ authenticated: false, token: null, user: null });
      }
      const errMsg =
        parsed && typeof parsed.error === 'string'
          ? parsed.error
          : parsed && typeof parsed.message === 'string'
            ? parsed.message
            : `Request failed (${res.status})`;
      throw new Error(errMsg);
    }
    if (!parsed) {
      throw new Error('Unexpected empty response from server');
    }
    return parsed as unknown as T;
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

export function extractAuthTokenFromUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl, typeof window !== 'undefined' ? window.location.origin : 'https://sources-bible-mobile.pages.dev');
    const queryToken = parsed.searchParams.get('auth_token') || parsed.searchParams.get('token');
    if (queryToken && queryToken.trim()) {
      // Only treat `token` param as auth token when on auth callback route
      if (parsed.searchParams.get('auth_token') || rawUrl.includes('auth/callback')) {
        return queryToken.trim();
      }
    }
    if (parsed.hash) {
      const hashStr = parsed.hash.replace(/^#/, '');
      const hashParams = new URLSearchParams(hashStr);
      const hashToken = hashParams.get('auth_token');
      if (hashToken && hashToken.trim()) {
        return hashToken.trim();
      }
    }
  } catch {
    // ignore malformed URL
  }
  return null;
}

export function consumeWebOAuthCallbackToken(): string | null {
  if (typeof window === 'undefined') return null;
  const href = window.location.href;
  const token = extractAuthTokenFromUrl(href);
  if (!token) return null;

  setStoredAuthToken(token);
  emitSnapshot({ token, authenticated: true });

  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('auth_token');
    if (url.pathname.includes('auth/callback')) {
      url.searchParams.delete('token');
    }
    if (url.hash) {
      const hashStr = url.hash.replace(/^#/, '');
      const hashParams = new URLSearchParams(hashStr);
      if (hashParams.has('auth_token')) {
        hashParams.delete('auth_token');
        const nextHash = hashParams.toString();
        url.hash = nextHash ? `#${nextHash}` : '';
      }
    }
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(null, '', cleanUrl || '/');
  } catch {
    // ignore history replace errors
  }

  return token;
}

export async function fetchAuthProviders(): Promise<AuthProvidersStatus> {
  try {
    const res = await fetchOpsJson<AuthProvidersStatus>('/api/auth/providers');
    const normalized: AuthProvidersStatus = {
      ok: Boolean(res.ok),
      providers: {
        google: Boolean(res.providers?.google),
        github: Boolean(res.providers?.github),
        magicLink: res.providers?.magicLink !== false,
      },
      nativeCallbackScheme: res.nativeCallbackScheme || NATIVE_OAUTH_CALLBACK_SCHEME,
      authOptional: res.authOptional !== false,
    };
    emitSnapshot({ providers: normalized, offline: false });
    return normalized;
  } catch {
    return snapshot.providers;
  }
}

export async function fetchAuthMe(): Promise<AuthMeResponse> {
  const anonUid = getOrCreateVoterUid();
  const localCache = readLocalCache();
  try {
    const res = await fetchOpsJson<AuthMeResponse>(
      `/api/auth/me?anonUid=${encodeURIComponent(anonUid)}`,
    );
    const user = res.user ?? null;
    if (user?.displayName) {
      setStoredContributorName(user.displayName);
    }
    const normalizedEngagement = normalizeServerProfile(res.engagement, {
      ...localCache,
      displayName: user?.displayName ?? res.engagement?.displayName ?? localCache.displayName,
      showOnLeaderboard:
        typeof user?.showOnLeaderboard === 'boolean'
          ? user.showOnLeaderboard
          : typeof res.engagement?.showOnLeaderboard === 'boolean'
            ? res.engagement.showOnLeaderboard
            : localCache.showOnLeaderboard,
    });

    writeLocalCache({
      ...localCache,
      xp: Math.max(localCache.xp, normalizedEngagement.xp),
      showOnLeaderboard: normalizedEngagement.showOnLeaderboard,
      displayName: normalizedEngagement.displayName,
      counts: normalizedEngagement.counts,
      serverProfile: normalizedEngagement,
      updatedAt: Date.now(),
    });

    emitSnapshot({
      initialized: true,
      offline: false,
      authenticated: Boolean(res.authenticated && user),
      user,
      engagement: normalizedEngagement,
      unreadCount:
        typeof normalizedEngagement.unreadNotifications === 'number'
          ? normalizedEngagement.unreadNotifications
          : snapshot.unreadCount,
    });

    return {
      ok: Boolean(res.ok),
      authenticated: Boolean(res.authenticated && user),
      user,
      engagement: normalizedEngagement,
    };
  } catch {
    const fallback = buildEngagementProfileFromLocal(localCache, snapshot.unreadCount);
    emitSnapshot({
      initialized: true,
      offline: true,
      engagement: fallback,
    });
    return {
      ok: false,
      authenticated: Boolean(getStoredAuthToken() && snapshot.user),
      user: snapshot.user,
      engagement: fallback,
    };
  }
}

export async function startOAuthLogin(provider: AuthProviderId): Promise<void> {
  const anonUid = getOrCreateVoterUid();
  const isNative = Capacitor.isNativePlatform();
  const platform = isNative ? 'native' : 'web';
  const redirect = isNative
    ? NATIVE_OAUTH_CALLBACK_SCHEME
    : typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}${window.location.search}`
      : 'https://sources-bible-mobile.pages.dev';

  const startUrl = `${OPS_BASE}/api/auth/start/${encodeURIComponent(
    provider,
  )}?redirect=${encodeURIComponent(redirect)}&anonUid=${encodeURIComponent(
    anonUid,
  )}&platform=${platform}`;

  if (isNative) {
    try {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url: startUrl, presentationStyle: 'popover' });
      return;
    } catch {
      // Fall back to window location if browser plugin unavailable
    }
  }

  if (typeof window !== 'undefined') {
    window.location.assign(startUrl);
  }
}

export async function requestMagicLink(
  email: string,
  displayName?: string,
): Promise<{ ok: boolean; sent?: boolean; email?: string; error?: string }> {
  const cleanedEmail = String(email || '').trim().toLowerCase();
  if (!cleanedEmail || !cleanedEmail.includes('@')) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  const anonUid = getOrCreateVoterUid();
  const isNative = Capacitor.isNativePlatform();
  const platform = isNative ? 'native' : 'web';
  const redirectUrl = isNative
    ? NATIVE_OAUTH_CALLBACK_SCHEME
    : typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}${window.location.search}`
      : 'https://sources-bible-mobile.pages.dev';

  const cleanedName = displayName ? sanitizeContributorName(displayName) : '';
  if (cleanedName.length >= 2) {
    setStoredContributorName(cleanedName);
  }

  try {
    const res = await fetchOpsJson<{ ok: boolean; sent?: boolean; email?: string; error?: string }>(
      '/api/auth/magic-link',
      {
        method: 'POST',
        body: JSON.stringify({
          email: cleanedEmail,
          ...(cleanedName.length >= 2 ? { displayName: cleanedName } : {}),
          redirectUrl,
          anonUid,
          platform,
        }),
      },
    );
    return {
      ok: Boolean(res.ok),
      sent: res.sent ?? Boolean(res.ok),
      email: res.email ?? cleanedEmail,
      error: res.error,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to send sign-in email right now.',
    };
  }
}

export async function logoutSession(): Promise<void> {
  try {
    if (getStoredAuthToken()) {
      await fetchOpsJson('/api/auth/logout', { method: 'POST' });
    }
  } catch {
    // always clear locally even if offline
  }
  clearStoredAuthToken();
  emitSnapshot({
    authenticated: false,
    token: null,
    user: null,
  });
  void fetchAuthMe();
  void fetchNotifications();
}

export async function updateAuthProfile(params: {
  displayName?: string;
  showOnLeaderboard?: boolean;
}): Promise<AuthMeResponse> {
  const anonUid = getOrCreateVoterUid();
  const localCache = readLocalCache();
  const cleanedName =
    typeof params.displayName === 'string' ? sanitizeContributorName(params.displayName) : undefined;

  if (cleanedName && cleanedName.length >= 2) {
    setStoredContributorName(cleanedName);
  }

  const nextLocal: LocalEngagementCache = {
    ...localCache,
    ...(cleanedName !== undefined ? { displayName: cleanedName || null } : {}),
    ...(typeof params.showOnLeaderboard === 'boolean'
      ? { showOnLeaderboard: params.showOnLeaderboard }
      : {}),
    updatedAt: Date.now(),
  };
  writeLocalCache(nextLocal);

  const optimisticProfile = normalizeServerProfile(
    {
      ...snapshot.engagement,
      ...(cleanedName !== undefined ? { displayName: cleanedName || null } : {}),
      ...(typeof params.showOnLeaderboard === 'boolean'
        ? { showOnLeaderboard: params.showOnLeaderboard }
        : {}),
    },
    nextLocal,
  );
  emitSnapshot({
    engagement: optimisticProfile,
    user: snapshot.user
      ? {
          ...snapshot.user,
          ...(cleanedName !== undefined ? { displayName: cleanedName || null } : {}),
          ...(typeof params.showOnLeaderboard === 'boolean'
            ? { showOnLeaderboard: params.showOnLeaderboard }
            : {}),
        }
      : null,
  });

  try {
    const res = await fetchOpsJson<AuthMeResponse>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        anonUid,
        ...(cleanedName !== undefined ? { displayName: cleanedName } : {}),
        ...(typeof params.showOnLeaderboard === 'boolean'
          ? { showOnLeaderboard: params.showOnLeaderboard }
          : {}),
      }),
    });
    const refreshed = await fetchAuthMe();
    return res.engagement ? { ...refreshed, engagement: normalizeServerProfile(res.engagement, nextLocal) } : refreshed;
  } catch {
    return {
      ok: false,
      authenticated: snapshot.authenticated,
      user: snapshot.user,
      engagement: optimisticProfile,
    };
  }
}

function applyOptimisticLocalEvent(
  eventKey: string,
  meta?: Record<string, unknown>,
): EngagementProfile {
  const cache = readLocalCache();
  const isOneTime = ONE_TIME_MILESTONES.has(eventKey);
  const alreadyDone = cache.completedKeys.includes(eventKey);

  if (!alreadyDone) {
    cache.completedKeys = [...cache.completedKeys, eventKey];
  }

  const xpDelta = isOneTime && alreadyDone ? 0 : EVENT_XP_MAP[eventKey] ?? 10;
  cache.xp += xpDelta;

  if (eventKey === 'validate_word' || eventKey === 'approve_clean_verse') {
    cache.counts.validations += 1;
  } else if (eventKey === 'propose_mapping_fix') {
    cache.counts.proposedFixes += 1;
  } else if (eventKey === 'mapping_accepted') {
    cache.counts.acceptedFixes += 1;
  } else if (eventKey === 'submit_feedback') {
    cache.counts.feedbackSubmitted += 1;
  } else if (eventKey === 'feedback_acted_on') {
    cache.counts.feedbackActedOn += 1;
  } else if (eventKey === 'download_offline_pack' && !alreadyDone) {
    cache.counts.offlinePacks += 1;
  } else if (!alreadyDone) {
    cache.counts.explorationActions += 1;
  }

  if (meta && typeof meta.displayName === 'string' && meta.displayName.trim()) {
    cache.displayName = sanitizeContributorName(meta.displayName);
  }

  cache.updatedAt = Date.now();
  const profile = buildEngagementProfileFromLocal(cache, snapshot.unreadCount);
  cache.serverProfile = profile;
  writeLocalCache(cache);
  emitSnapshot({ engagement: profile });
  return profile;
}

export async function trackEngagementEvent(
  eventKey: string,
  meta?: Record<string, unknown>,
  eventType?: string,
): Promise<EngagementProfile | null> {
  const optimistic = applyOptimisticLocalEvent(eventKey, meta);
  const anonUid = getOrCreateVoterUid();
  const displayName = getStoredContributorName() ?? snapshot.engagement.displayName ?? undefined;

  try {
    const res = await fetchOpsJson<{
      ok: boolean;
      engagement?: EngagementProfile;
    }>('/api/engagement/event', {
      method: 'POST',
      body: JSON.stringify({
        anonUid,
        eventKey,
        eventType: eventType || eventKey,
        ...(meta ? { meta } : {}),
        ...(displayName ? { displayName } : {}),
      }),
    });

    if (res.engagement) {
      const localCache = readLocalCache();
      const normalized = normalizeServerProfile(res.engagement, localCache);
      writeLocalCache({
        ...localCache,
        xp: Math.max(localCache.xp, normalized.xp),
        counts: normalized.counts,
        serverProfile: normalized,
        updatedAt: Date.now(),
      });
      emitSnapshot({
        offline: false,
        engagement: normalized,
        unreadCount:
          typeof normalized.unreadNotifications === 'number'
            ? normalized.unreadNotifications
            : snapshot.unreadCount,
      });
      return normalized;
    }
    return optimistic;
  } catch {
    emitSnapshot({ offline: true });
    return optimistic;
  }
}

export async function fetchLeaderboard(limit = 30): Promise<LeaderboardResponse> {
  const anonUid = getOrCreateVoterUid();
  const selfIds = new Set<string>();
  if (anonUid) selfIds.add(anonUid);
  if (snapshot.user?.id) selfIds.add(snapshot.user.id);

  const toSafeInt = (val: unknown, fallback = 0): number => {
    const n =
      typeof val === 'number'
        ? val
        : typeof val === 'string' && val.trim() !== ''
          ? Number(val)
          : NaN;
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : fallback;
  };

  const normalizeLeaderboardEntry = (
    raw: unknown,
    idx: number,
    ids: Set<string>,
  ): LeaderboardEntry => {
    const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const tierObj = (
      obj.tier && typeof obj.tier === 'object' ? obj.tier : null
    ) as Record<string, unknown> | null;

    const xp = toSafeInt(obj.xp, 0);
    const acceptedFixes = toSafeInt(
      obj.acceptedFixes !== undefined ? obj.acceptedFixes : obj.acceptedMappings,
      0,
    );
    const feedbackActedOn = toSafeInt(obj.feedbackActedOn, 0);
    const validationsCount = toSafeInt(
      obj.validationsCount !== undefined ? obj.validationsCount : obj.validations,
      0,
    );

    const rawTierLevel =
      obj.tierLevel !== undefined
        ? obj.tierLevel
        : tierObj && tierObj.level !== undefined
          ? tierObj.level
          : undefined;
    const parsedTierLevel = toSafeInt(rawTierLevel, 0);
    const computedTierLevel = computeTierFromStats(xp, {
      validations: validationsCount,
      proposedFixes: 0,
      acceptedFixes,
      feedbackSubmitted: 0,
      feedbackActedOn,
      offlinePacks: 0,
      explorationActions: 0,
    });
    const tierLevel = (
      parsedTierLevel >= 1 && parsedTierLevel <= 5 ? parsedTierLevel : computedTierLevel
    ) as TierLevel;
    const tierDef = getTierForLevel(tierLevel);

    const rawTierName =
      typeof obj.tierName === 'string' && obj.tierName.trim()
        ? obj.tierName.trim()
        : tierObj && typeof tierObj.name === 'string' && tierObj.name.trim()
          ? tierObj.name.trim()
          : '';
    const tierName = rawTierName || tierDef.name;

    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : typeof obj.userId === 'string' && obj.userId.trim()
          ? obj.userId.trim()
          : typeof obj.voterUid === 'string' && obj.voterUid.trim()
            ? obj.voterUid.trim()
            : idx >= 0
              ? `lb-${idx + 1}`
              : snapshot.user?.id ?? anonUid;

    const fallbackRank = idx >= 0 ? idx + 1 : 0;
    const parsedRank = toSafeInt(obj.rank, 0);
    const rank = parsedRank > 0 ? parsedRank : fallbackRank;

    const rawDisplayName =
      typeof obj.displayName === 'string' && obj.displayName.trim()
        ? obj.displayName.trim()
        : typeof obj.name === 'string' && obj.name.trim()
          ? obj.name.trim()
          : '';

    const hasExplicitAnon = typeof obj.isAnonymous === 'boolean';
    const hasExplicitShow = typeof obj.showOnLeaderboard === 'boolean';
    const showOnLeaderboard = hasExplicitShow
      ? (obj.showOnLeaderboard as boolean)
      : hasExplicitAnon
        ? !(obj.isAnonymous as boolean)
        : !/^Anonymous\b/i.test(rawDisplayName);
    const isAnonymous = hasExplicitAnon
      ? (obj.isAnonymous as boolean)
      : !showOnLeaderboard;

    const displayName =
      rawDisplayName ||
      (isAnonymous ? `Anonymous ${tierName}` : 'Community Contributor');

    const matchesSelfId =
      ids.has(id) ||
      (typeof obj.userId === 'string' && ids.has(obj.userId.trim())) ||
      (typeof obj.voterUid === 'string' && ids.has(obj.voterUid.trim()));
    const isSelf =
      typeof obj.isSelf === 'boolean' ? obj.isSelf || matchesSelfId : matchesSelfId;

    return {
      rank,
      id,
      displayName,
      tierLevel,
      tierName,
      xp,
      acceptedFixes,
      feedbackActedOn,
      validationsCount,
      isSelf,
      isAnonymous,
      showOnLeaderboard,
    };
  };

  try {
    const res = await fetchOpsJson<{
      ok?: boolean;
      entries?: unknown[];
      self?: unknown;
      totalParticipants?: number;
      totalOptedIn?: number;
    }>(
      `/api/engagement/leaderboard?anonUid=${encodeURIComponent(anonUid)}&limit=${encodeURIComponent(
        String(limit),
      )}`,
    );
    const entries = Array.isArray(res.entries)
      ? res.entries.map((entry, idx) => normalizeLeaderboardEntry(entry, idx, selfIds))
      : [];
    const self = res.self
      ? normalizeLeaderboardEntry(res.self, -1, selfIds)
      : entries.find((entry) => entry.isSelf) ?? null;
    const totalParticipants =
      typeof res.totalParticipants === 'number' && Number.isFinite(res.totalParticipants)
        ? Math.max(0, Math.round(res.totalParticipants))
        : entries.length;
    const totalOptedIn =
      typeof res.totalOptedIn === 'number' && Number.isFinite(res.totalOptedIn)
        ? Math.max(0, Math.round(res.totalOptedIn))
        : entries.filter((entry) => !entry.isAnonymous).length;
    return {
      ok: Boolean(res.ok),
      entries,
      self,
      totalParticipants,
      totalOptedIn,
    };
  } catch {
    const eng = snapshot.engagement;
    return {
      ok: false,
      entries: [],
      self: {
        rank: eng.rank ?? 0,
        id: snapshot.user?.id ?? anonUid,
        displayName: eng.showOnLeaderboard
          ? eng.displayName || 'Community Explorer'
          : `Anonymous ${eng.tierName}`,
        tierLevel: eng.tierLevel,
        tierName: eng.tierName,
        xp: eng.xp,
        acceptedFixes: eng.counts.acceptedFixes,
        feedbackActedOn: eng.counts.feedbackActedOn,
        validationsCount: eng.counts.validations,
        isSelf: true,
        isAnonymous: !eng.showOnLeaderboard,
        showOnLeaderboard: eng.showOnLeaderboard,
      },
      totalParticipants: 0,
      totalOptedIn: 0,
    };
  }
}

export async function fetchNotifications(limit = 40): Promise<NotificationsResponse> {
  const anonUid = getOrCreateVoterUid();
  try {
    const res = await fetchOpsJson<NotificationsResponse>(
      `/api/notifications?anonUid=${encodeURIComponent(anonUid)}&limit=${encodeURIComponent(
        String(limit),
      )}`,
    );
    const items = Array.isArray(res.notifications) ? res.notifications : [];
    const unreadCount =
      typeof res.unreadCount === 'number'
        ? res.unreadCount
        : items.filter((n) => !n.isRead).length;
    writeCachedNotifications(items);
    emitSnapshot({
      offline: false,
      notifications: items,
      unreadCount,
      engagement: {
        ...snapshot.engagement,
        unreadNotifications: unreadCount,
      },
    });
    return { ok: Boolean(res.ok), unreadCount, notifications: items };
  } catch {
    const cached = readCachedNotifications();
    const unreadCount = cached.filter((n) => !n.isRead).length;
    return {
      ok: false,
      unreadCount,
      notifications: cached,
    };
  }
}

export async function markNotificationRead(id: string): Promise<NotificationsResponse> {
  const anonUid = getOrCreateVoterUid();
  const nextList = snapshot.notifications.map((n) =>
    n.id === id ? { ...n, isRead: true } : n,
  );
  const nextUnread = nextList.filter((n) => !n.isRead).length;
  writeCachedNotifications(nextList);
  emitSnapshot({
    notifications: nextList,
    unreadCount: nextUnread,
    engagement: {
      ...snapshot.engagement,
      unreadNotifications: nextUnread,
    },
  });

  try {
    const res = await fetchOpsJson<{ ok: boolean; unreadCount?: number }>(
      '/api/notifications/read',
      {
        method: 'POST',
        body: JSON.stringify({ id, anonUid }),
      },
    );
    const finalUnread =
      typeof res.unreadCount === 'number' ? res.unreadCount : nextUnread;
    emitSnapshot({ unreadCount: finalUnread });
    return { ok: Boolean(res.ok), unreadCount: finalUnread, notifications: nextList };
  } catch {
    return { ok: false, unreadCount: nextUnread, notifications: nextList };
  }
}

export async function markAllNotificationsRead(): Promise<NotificationsResponse> {
  const anonUid = getOrCreateVoterUid();
  const nextList = snapshot.notifications.map((n) => ({ ...n, isRead: true }));
  writeCachedNotifications(nextList);
  emitSnapshot({
    notifications: nextList,
    unreadCount: 0,
    engagement: {
      ...snapshot.engagement,
      unreadNotifications: 0,
    },
  });

  try {
    const res = await fetchOpsJson<{ ok: boolean; unreadCount?: number }>(
      '/api/notifications/read-all',
      {
        method: 'POST',
        body: JSON.stringify({ anonUid }),
      },
    );
    return {
      ok: Boolean(res.ok),
      unreadCount: typeof res.unreadCount === 'number' ? res.unreadCount : 0,
      notifications: nextList,
    };
  } catch {
    return { ok: false, unreadCount: 0, notifications: nextList };
  }
}

export type ImprovementFeedFilter = 'all' | 'needs_review' | 'mappings' | 'product';

export type ImprovementFeedKind =
  | 'mapping_proposed'
  | 'mapping_shipped'
  | 'feedback_shipped'
  | 'app_release'
  | string;

export interface ImprovementFeedItem {
  id: string;
  kind: ImprovementFeedKind;
  title: string;
  summary: string;
  book?: string | null;
  bookSlug?: string | null;
  chapter?: number | null;
  verse?: number | null;
  verseRef?: string | null;
  manuscriptId?: string | null;
  manuscriptName?: string | null;
  campaignId?: string | null;
  needsSecondWitness: boolean;
  deepLink?: string | null;
  reviewDeepLink?: string | null;
  authorName?: string | null;
  authorIsPublic: boolean;
  authorTierLevel?: number | null;
  authorTierName?: string | null;
  likeCount: number;
  likedByMe: boolean;
  createdAt: string;
}

export interface ImprovementFeedStats {
  mappingsVerified: number;
  mappingsProposed: number;
  feedbackShipped: number;
  totalLikes: number;
}

export interface ImprovementFeedResponse {
  ok: boolean;
  stats: ImprovementFeedStats;
  nextReviewDeepLink: string | null;
  items: ImprovementFeedItem[];
  offlineFallback?: boolean;
}

export interface ImprovementLikeResponse {
  ok: boolean;
  itemId: string;
  liked: boolean;
  likeCount: number;
  isItemNeedingReview: boolean;
  suggestedReviewDeepLink: string | null;
}

const IMPROVEMENTS_FEED_CACHE_KEY = 'sb_improvements_feed_cache_v1';
const IMPROVEMENTS_LIKES_CACHE_KEY = 'sb_improvements_likes_v1';

const FALLBACK_APP_RELEASES: ImprovementFeedItem[] = [
  {
    id: 'rel:codex-continuous-reader',
    kind: 'app_release',
    title: 'Continuous Codex Folio Reader',
    summary: 'Read Vaticanus, Sinaiticus, and Leningrad Codex folios continuously with original word alignment.',
    manuscriptName: 'Codex Vaticanus',
    needsSecondWitness: false,
    deepLink: '?codex=codex-vaticanus',
    authorName: 'SOURCES Team',
    authorIsPublic: true,
    likeCount: 0,
    likedByMe: false,
    createdAt: '2026-12-18T12:00:00.000Z',
  },
  {
    id: 'rel:native-offline-packs',
    kind: 'app_release',
    title: 'Offline Manuscript Imagery Packs',
    summary: 'Download curated high-res scroll folios for instant offline study on mobile.',
    needsSecondWitness: false,
    deepLink: '?drawer=offline',
    authorName: 'SOURCES Team',
    authorIsPublic: true,
    likeCount: 0,
    likedByMe: false,
    createdAt: '2026-12-16T12:00:00.000Z',
  },
  {
    id: 'rel:pinch-zoom-8handle-resize',
    kind: 'app_release',
    title: '8-Handle Folio Alignment & Pinch Zoom',
    summary: 'Precision 8-handle word box adjustment and touch zoom for 2nd-witness manuscript reviews.',
    needsSecondWitness: false,
    deepLink: '?campaign=community-second-witness',
    authorName: 'SOURCES Team',
    authorIsPublic: true,
    likeCount: 0,
    likedByMe: false,
    createdAt: '2026-12-14T12:00:00.000Z',
  },
];

function readLocalLikedMap(): Record<string, boolean> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(IMPROVEMENTS_LIKES_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function writeLocalLikedMap(map: Record<string, boolean>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(IMPROVEMENTS_LIKES_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function readCachedFeedResponse(): ImprovementFeedResponse | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(IMPROVEMENTS_FEED_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ImprovementFeedResponse;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedFeedResponse(payload: ImprovementFeedResponse): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(IMPROVEMENTS_FEED_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

function normalizeFeedItem(raw: Partial<ImprovementFeedItem>): ImprovementFeedItem {
  const authorIsPublic = Boolean(raw.authorIsPublic && typeof raw.authorName === 'string' && raw.authorName.trim());
  const needsSecondWitness = Boolean(raw.needsSecondWitness || raw.kind === 'mapping_proposed');
  return {
    id: String(raw.id || ''),
    kind: String(raw.kind || 'app_release'),
    title: String(raw.title || 'Community Improvement'),
    summary: String(raw.summary || ''),
    book: raw.book ?? null,
    bookSlug: raw.bookSlug ?? null,
    chapter: typeof raw.chapter === 'number' ? raw.chapter : null,
    verse: typeof raw.verse === 'number' ? raw.verse : null,
    verseRef: raw.verseRef ?? null,
    manuscriptId: raw.manuscriptId ?? null,
    manuscriptName: raw.manuscriptName ?? null,
    campaignId: raw.campaignId ?? null,
    needsSecondWitness,
    deepLink: raw.deepLink ?? null,
    reviewDeepLink: raw.reviewDeepLink ?? (needsSecondWitness ? raw.deepLink ?? '?campaign=community-second-witness' : null),
    authorName: authorIsPublic ? String(raw.authorName).trim() : null,
    authorIsPublic,
    authorTierLevel: authorIsPublic && typeof raw.authorTierLevel === 'number' ? raw.authorTierLevel : null,
    authorTierName: authorIsPublic && typeof raw.authorTierName === 'string' ? raw.authorTierName : null,
    likeCount: typeof raw.likeCount === 'number' && Number.isFinite(raw.likeCount) ? Math.max(0, raw.likeCount) : 0,
    likedByMe: Boolean(raw.likedByMe),
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString(),
  };
}

function filterFeedItems(items: ImprovementFeedItem[], filter: ImprovementFeedFilter): ImprovementFeedItem[] {
  if (filter === 'needs_review') {
    return items.filter((item) => item.needsSecondWitness);
  }
  if (filter === 'mappings') {
    return items.filter((item) => item.kind === 'mapping_proposed' || item.kind === 'mapping_shipped');
  }
  if (filter === 'product') {
    return items.filter((item) => item.kind === 'feedback_shipped' || item.kind === 'app_release');
  }
  return items;
}

export async function fetchImprovementsFeed(
  filter: ImprovementFeedFilter = 'all',
  limit = 40,
): Promise<ImprovementFeedResponse> {
  const anonUid = getOrCreateVoterUid();
  try {
    const res = await fetchOpsJson<ImprovementFeedResponse>(
      `/api/improvements/feed?anonUid=${encodeURIComponent(anonUid)}&filter=${encodeURIComponent(
        filter,
      )}&limit=${encodeURIComponent(String(limit))}`,
    );
    const items = Array.isArray(res.items) ? res.items.map((it) => normalizeFeedItem(it)) : [];
    const stats: ImprovementFeedStats = {
      mappingsVerified: Number(res.stats?.mappingsVerified ?? 0),
      mappingsProposed: Number(res.stats?.mappingsProposed ?? 0),
      feedbackShipped: Number(res.stats?.feedbackShipped ?? 0),
      totalLikes: Number(res.stats?.totalLikes ?? 0),
    };
    const nextReviewDeepLink =
      typeof res.nextReviewDeepLink === 'string' && res.nextReviewDeepLink
        ? res.nextReviewDeepLink
        : items.find((i) => i.needsSecondWitness)?.reviewDeepLink ?? '?campaign=community-second-witness';

    const normalized: ImprovementFeedResponse = {
      ok: Boolean(res.ok),
      stats,
      nextReviewDeepLink,
      items,
      offlineFallback: false,
    };

    if (filter === 'all') {
      writeCachedFeedResponse(normalized);
    }

    const likedMap = readLocalLikedMap();
    for (const item of items) {
      likedMap[item.id] = item.likedByMe;
    }
    writeLocalLikedMap(likedMap);

    return normalized;
  } catch {
    const cached = readCachedFeedResponse();
    const likedMap = readLocalLikedMap();
    const baseItems = (cached?.items ?? FALLBACK_APP_RELEASES).map((it) => {
      const localLiked = likedMap[it.id];
      if (typeof localLiked === 'boolean' && localLiked !== it.likedByMe) {
        return {
          ...it,
          likedByMe: localLiked,
          likeCount: Math.max(0, it.likeCount + (localLiked ? 1 : -1)),
        };
      }
      return it;
    });

    const filtered = filterFeedItems(baseItems, filter).slice(0, limit);
    const stats: ImprovementFeedStats = cached?.stats ?? {
      mappingsVerified: 0,
      mappingsProposed: 0,
      feedbackShipped: FALLBACK_APP_RELEASES.length,
      totalLikes: Object.values(likedMap).filter(Boolean).length,
    };
    return {
      ok: false,
      stats,
      nextReviewDeepLink:
        cached?.nextReviewDeepLink ??
        baseItems.find((i) => i.needsSecondWitness)?.reviewDeepLink ??
        '?campaign=community-second-witness',
      items: filtered,
      offlineFallback: true,
    };
  }
}

export async function toggleImprovementLike(itemId: string): Promise<ImprovementLikeResponse> {
  const cleanId = String(itemId || '').trim();
  const anonUid = getOrCreateVoterUid();

  try {
    const res = await fetchOpsJson<ImprovementLikeResponse>('/api/improvements/like', {
      method: 'POST',
      body: JSON.stringify({ itemId: cleanId, anonUid }),
    });
    const likedMap = readLocalLikedMap();
    likedMap[cleanId] = Boolean(res.liked);
    writeLocalLikedMap(likedMap);

    const cached = readCachedFeedResponse();
    if (cached) {
      const updatedItems = cached.items.map((item) =>
        item.id === cleanId
          ? {
              ...item,
              likedByMe: Boolean(res.liked),
              likeCount: typeof res.likeCount === 'number' ? res.likeCount : item.likeCount,
            }
          : item,
      );
      writeCachedFeedResponse({ ...cached, items: updatedItems });
    }

    return {
      ok: Boolean(res.ok),
      itemId: res.itemId || cleanId,
      liked: Boolean(res.liked),
      likeCount: typeof res.likeCount === 'number' ? Math.max(0, res.likeCount) : 0,
      isItemNeedingReview: Boolean(res.isItemNeedingReview),
      suggestedReviewDeepLink: res.suggestedReviewDeepLink ?? '?campaign=community-second-witness',
    };
  } catch {
    const likedMap = readLocalLikedMap();
    const cached = readCachedFeedResponse();
    const matched = cached?.items.find((it) => it.id === cleanId);
    const prevLiked = typeof likedMap[cleanId] === 'boolean' ? likedMap[cleanId] : Boolean(matched?.likedByMe);
    const nextLiked = !prevLiked;
    likedMap[cleanId] = nextLiked;
    writeLocalLikedMap(likedMap);

    const baseCount = matched?.likeCount ?? 0;
    const nextCount = Math.max(0, baseCount + (nextLiked ? 1 : -1));

    if (cached) {
      const updatedItems = cached.items.map((item) =>
        item.id === cleanId ? { ...item, likedByMe: nextLiked, likeCount: nextCount } : item,
      );
      writeCachedFeedResponse({ ...cached, items: updatedItems });
    }

    return {
      ok: true,
      itemId: cleanId,
      liked: nextLiked,
      likeCount: nextCount,
      isItemNeedingReview: Boolean(matched?.needsSecondWitness),
      suggestedReviewDeepLink:
        matched?.reviewDeepLink ?? cached?.nextReviewDeepLink ?? '?campaign=community-second-witness',
    };
  }
}

export function initAuthDeepLinkListener(): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let disposed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  void (async () => {
    try {
      const { App } = await import('@capacitor/app');
      if (disposed) return;
      listenerHandle = await App.addListener('appUrlOpen', async (event) => {
        const url = event?.url || '';
        if (!url) return;
        const isAuthUrl =
          url.startsWith(NATIVE_OAUTH_CALLBACK_SCHEME) ||
          url.includes('auth/callback') ||
          url.includes('auth_token=');
        if (!isAuthUrl) return;

        const token = extractAuthTokenFromUrl(url);
        if (token) {
          setStoredAuthToken(token);
          emitSnapshot({ token, authenticated: true });
          try {
            const { Browser } = await import('@capacitor/browser');
            await Browser.close();
          } catch {
            // Browser may already be closed
          }
          await Promise.all([fetchAuthMe(), fetchNotifications()]);
        }
      });
    } catch {
      // @capacitor/app unavailable in current environment
    }
  })();

  return () => {
    disposed = true;
    if (listenerHandle) {
      void listenerHandle.remove();
    }
  };
}

let bootInitialized = false;

export function initAuthEngagement(): () => void {
  consumeWebOAuthCallbackToken();
  const cleanupDeepLink = initAuthDeepLinkListener();

  if (!bootInitialized) {
    bootInitialized = true;
    void fetchAuthProviders();
    void fetchAuthMe();
    void fetchNotifications();
  }

  return cleanupDeepLink;
}
