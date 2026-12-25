import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Award,
  Check,
  Cloud,
  CloudDownload,
  Compass,
  Crown,
  LogIn,
  LogOut,
  Pause,
  Play,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  User,
  X,
} from 'lucide-react';
import {
  ENGAGEMENT_TIERS,
  fetchAuthMe,
  fetchLeaderboard,
  getAuthEngagementSnapshot,
  getTierForLevel,
  logoutSession,
  subscribeAuthEngagement,
  trackEngagementEvent,
  updateAuthProfile,
  type AuthEngagementSnapshot,
  type LeaderboardResponse,
} from '../utils/authEngagementApi';
import { getEffectiveContributorName } from '../utils/campaignApi';
import { isDynamicImageryMode } from '../utils/nativePlatform';
import {
  cancelPack,
  clearAllOfflineImagery,
  deletePack,
  downloadPack,
  getOfflinePacksSnapshot,
  hydrateOfflineState,
  onOfflinePackCompleted,
  pausePack,
  subscribeOfflineState,
  type OfflinePackId,
  type OfflinePackState,
} from '../utils/offlineImageryManager';
import { getModalPortalRoot } from '../utils/portalRoot';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { ImprovementsFeedPanel } from './ImprovementsFeedPanel';
import { OptionalLoginPrompt } from './OptionalLoginPrompt';
import '../styles/engagementHub.css';

export type EngagementProfileTab = 'journey' | 'feed' | 'leaderboard' | 'offline';

export interface EngagementProfileDrawerProps {
  isOpen: boolean;
  initialTab?: EngagementProfileTab;
  formattedReadingTime?: string;
  readingSeconds?: number;
  onClose: () => void;
  onOpenLogin?: () => void;
  onNavigateAction?: (actionKey: string) => void;
  onNavigateDeepLink?: (deepLink: string) => void;
}

function formatMb(bytes: number, estimatedMb: number, downloadedFiles: number, totalFiles: number): string {
  if (bytes > 0) {
    const mb = bytes / (1024 * 1024);
    return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  }
  if (downloadedFiles > 0 && totalFiles > 0) {
    const est = (downloadedFiles / totalFiles) * estimatedMb;
    return `${est < 10 ? est.toFixed(1) : Math.round(est)} MB`;
  }
  return `0 MB`;
}

function formatReadingFallback(seconds?: number): string {
  const s = Math.max(0, Math.floor(seconds ?? 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem}s`;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

export const EngagementProfileDrawer: React.FC<EngagementProfileDrawerProps> = ({
  isOpen,
  initialTab = 'journey',
  formattedReadingTime,
  readingSeconds,
  onClose,
  onOpenLogin,
  onNavigateAction,
  onNavigateDeepLink,
}) => {
  const [activeTab, setActiveTab] = useState<EngagementProfileTab>(initialTab);
  const [authSnap, setAuthSnap] = useState<AuthEngagementSnapshot>(() =>
    getAuthEngagementSnapshot(),
  );
  const [offlinePacks, setOfflinePacks] = useState<OfflinePackState[]>(() =>
    getOfflinePacksSnapshot(),
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);
  const [loadingLb, setLoadingLb] = useState(false);
  const [nameInput, setNameInput] = useState(
    () => getAuthEngagementSnapshot().engagement.displayName ?? '',
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);
  const [internalLoginOpen, setInternalLoginOpen] = useState(false);
  const hasEditedNameRef = useRef(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const dynamicCdnActive = useMemo(() => isDynamicImageryMode(), []);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  useEffect(() => {
    const unsubAuth = subscribeAuthEngagement((next) => {
      setAuthSnap(next);
      if (next.engagement.displayName && !hasEditedNameRef.current) {
        setNameInput(next.engagement.displayName);
      }
    });
    const unsubOffline = subscribeOfflineState((packs) => {
      setOfflinePacks(packs);
    });
    const unsubComplete = onOfflinePackCompleted((pack) => {
      void trackEngagementEvent('download_offline_pack', { packId: pack.id });
    });
    return () => {
      unsubAuth();
      unsubOffline();
      unsubComplete();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void fetchAuthMe();
    void hydrateOfflineState();
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'leaderboard') return;
    let alive = true;
    setLoadingLb(true);
    void fetchLeaderboard(30).then((res) => {
      if (alive) {
        setLeaderboard(res);
        setLoadingLb(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (internalLoginOpen) return;
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      void hapticLight();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, internalLoginOpen, onClose]);

  const handleToggleLeaderboardOptIn = useCallback(async () => {
    void hapticSelection();
    const nextVal = !authSnap.engagement.showOnLeaderboard;
    setSavingProfile(true);
    setProfileNotice(null);
    await updateAuthProfile({
      showOnLeaderboard: nextVal,
      ...(nameInput.trim().length >= 2 ? { displayName: nameInput.trim() } : {}),
    });
    const refreshedLb = await fetchLeaderboard(30);
    setLeaderboard(refreshedLb);
    setSavingProfile(false);
    setProfileNotice(
      nextVal
        ? 'Your display name is now visible on the public leaderboard.'
        : 'Your name is hidden — you now appear under an anonymous placeholder.',
    );
  }, [authSnap.engagement.showOnLeaderboard, nameInput]);

  const handleSaveDisplayName = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const cleaned = nameInput.trim();
      if (cleaned.length < 2) {
        setProfileNotice('Please enter at least 2 characters for your display name.');
        return;
      }
      void hapticMedium();
      setSavingProfile(true);
      setProfileNotice(null);
      await updateAuthProfile({ displayName: cleaned });
      if (activeTab === 'leaderboard') {
        const refreshedLb = await fetchLeaderboard(30);
        setLeaderboard(refreshedLb);
      }
      setSavingProfile(false);
      setProfileNotice('Display name updated.');
    },
    [activeTab, nameInput],
  );

  const handleOpenSignIn = useCallback(() => {
    void hapticSelection();
    if (onOpenLogin) {
      onOpenLogin();
    } else {
      setInternalLoginOpen(true);
    }
  }, [onOpenLogin]);

  const handleClearAllOffline = useCallback(async () => {
    void hapticMedium();
    setClearingAll(true);
    try {
      await clearAllOfflineImagery();
    } finally {
      setClearingAll(false);
    }
  }, []);

  if (!isOpen || typeof document === 'undefined') return null;

  const { authenticated, user, engagement } = authSnap;
  const currentTier = getTierForLevel(engagement.tierLevel);
  const readingDisplay = formattedReadingTime || formatReadingFallback(readingSeconds);
  const hasAnyOfflineData = offlinePacks.some(
    (p) => p.downloadedFiles > 0 || p.status === 'downloading' || p.status === 'paused' || p.status === 'complete',
  );

  return (
    <>
      {createPortal(
        <div
          className="eh-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="engagement-drawer-title"
          data-testid="engagement-profile-drawer"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              void hapticLight();
              onClose();
            }
          }}
        >
          <div className="eh-sheet" onClick={(e) => e.stopPropagation()}>
            {/* Sticky Compact Header */}
            <div className="eh-header">
              <div className="eh-header-text">
                <h2 className="eh-title" id="engagement-drawer-title">
                  Tier {currentTier.level} · {currentTier.name}
                </h2>
                <p className="eh-subtitle">
                  {engagement.xp} XP · {authenticated && user?.displayName ? user.displayName : getEffectiveContributorName()}
                </p>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                className="eh-close-btn"
                onClick={() => {
                  void hapticLight();
                  onClose();
                }}
                aria-label="Close profile and offline packs"
                data-testid="engagement-drawer-close"
              >
                <X size={18} />
              </button>
            </div>

            {/* 4-Tab Switcher */}
            <div className="eh-tabs" role="tablist" aria-label="Profile sections">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'journey'}
                className={`eh-tab-btn${activeTab === 'journey' ? ' is-active' : ''}`}
                data-testid="profile-tab-journey"
                onClick={() => {
                  void hapticSelection();
                  setActiveTab('journey');
                }}
              >
                <Compass size={14} aria-hidden="true" />
                <span>Journey</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'feed'}
                className={`eh-tab-btn${activeTab === 'feed' ? ' is-active' : ''}`}
                data-testid="profile-tab-feed"
                onClick={() => {
                  void hapticSelection();
                  setActiveTab('feed');
                }}
              >
                <Activity size={14} aria-hidden="true" />
                <span>Feed</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'leaderboard'}
                className={`eh-tab-btn${activeTab === 'leaderboard' ? ' is-active' : ''}`}
                data-testid="profile-tab-leaderboard"
                onClick={() => {
                  void hapticSelection();
                  setActiveTab('leaderboard');
                }}
              >
                <Trophy size={14} aria-hidden="true" />
                <span>Leaderboard</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'offline'}
                className={`eh-tab-btn${activeTab === 'offline' ? ' is-active' : ''}`}
                data-testid="profile-tab-offline"
                onClick={() => {
                  void hapticSelection();
                  setActiveTab('offline');
                }}
              >
                <CloudDownload size={14} aria-hidden="true" />
                <span>Offline</span>
              </button>
            </div>

            <div className="eh-body">
              {activeTab === 'feed' && (
                <ImprovementsFeedPanel
                  isActive={isOpen && activeTab === 'feed'}
                  onNavigateDeepLink={(deepLink) => {
                    if (onNavigateDeepLink) {
                      onNavigateDeepLink(deepLink);
                    }
                    if (!/[?&](drawer|tab)=(profile|journey|feed|leaderboard|offline)\b/i.test(deepLink)) {
                      onClose();
                    }
                  }}
                />
              )}

              {activeTab === 'journey' && (
                <>
                  {/* Tier Hero Card */}
                  <section className="eh-card eh-card--gold" aria-label="Current tier progress">
                    <div className="eh-tier-hero-row">
                      <div className="eh-tier-badge-wrap">
                        <span className="eh-tier-emblem" aria-hidden="true">
                          {currentTier.level === 5 ? (
                            <Crown size={20} />
                          ) : currentTier.level >= 3 ? (
                            <Sparkles size={20} />
                          ) : (
                            <Award size={20} />
                          )}
                        </span>
                        <div>
                          <h3 className="eh-tier-name">
                            Tier {currentTier.level} {currentTier.name}
                          </h3>
                          <p className="eh-tier-sub">{currentTier.unlockSummary}</p>
                        </div>
                      </div>
                      <span className="eh-xp-pill">{engagement.xp} XP</span>
                    </div>

                    <div className="eh-progress-track" aria-hidden="true">
                      <div
                        className="eh-progress-fill"
                        style={{ width: `${engagement.progressPct}%` }}
                      />
                    </div>
                    <div className="eh-progress-meta">
                      <span>
                        {engagement.nextTierName
                          ? `Next: Tier ${engagement.nextTierLevel} ${engagement.nextTierName}`
                          : 'Highest tier reached — Co-Creator'}
                      </span>
                      <span>
                        {engagement.nextTierName
                          ? `${engagement.xpToNextTier} XP to go (${engagement.progressPct}%)`
                          : `${engagement.counts.acceptedFixes} fixes · ${engagement.counts.feedbackActedOn} feedback acted on`}
                      </span>
                    </div>
                  </section>

                  {/* 5-Stage Visual Progression Ladder */}
                  <section className="eh-card" aria-label="5-stage progression ladder">
                    <p className="eh-section-label">5-Tier Progression Ladder</p>
                    <div className="eh-ladder">
                      {ENGAGEMENT_TIERS.map((tier) => {
                        const isReached = engagement.tierLevel >= tier.level;
                        const isCurrent = engagement.tierLevel === tier.level;
                        return (
                          <div
                            key={tier.id}
                            className={`eh-ladder-step${isReached ? ' is-reached' : ''}${
                              isCurrent ? ' is-current' : ''
                            }`}
                          >
                            <span className="eh-ladder-num">{tier.level}</span>
                            <div className="eh-ladder-content">
                              <div className="eh-ladder-head">
                                <span className="eh-ladder-title">
                                  {tier.name}
                                  {isCurrent ? ' (Current)' : ''}
                                </span>
                                <span className="eh-ladder-req">{tier.requirement}</span>
                              </div>
                              <p className="eh-ladder-desc">{tier.unlockSummary}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Interactive Onboarding Checklist */}
                  <section className="eh-card" aria-label="Ways to earn XP">
                    <p className="eh-section-label">Onboarding &amp; Contribution Checklist</p>
                    <div className="eh-checklist">
                      {engagement.milestones.map((item) => {
                        const clickable = Boolean(item.actionKey && onNavigateAction);
                        return (
                          <button
                            key={item.key}
                            type="button"
                            className={`eh-check-item${item.completed ? ' is-done' : ''}`}
                            disabled={!clickable}
                            onClick={() => {
                              if (item.actionKey && onNavigateAction) {
                                void hapticSelection();
                                onNavigateAction(item.actionKey);
                              }
                            }}
                            data-testid={`milestone-${item.key}`}
                          >
                            <span className="eh-check-left">
                              <span className="eh-check-dot" aria-hidden="true">
                                {item.completed ? <Check size={13} /> : null}
                              </span>
                              <span>
                                <span className="eh-check-label">{item.label}</span>
                                <span className="eh-check-desc">{item.description}</span>
                              </span>
                            </span>
                            <span className="eh-check-xp">
                              {item.completed && !item.repeatable
                                ? 'Done'
                                : `+${item.xp} XP`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Compact Optional Account Card */}
                  <section className="eh-card" aria-label="Account status">
                    <p className="eh-section-label">Account (Optional)</p>
                    {authenticated && user ? (
                      <>
                        <div className="eh-tier-hero-row">
                          <div className="eh-tier-badge-wrap">
                            <span className="eh-tier-emblem" aria-hidden="true">
                              <User size={18} />
                            </span>
                            <div>
                              <div className="eh-ladder-title">
                                {user.displayName || user.email || 'Signed-in Contributor'}
                              </div>
                              <div className="eh-tier-sub">
                                Signed in via {user.provider}
                                {user.email ? ` · ${user.email}` : ''}
                              </div>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="eh-btn eh-btn--ghost eh-btn--full"
                          onClick={() => {
                            void hapticLight();
                            void logoutSession();
                          }}
                          data-testid="profile-signout-btn"
                        >
                          <LogOut size={16} aria-hidden="true" />
                          <span>Sign out</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="eh-tier-sub" style={{ margin: 0 }}>
                          Exploring as guest. Sign in only if you want cross-device sync and
                          updates when your fixes or feedback are acted on.
                        </p>
                        <button
                          type="button"
                          className="eh-btn eh-btn--gold eh-btn--full"
                          onClick={handleOpenSignIn}
                          data-testid="profile-signin-btn"
                        >
                          <LogIn size={16} aria-hidden="true" />
                          <span>Sign in (Optional)</span>
                        </button>
                      </>
                    )}
                  </section>
                </>
              )}

              {activeTab === 'leaderboard' && (() => {
                const selfStanding = leaderboard?.self ?? null;
                const standingRank =
                  selfStanding && selfStanding.rank > 0
                    ? selfStanding.rank
                    : engagement.rank;
                const standingTierLevel = selfStanding?.tierLevel ?? engagement.tierLevel;
                const standingTierName = selfStanding?.tierName ?? engagement.tierName;
                const standingXp = selfStanding?.xp ?? engagement.xp;
                const standingAcceptedFixes =
                  selfStanding?.acceptedFixes ?? engagement.counts.acceptedFixes;
                const standingFeedbackActedOn =
                  selfStanding?.feedbackActedOn ?? engagement.counts.feedbackActedOn;
                const standingValidationsCount =
                  selfStanding?.validationsCount ?? engagement.counts.validations;
                const participantCount =
                  leaderboard?.totalParticipants ?? leaderboard?.entries.length ?? 0;

                return (
                <>
                  {/* Explicit Privacy Opt-In Toggle + Name Editor */}
                  <section className="eh-card" aria-label="Leaderboard privacy settings">
                    <p className="eh-section-label">Leaderboard Visibility</p>
                    <div
                      className="eh-toggle-row"
                      onClick={handleToggleLeaderboardOptIn}
                      role="presentation"
                    >
                      <div className="eh-toggle-text">
                        <div className="eh-toggle-title">Show my name on leaderboard</div>
                        <div className="eh-toggle-sub">
                          Off by default. You still appear on the leaderboard under an anonymous placeholder unless you turn this on.
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={engagement.showOnLeaderboard}
                        aria-label="Show my name on leaderboard"
                        className="eh-switch"
                        disabled={savingProfile}
                        data-testid="leaderboard-optin-toggle"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleLeaderboardOptIn();
                        }}
                      />
                    </div>

                    <form className="eh-input-row" onSubmit={handleSaveDisplayName}>
                      <input
                        type="text"
                        className="eh-input"
                        placeholder="Display name (e.g. Scribe Sarah)"
                        maxLength={32}
                        value={nameInput}
                        onChange={(e) => {
                          hasEditedNameRef.current = true;
                          setNameInput(e.target.value);
                        }}
                        aria-label="Display name"
                        data-testid="leaderboard-display-name-input"
                      />
                      <button
                        type="submit"
                        className="eh-btn eh-btn--sm"
                        disabled={savingProfile || nameInput.trim().length < 2}
                        data-testid="leaderboard-save-name-btn"
                      >
                        Save
                      </button>
                    </form>

                    {profileNotice && (
                      <div className="eh-tier-sub" role="status">
                        {profileNotice}
                      </div>
                    )}
                  </section>

                  {/* Private Standing Summary (always visible even when opted out) */}
                  <section
                    className="eh-card eh-card--gold"
                    aria-label="Your private standing"
                    data-testid="leaderboard-your-standing"
                  >
                    <p className="eh-section-label">Your Standing (Private to You)</p>
                    <div className="eh-lb-row is-self" style={{ border: 0, padding: 0, background: 'transparent' }}>
                      <div className="eh-lb-left">
                        <span className="eh-lb-rank">
                          {standingRank ? `#${standingRank}` : '—'}
                        </span>
                        <div className="eh-lb-info">
                          <div className="eh-lb-name">
                            <span className="eh-lb-name-text">
                              {engagement.displayName || getEffectiveContributorName()}
                            </span>
                            {!engagement.showOnLeaderboard && (
                              <span className="eh-lb-standing-status">(Anonymous on board)</span>
                            )}
                          </div>
                          <div className="eh-lb-meta">
                            Tier {standingTierLevel} {standingTierName} ·{' '}
                            {standingAcceptedFixes} accepted fixes ·{' '}
                            {standingValidationsCount} reviews ·{' '}
                            {standingFeedbackActedOn} feedback acted on
                          </div>
                        </div>
                      </div>
                      <span className="eh-lb-xp">{standingXp} XP</span>
                    </div>
                  </section>

                  {/* Unified Community Leaderboard (Opted-In + Anonymous Placeholders) */}
                  <section
                    className="eh-card"
                    aria-label="Community leaderboard"
                    data-testid="community-leaderboard-section"
                  >
                    <div className="eh-lb-head">
                      <p className="eh-section-label">
                        Community Leaderboard ({participantCount})
                      </p>
                      <p className="eh-lb-sub">
                        Mobile &amp; Desktop combined · Non-opted-in members shown anonymously
                      </p>
                    </div>
                    {loadingLb ? (
                      <p className="eh-tier-sub">Loading contributor standings…</p>
                    ) : !leaderboard || leaderboard.entries.length === 0 ? (
                      <div className="eh-empty-state">
                        <Shield size={22} color="#e5b95c" aria-hidden="true" />
                        <p>
                          No community standings yet. Validate a word box or explore
                          manuscripts to appear on the leaderboard.
                        </p>
                      </div>
                    ) : (
                      <div className="eh-lb-list">
                        {leaderboard.entries.map((entry) => (
                          <div
                            key={`${entry.rank}-${entry.id}`}
                            className={`eh-lb-row${entry.isSelf ? ' is-self' : ''}${
                              entry.isAnonymous ? ' is-anon' : ''
                            }`}
                            data-testid="leaderboard-entry-row"
                            data-entry-id={entry.id}
                            data-is-anonymous={entry.isAnonymous ? 'true' : 'false'}
                            data-is-self={entry.isSelf ? 'true' : 'false'}
                          >
                            <div className="eh-lb-left">
                              <span className="eh-lb-rank">#{entry.rank}</span>
                              <div className="eh-lb-info">
                                <div className="eh-lb-name">
                                  <span className="eh-lb-name-text">{entry.displayName}</span>
                                  {entry.isAnonymous === true && (
                                    <span className="eh-lb-tag eh-lb-tag--anon">Anonymous</span>
                                  )}
                                  {entry.isSelf === true && (
                                    <span className="eh-lb-tag eh-lb-tag--self">You</span>
                                  )}
                                </div>
                                <div className="eh-lb-meta">
                                  Tier {entry.tierLevel} {entry.tierName} · {entry.acceptedFixes} fixes ·{' '}
                                  {entry.validationsCount} reviews
                                </div>
                              </div>
                            </div>
                            <span className="eh-lb-xp">{entry.xp} XP</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
                );
              })()}

              {activeTab === 'offline' && (
                <>
                  {/* Reading Time & Streaming Status */}
                  <section className="eh-card eh-card--gold" aria-label="Reading time and CDN status">
                    <div className="eh-tier-hero-row">
                      <div className="eh-tier-badge-wrap">
                        <span className="eh-tier-emblem" aria-hidden="true">
                          <Cloud size={20} />
                        </span>
                        <div>
                          <h3 className="eh-tier-name">Active Scripture Time: {readingDisplay}</h3>
                          <p className="eh-tier-sub">
                            {dynamicCdnActive
                              ? 'Dynamic CDN manuscript streaming is active — folios stream on demand and cache locally.'
                              : 'Save manuscript packs below for instant offline high-res folio reading.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* 4 Offline Manuscript Imagery Packs */}
                  {offlinePacks.map((pack) => {
                    const pct =
                      pack.totalFiles > 0
                        ? Math.min(100, Math.round((pack.downloadedFiles / pack.totalFiles) * 100))
                        : 0;
                    const downloadedMb = formatMb(
                      pack.bytesDownloaded,
                      pack.estimatedMb,
                      pack.downloadedFiles,
                      pack.totalFiles,
                    );
                    const isDownloading = pack.status === 'downloading';
                    const isPaused = pack.status === 'paused';
                    const isComplete = pack.status === 'complete';

                    return (
                      <section
                        key={pack.id}
                        className={`eh-pack-card${isComplete ? ' is-complete' : ''}`}
                        data-testid={`offline-pack-${pack.id}`}
                      >
                        <div className="eh-pack-head">
                          <div style={{ minWidth: 0 }}>
                            <h4 className="eh-pack-title">{pack.title}</h4>
                            <p className="eh-pack-sub">
                              {pack.subtitle} · {pack.era}
                            </p>
                          </div>
                          <span className="eh-pack-size">~{pack.estimatedMb} MB</span>
                        </div>

                        <div className="eh-progress-track" aria-hidden="true">
                          <div
                            className={`eh-progress-fill${
                              isComplete ? ' eh-progress-fill--emerald' : ''
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="eh-progress-meta">
                          <span>
                            {pack.downloadedFiles} / {pack.totalFiles} folios ({pct}%)
                          </span>
                          <span>
                            {downloadedMb} / ~{pack.estimatedMb} MB
                          </span>
                        </div>

                        {pack.error && (
                          <div className="eh-status-banner eh-status-banner--err">
                            {pack.error}
                          </div>
                        )}

                        <div className="eh-pack-actions">
                          {isDownloading ? (
                            <>
                              <button
                                type="button"
                                className="eh-btn eh-btn--sm"
                                onClick={() => {
                                  void hapticLight();
                                  pausePack(pack.id as OfflinePackId);
                                }}
                                data-testid={`offline-pause-${pack.id}`}
                              >
                                <Pause size={15} aria-hidden="true" />
                                <span>Pause</span>
                              </button>
                              <button
                                type="button"
                                className="eh-btn eh-btn--danger eh-btn--sm"
                                onClick={() => {
                                  void hapticLight();
                                  void cancelPack(pack.id as OfflinePackId);
                                }}
                                data-testid={`offline-cancel-${pack.id}`}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                                <span>Cancel</span>
                              </button>
                            </>
                          ) : isPaused ? (
                            <>
                              <button
                                type="button"
                                className="eh-btn eh-btn--gold eh-btn--sm"
                                onClick={() => {
                                  void hapticMedium();
                                  void downloadPack(pack.id as OfflinePackId);
                                }}
                                data-testid={`offline-resume-${pack.id}`}
                              >
                                <Play size={15} aria-hidden="true" />
                                <span>Resume</span>
                              </button>
                              <button
                                type="button"
                                className="eh-btn eh-btn--danger eh-btn--sm"
                                onClick={() => {
                                  void hapticLight();
                                  void deletePack(pack.id as OfflinePackId);
                                }}
                                data-testid={`offline-delete-${pack.id}`}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            </>
                          ) : isComplete ? (
                            <button
                              type="button"
                              className="eh-btn eh-btn--danger eh-btn--sm"
                              onClick={() => {
                                void hapticLight();
                                void deletePack(pack.id as OfflinePackId);
                              }}
                              data-testid={`offline-delete-${pack.id}`}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                              <span>Remove Pack</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="eh-btn eh-btn--gold eh-btn--sm"
                              onClick={() => {
                                void hapticMedium();
                                void downloadPack(pack.id as OfflinePackId);
                              }}
                              data-testid={`offline-download-${pack.id}`}
                            >
                              <CloudDownload size={15} aria-hidden="true" />
                              <span>Download Pack</span>
                            </button>
                          )}
                        </div>
                      </section>
                    );
                  })}

                  <button
                    type="button"
                    className="eh-btn eh-btn--danger eh-btn--full"
                    disabled={!hasAnyOfflineData || clearingAll}
                    onClick={handleClearAllOffline}
                    data-testid="offline-clear-all-btn"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    <span>{clearingAll ? 'Clearing…' : 'Clear All Offline Imagery'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>,
        getModalPortalRoot(),
      )}

      {!onOpenLogin && (
        <OptionalLoginPrompt
          isOpen={internalLoginOpen}
          reason="manual"
          onClose={() => setInternalLoginOpen(false)}
          onAuthenticated={() => setInternalLoginOpen(false)}
        />
      )}
    </>
  );
};

export default EngagementProfileDrawer;
