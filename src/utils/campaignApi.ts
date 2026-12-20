import { getPlaytestVoterUid, OPS_WORKER_URL } from './dailyGamesApi';
import {
  DEFAULT_OPS_CACHE_TTL_MS,
  OPS_CACHE_PREFIXES,
  getOrFetchCached,
  invalidateOpsCache,
  invalidateValidationAndCampaignCaches,
} from './opsCache';

export const CAMPAIGN_VOTER_UID_KEY = 'scrollseek_voter_uid_v1';
export const CONTRIBUTOR_NAME_KEY = 'sources_contributor_name_v1';
export const CONTRIBUTOR_PROMPT_SEEN_KEY = 'sources_contributor_prompt_seen_v1';
export const USER_VOTES_STORAGE_KEY = 'sources_word_user_votes_v1';

export interface BoxPct {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CampaignVerdict = 'yes' | 'down' | 'fix' | 'unreadable';

export type CampaignDisplayState =
  | 'validated'
  | 'proposed'
  | 'flagged'
  | 'pending_consensus'
  | 'unvalidated'
  | 'rejected';

export type CampaignQueueMode = 'exceptions' | 'all';

export type MoeTier =
  | 'tier1_consensus'
  | 'tier2_needs_review'
  | 'tier3_approximate'
  | 'dss_cv_ocr'
  | 'hand_verified';

export interface CampaignSummary {
  slug: string;
  title: string;
  seasonTag: string;
  subtitle: string;
  description: string;
  featured: boolean;
  status: string;
  manuscripts: string[];
  targetVersesCount: number;
  totalWords: number;
  confirmedWords: number;
  proposedWords: number;
  flaggedWords: number;
  aiWords: number;
  neuralAlignedWords?: number;
  needsHumanWords?: number;
  pctComplete: number;
  pctAlignedOrConfirmed?: number;
  pctHumanConfirmed?: number;
  exceptionQueueCount?: number;
  allQueueCount?: number;
  contributorCount: number;
  awaitingSecondWitnessCount: number;
  proposedCount?: number;
  verifiedCount?: number;
  remainingProposed?: number;
}

export interface GlobalCampaignStats {
  totalWords: number;
  confirmedWords: number;
  proposedWords: number;
  flaggedWords: number;
  aiWords: number;
  pctComplete: number;
  contributorCount: number;
  totalVotes: number;
}

export interface CampaignWordProposal {
  voter_uid?: string;
  contributor_name?: string;
  box: BoxPct;
  ts?: number;
}

export interface CampaignWordItem {
  wordKey: string;
  manuscriptId: string;
  manuscriptName: string;
  siglum: string;
  dateDisplay: string;
  language: string;
  folio: string;
  imagePath: string;
  imageWidth: number;
  imageHeight: number;
  bookId: string;
  bookName: string;
  chapter: number;
  verse: number;
  wordIdx: number;
  origWord: string;
  ancientWord: string;
  translit: string;
  gloss: string;
  fullVerseEn: string;
  englishPhrase: string;
  precisionSource: string;
  neuralConfidence?: number | null;
  moeTier?: MoeTier | string | null;
  exceptionReason?: string | null;
  spixWordId?: string | null;
  alignerMethod?: string | null;
  aiBoxPct: BoxPct | null;
  validatedBoxPct: BoxPct | null;
  latestProposalBoxPct: BoxPct | null;
  displayBoxPct: BoxPct | null;
  effectiveBoxPct: BoxPct | null;
  displayState: CampaignDisplayState;
  status: string;
  yesVotes: number;
  noVotes: number;
  damagedVotes: number;
  flagged: boolean;
  proposals: CampaignWordProposal[];
  proposedByName: string | null;
  proposedByUid: string | null;
  proposedAt: number | null;
  confirmedByNames: string[];
  needsSecondWitness: boolean;
  campaignSlug: string | null;
  validatedBy: string | null;
  validatedAt: number | null;
  createdAt: number;
  updatedAt: number;
  userVerdict: CampaignVerdict | null;
  userProposedBoxPct: BoxPct | null;
}

export interface CampaignVerseGroup {
  ref: string;
  bookId: string;
  bookName: string;
  chapter: number;
  verse: number;
  fullVerseEn: string;
  confirmedCount: number;
  proposedCount: number;
  flaggedCount: number;
  aiCount: number;
  neuralAlignedCount?: number;
  needsHumanCount?: number;
  neuralAlignedWords?: number;
  needsHumanWords?: number;
  totalCount: number;
  pctComplete: number;
  pctAlignedOrConfirmed?: number;
  pctHumanConfirmed?: number;
  exceptionQueueCount?: number;
  allQueueCount?: number;
  words: CampaignWordItem[];
}

export interface ContributorProfile {
  rank?: number;
  voterUid: string;
  displayName: string;
  verificationsCount: number;
  proposalsCount: number;
  confirmationsCount: number;
  xp: number;
  lastCampaign: string | null;
  updatedAt: number;
  createdAt: number;
}

export interface CampaignLeaderboardEntry {
  rank: number;
  voterUid: string;
  displayName: string;
  campaignVerifications?: number;
  campaignProposals?: number;
  campaignConfirmations?: number;
  campaignXp?: number;
  verificationsCount: number;
  proposalsCount: number;
  confirmationsCount: number;
  xp: number;
  lastActiveAt?: number;
}

export interface CampaignActivityItem {
  id: string;
  wordKey: string;
  voterUid: string;
  contributorName: string;
  verdict: string;
  status: string | null;
  bookId: string;
  bookName: string;
  chapter: number;
  verse: number;
  origWord: string;
  gloss: string;
  manuscriptId: string;
  manuscriptName: string;
  campaignSlug: string | null;
  createdAt: number;
  message: string;
}

export interface CampaignListResponse {
  ok: boolean;
  campaigns: CampaignSummary[];
  globalStats: GlobalCampaignStats;
  leaderboard: CampaignLeaderboardEntry[];
  activity: CampaignActivityItem[];
}

export interface CampaignDetailResponse {
  ok: boolean;
  campaign: CampaignSummary;
  mode?: CampaignQueueMode;
  exceptionQueueCount?: number;
  allQueueCount?: number;
  verses: CampaignVerseGroup[];
  queue: CampaignWordItem[];
  leaderboard: CampaignLeaderboardEntry[];
  globalLeaderboard: CampaignLeaderboardEntry[];
  recentActivity: CampaignActivityItem[];
}

export interface CampaignVoteResponse {
  ok: boolean;
  wordKey: string;
  status: string;
  displayState: CampaignDisplayState;
  displayBoxPct: BoxPct | null;
  effectiveBoxPct: BoxPct | null;
  aiBoxPct: BoxPct | null;
  neuralConfidence?: number | null;
  moeTier?: MoeTier | string | null;
  exceptionReason?: string | null;
  spixWordId?: string | null;
  alignerMethod?: string | null;
  yesVotes: number;
  noVotes: number;
  damagedVotes: number;
  flagged: boolean;
  userVerdict: CampaignVerdict;
  userProposedBoxPct: BoxPct | null;
  proposals: CampaignWordProposal[];
  latestProposalBoxPct: BoxPct | null;
  proposedByName: string | null;
  proposedByUid: string | null;
  confirmedByNames: string[];
  needsSecondWitness: boolean;
  validatedBoxPct: BoxPct | null;
  validatedBy: string | null;
  xpEarned: number;
  promoted: boolean;
  campaignSlug: string | null;
  contributor: ContributorProfile | null;
}

export interface ApproveCleanVerseParams {
  bookId: string;
  chapter: number;
  verse: number;
  manuscriptId: string;
  voterUid?: string;
  contributorName?: string;
  campaignSlug?: string | null;
}

export interface ApproveCleanVerseResponse {
  ok: boolean;
  approvedCount: number;
  promotedCount: number;
  xpEarned: number;
  verseStats?: Partial<CampaignVerseGroup>;
  contributor?: ContributorProfile | null;
}

export function sanitizeContributorName(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n\t<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32)
    .trim();
}

export function getCampaignVoterUid(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'voter_anon_ssr';
  }
  try {
    const existing = window.localStorage.getItem(CAMPAIGN_VOTER_UID_KEY);
    if (existing && existing.trim()) return existing.trim();

    const fallback = getPlaytestVoterUid();
    const uid =
      fallback && fallback !== 'voter_anon_ssr'
        ? fallback
        : typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `voter_${crypto.randomUUID()}`
          : `voter_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

    window.localStorage.setItem(CAMPAIGN_VOTER_UID_KEY, uid);
    return uid;
  } catch {
    return getPlaytestVoterUid();
  }
}

export function deriveScholarHandle(voterUid: string): string {
  const clean = voterUid.replace(/[^a-zA-Z0-9]/g, '');
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 900;
  }
  const num = 100 + Math.abs(hash);
  return `Scribe #${num}`;
}

export function getStoredContributorName(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(CONTRIBUTOR_NAME_KEY);
    if (!raw) return null;
    const cleaned = sanitizeContributorName(raw);
    return cleaned.length >= 2 ? cleaned : null;
  } catch {
    return null;
  }
}

export function getEffectiveContributorName(): string {
  return getStoredContributorName() ?? deriveScholarHandle(getCampaignVoterUid());
}

export const getContributorName = getEffectiveContributorName;

export function hasPromptedContributorName(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  if (getStoredContributorName()) return true;
  try {
    return window.localStorage.getItem(CONTRIBUTOR_PROMPT_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markContributorPromptSeen(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CONTRIBUTOR_PROMPT_SEEN_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function setStoredContributorName(name: string): string | null {
  const cleaned = sanitizeContributorName(name);
  if (cleaned.length < 2) return null;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(CONTRIBUTOR_NAME_KEY, cleaned);
      window.localStorage.setItem(CONTRIBUTOR_PROMPT_SEEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }
  return cleaned;
}

export function clampBoxPct(box: BoxPct): BoxPct {
  const w = Math.max(0.35, Math.min(96, Number(box.w) || 4));
  const h = Math.max(0.35, Math.min(96, Number(box.h) || 2.5));
  const x = Math.max(0, Math.min(100 - w, Number(box.x) || 0));
  const y = Math.max(0, Math.min(100 - h, Number(box.y) || 0));
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    w: Math.round(w * 100) / 100,
    h: Math.round(h * 100) / 100,
  };
}

function syncVoteToLocalCache(
  wordKey: string,
  verdict: CampaignVerdict,
  proposedBoxPct: BoxPct | null,
  xpEarned: number,
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(USER_VOTES_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const next = parsed && typeof parsed === 'object' ? { ...parsed } : {};
    next[wordKey] = {
      verdict,
      proposedBoxPct,
      boxPct: proposedBoxPct,
      xpEarned,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(USER_VOTES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

async function fetchJson<T>(url: string, init?: RequestInit, timeoutMs = 15000): Promise<T> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && timeoutMs > 0 ? globalThis.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller ? controller.signal : init?.signal,
    });
    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      const msg =
        parsed && typeof parsed.error === 'string'
          ? parsed.error
          : `Request failed (${res.status})`;
      throw new Error(msg);
    }
    if (!parsed) {
      throw new Error('Unexpected empty response from campaign server');
    }
    return parsed as unknown as T;
  } finally {
    if (timer !== null) {
      globalThis.clearTimeout(timer);
    }
  }
}

export const DEFAULT_FEATURED_CAMPAIGN: CampaignSummary = {
  slug: 'community-second-witness',
  title: 'Approve Proposed Mappings',
  seasonTag: 'Community 2nd Witness',
  subtitle: 'Review & approve word boxes proposed by fellow readers',
  description:
    'Review and confirm word-box alignments proposed by fellow readers — 2 witnesses promote each fix live.',
  featured: true,
  status: 'active',
  manuscripts: ['1qisa-a', 'leningrad-codex', 'codex-vaticanus', 'codex-sinaiticus'],
  targetVersesCount: 0,
  totalWords: 0,
  confirmedWords: 0,
  proposedWords: 0,
  flaggedWords: 0,
  aiWords: 0,
  neuralAlignedWords: 0,
  needsHumanWords: 0,
  pctComplete: 0,
  pctAlignedOrConfirmed: 0,
  pctHumanConfirmed: 0,
  exceptionQueueCount: 0,
  allQueueCount: 0,
  contributorCount: 0,
  awaitingSecondWitnessCount: 0,
  proposedCount: 0,
  verifiedCount: 0,
  remainingProposed: 0,
};

export function invalidateCampaignCache(): void {
  invalidateOpsCache([
    OPS_CACHE_PREFIXES.CAMPAIGNS,
    OPS_CACHE_PREFIXES.CONTRIBUTOR_PROFILE,
  ]);
}

export async function fetchCampaignsList(): Promise<CampaignListResponse> {
  const res = await getOrFetchCached(
    `${OPS_CACHE_PREFIXES.CAMPAIGNS_LIST}${OPS_WORKER_URL}:v2`,
    () => fetchJson<CampaignListResponse>(`${OPS_WORKER_URL}/api/campaigns`),
    { ttlMs: DEFAULT_OPS_CACHE_TTL_MS, persistSession: true },
  );
  const filtered = Array.isArray(res?.campaigns)
    ? res.campaigns.filter((c) => c.slug !== 'advent-nativity')
    : [];
  return {
    ...res,
    campaigns: filtered,
  };
}

export async function fetchCampaignsSummary(): Promise<CampaignSummary> {
  try {
    const res = await fetchCampaignsList();
    const list = Array.isArray(res?.campaigns)
      ? res.campaigns.filter((c) => c.slug !== 'advent-nativity')
      : [];
    const featured =
      list.find((c) => c.slug === 'community-second-witness') ??
      list.find((c) => c.featured) ??
      list[0];
    return featured ?? DEFAULT_FEATURED_CAMPAIGN;
  } catch {
    return DEFAULT_FEATURED_CAMPAIGN;
  }
}

export async function fetchCampaignDetail(
  slug: string,
  voterUid?: string,
  mode: CampaignQueueMode = 'exceptions',
  queueLimit = 80,
): Promise<CampaignDetailResponse> {
  const normalizedSlug = slug === 'advent-nativity' ? 'community-second-witness' : slug;
  const uid = voterUid ?? getCampaignVoterUid();
  const params = new URLSearchParams();
  if (uid) params.set('voterUid', uid);
  params.set('mode', mode);
  params.set('queueLimit', String(queueLimit));
  const cacheKey = `${OPS_CACHE_PREFIXES.CAMPAIGNS_DETAIL}${OPS_WORKER_URL}:${encodeURIComponent(normalizedSlug)}:${encodeURIComponent(uid)}:${mode}:${queueLimit}`;
  return getOrFetchCached(
    cacheKey,
    () =>
      fetchJson<CampaignDetailResponse>(
        `${OPS_WORKER_URL}/api/campaigns/${encodeURIComponent(normalizedSlug)}?${params.toString()}`,
      ),
    { ttlMs: DEFAULT_OPS_CACHE_TTL_MS, persistSession: true },
  );
}

export async function fetchContributorProfile(
  voterUid?: string,
): Promise<ContributorProfile | null> {
  const uid = voterUid ?? getCampaignVoterUid();
  const cacheKey = `${OPS_CACHE_PREFIXES.CONTRIBUTOR_PROFILE}${OPS_WORKER_URL}:${encodeURIComponent(uid)}`;
  return getOrFetchCached(
    cacheKey,
    async () => {
      const res = await fetchJson<{
        ok: boolean;
        found?: boolean;
        profile: ContributorProfile | null;
      }>(`${OPS_WORKER_URL}/api/contributors/profile?voterUid=${encodeURIComponent(uid)}`);
      return res.profile ?? null;
    },
    { ttlMs: DEFAULT_OPS_CACHE_TTL_MS, persistSession: true },
  );
}

export async function saveContributorProfile(
  displayName: string,
  lastCampaign?: string,
): Promise<{ ok: boolean; profile: ContributorProfile | null; displayName: string; error?: string }> {
  const cleaned = sanitizeContributorName(displayName);
  if (cleaned.length < 2) {
    return {
      ok: false,
      profile: null,
      displayName: cleaned,
      error: 'Please enter at least 2 characters.',
    };
  }

  const voterUid = getCampaignVoterUid();
  setStoredContributorName(cleaned);

  try {
    const res = await fetchJson<{ ok: boolean; profile: ContributorProfile | null }>(
      `${OPS_WORKER_URL}/api/contributors/profile`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voterUid,
          displayName: cleaned,
          ...(lastCampaign ? { lastCampaign } : {}),
        }),
      },
    );
    if (res.ok) {
      invalidateCampaignCache();
    }
    return {
      ok: Boolean(res.ok),
      profile: res.profile ?? null,
      displayName: res.profile?.displayName ?? cleaned,
    };
  } catch (err) {
    return {
      ok: false,
      profile: null,
      displayName: cleaned,
      error: err instanceof Error ? err.message : 'Could not sync name right now',
    };
  }
}

export async function submitCampaignVote(params: {
  wordKey: string;
  verdict: CampaignVerdict;
  proposedBoxPct?: BoxPct | null;
  contributorName?: string;
  voterUid?: string;
  campaignSlug?: string | null;
}): Promise<CampaignVoteResponse> {
  const voterUid = params.voterUid ?? getCampaignVoterUid();
  const contributorName = sanitizeContributorName(
    params.contributorName ?? getEffectiveContributorName(),
  );
  const cleanBox = params.proposedBoxPct ? clampBoxPct(params.proposedBoxPct) : null;

  const res = await fetchJson<CampaignVoteResponse>(`${OPS_WORKER_URL}/api/validations/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      wordKey: params.wordKey,
      verdict: params.verdict,
      ...(cleanBox ? { proposedBoxPct: cleanBox } : {}),
      voterUid,
      contributorName,
      ...(params.campaignSlug ? { campaignSlug: params.campaignSlug } : {}),
      source: 'campaign_hub',
    }),
  });

  invalidateValidationAndCampaignCaches();

  syncVoteToLocalCache(
    params.wordKey,
    params.verdict,
    cleanBox ?? res.userProposedBoxPct ?? null,
    res.xpEarned ?? 0,
  );

  return res;
}

export async function approveCleanVerse(
  params: ApproveCleanVerseParams,
): Promise<ApproveCleanVerseResponse> {
  const voterUid = params.voterUid ?? getCampaignVoterUid();
  const contributorName = sanitizeContributorName(
    params.contributorName ?? getEffectiveContributorName(),
  );

  const res = await fetchJson<ApproveCleanVerseResponse>(
    `${OPS_WORKER_URL}/api/validations/approve-verse`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bookId: params.bookId,
        chapter: params.chapter,
        verse: params.verse,
        manuscriptId: params.manuscriptId,
        voterUid,
        contributorName,
        ...(params.campaignSlug ? { campaignSlug: params.campaignSlug } : {}),
      }),
    },
  );
  invalidateValidationAndCampaignCaches();
  return res;
}

export function getSpixPatchExportUrl(campaignSlug?: string): string {
  const base = `${OPS_WORKER_URL}/api/campaigns/export-spix-patch`;
  if (!campaignSlug) return base;
  return `${base}?campaign=${encodeURIComponent(campaignSlug)}`;
}
