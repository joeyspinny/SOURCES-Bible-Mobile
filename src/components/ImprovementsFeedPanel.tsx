import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Heart, Sparkles } from 'lucide-react';
import {
  fetchImprovementsFeed,
  toggleImprovementLike,
  type ImprovementFeedFilter,
  type ImprovementFeedItem,
  type ImprovementFeedStats,
} from '../utils/authEngagementApi';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';

export interface ImprovementsFeedPanelProps {
  isActive: boolean;
  onNavigateDeepLink?: (deepLink: string) => void;
}

const FILTER_OPTIONS: Array<{ id: ImprovementFeedFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'needs_review', label: '2nd Witness' },
  { id: 'mappings', label: 'Mappings' },
  { id: 'product', label: 'Product' },
];

const EMPTY_STATS: ImprovementFeedStats = {
  mappingsVerified: 0,
  mappingsProposed: 0,
  feedbackShipped: 0,
  totalLikes: 0,
};

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 14) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getKindBadge(kind: string, needsSecondWitness: boolean): {
  label: string;
  toneClass: string;
} {
  if (needsSecondWitness || kind === 'mapping_proposed') {
    return { label: 'Needs 2nd Witness', toneClass: 'eh-feed-badge--amber' };
  }
  if (kind === 'mapping_shipped') {
    return { label: 'Mapping Shipped', toneClass: 'eh-feed-badge--emerald' };
  }
  if (kind === 'feedback_shipped') {
    return { label: 'Feedback Shipped', toneClass: 'eh-feed-badge--gold' };
  }
  return { label: 'App Release', toneClass: 'eh-feed-badge--slate' };
}

function formatLocationChip(item: ImprovementFeedItem): string | null {
  const parts: string[] = [];
  if (item.verseRef) {
    parts.push(item.verseRef);
  } else if (item.book && item.chapter) {
    parts.push(
      item.verse ? `${item.book} ${item.chapter}:${item.verse}` : `${item.book} ${item.chapter}`,
    );
  }
  if (item.manuscriptName) {
    parts.push(item.manuscriptName);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

export const ImprovementsFeedPanel: React.FC<ImprovementsFeedPanelProps> = ({
  isActive,
  onNavigateDeepLink,
}) => {
  const [filter, setFilter] = useState<ImprovementFeedFilter>('all');
  const [items, setItems] = useState<ImprovementFeedItem[]>([]);
  const [stats, setStats] = useState<ImprovementFeedStats>(EMPTY_STATS);
  const [nextReviewDeepLink, setNextReviewDeepLink] = useState<string>('?campaign=community-second-witness');
  const [loading, setLoading] = useState<boolean>(false);
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});
  const [nudgedReviews, setNudgedReviews] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isActive) return;
    let alive = true;
    setLoading(true);
    void fetchImprovementsFeed(filter, 40).then((res) => {
      if (!alive) return;
      setItems(res.items);
      setStats(res.stats);
      if (res.nextReviewDeepLink) {
        setNextReviewDeepLink(res.nextReviewDeepLink);
      }
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [isActive, filter]);

  const handleToggleLike = useCallback(
    async (item: ImprovementFeedItem) => {
      if (likingIds[item.id]) return;
      void hapticLight();

      const optimisticLiked = !item.likedByMe;
      const optimisticCount = Math.max(0, item.likeCount + (optimisticLiked ? 1 : -1));
      const fallbackReviewLink =
        item.reviewDeepLink || nextReviewDeepLink || '?campaign=community-second-witness';

      setLikingIds((prev) => ({ ...prev, [item.id]: true }));
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? { ...entry, likedByMe: optimisticLiked, likeCount: optimisticCount }
            : entry,
        ),
      );
      setStats((prev) => ({
        ...prev,
        totalLikes: Math.max(0, prev.totalLikes + (optimisticLiked ? 1 : -1)),
      }));

      if (optimisticLiked) {
        setNudgedReviews((prev) => ({ ...prev, [item.id]: fallbackReviewLink }));
      } else {
        setNudgedReviews((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      }

      try {
        const res = await toggleImprovementLike(item.id);
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? { ...entry, likedByMe: res.liked, likeCount: res.likeCount }
              : entry,
          ),
        );
        if (res.liked) {
          setNudgedReviews((prev) => ({
            ...prev,
            [item.id]: res.suggestedReviewDeepLink || fallbackReviewLink,
          }));
        } else {
          setNudgedReviews((prev) => {
            const next = { ...prev };
            delete next[item.id];
            return next;
          });
        }
      } finally {
        setLikingIds((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      }
    },
    [likingIds, nextReviewDeepLink],
  );

  const handleNavigate = useCallback(
    (deepLink: string) => {
      void hapticMedium();
      onNavigateDeepLink?.(deepLink);
    },
    [onNavigateDeepLink],
  );

  return (
    <div className="eh-feed-panel" data-testid="improvements-feed-panel">
      {/* Compact 3-Metric Volume Header */}
      <section className="eh-feed-stats" aria-label="Community improvement volume">
        <div className="eh-feed-stat-tile" data-testid="feed-stat-verified">
          <span className="eh-feed-stat-num">{stats.mappingsVerified}</span>
          <span className="eh-feed-stat-label">Verified Mappings</span>
        </div>
        <div className="eh-feed-stat-tile eh-feed-stat-tile--amber" data-testid="feed-stat-proposed">
          <span className="eh-feed-stat-num">{stats.mappingsProposed}</span>
          <span className="eh-feed-stat-label">Needs 2nd Witness</span>
        </div>
        <div className="eh-feed-stat-tile eh-feed-stat-tile--gold" data-testid="feed-stat-shipped">
          <span className="eh-feed-stat-num">{stats.feedbackShipped}</span>
          <span className="eh-feed-stat-label">Product Shipped</span>
        </div>
      </section>

      {/* Clean Filter Pill Bar */}
      <div className="eh-feed-filters" role="group" aria-label="Filter improvements feed">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              className={`eh-feed-filter-pill${active ? ' is-active' : ''}`}
              aria-pressed={active}
              data-testid={`feed-filter-${opt.id}`}
              onClick={() => {
                void hapticSelection();
                setFilter(opt.id);
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Feed Items */}
      {loading && items.length === 0 ? (
        <div className="eh-empty-state" role="status">
          <p>Loading shipped improvements &amp; review queue…</p>
        </div>
      ) : items.length === 0 ? (
        <div className="eh-empty-state" data-testid="feed-empty-state">
          <Sparkles size={20} color="#e5b95c" aria-hidden="true" />
          <p>No items match this filter yet.</p>
          {filter !== 'all' && (
            <button
              type="button"
              className="eh-btn eh-btn--sm"
              onClick={() => {
                void hapticSelection();
                setFilter('all');
              }}
            >
              Show All Improvements
            </button>
          )}
        </div>
      ) : (
        <div className="eh-feed-list">
          {items.map((item) => {
            const badge = getKindBadge(item.kind, item.needsSecondWitness);
            const locationChip = formatLocationChip(item);
            const relTime = formatRelativeTime(item.createdAt);
            const isPublicAuthor = Boolean(item.authorIsPublic && item.authorName);
            const reviewTarget =
              item.reviewDeepLink || item.deepLink || '?campaign=community-second-witness';
            const nudgeTarget = nudgedReviews[item.id];

            return (
              <article
                key={item.id}
                className={`eh-feed-card${
                  item.needsSecondWitness ? ' eh-feed-card--needs-review' : ''
                }`}
                data-testid="feed-item-card"
                data-item-id={item.id}
              >
                <div className="eh-feed-card-top">
                  <span className={`eh-feed-badge ${badge.toneClass}`}>{badge.label}</span>
                  {relTime ? <span className="eh-feed-time">{relTime}</span> : null}
                </div>

                <h3 className="eh-feed-title">{item.title}</h3>
                {item.summary ? <p className="eh-feed-summary">{item.summary}</p> : null}

                {(locationChip || true) && (
                  <div className="eh-feed-meta-row">
                    {locationChip ? (
                      <span className="eh-feed-location-chip">{locationChip}</span>
                    ) : null}
                    <span className="eh-feed-author" data-testid="feed-item-author">
                      {isPublicAuthor ? (
                        <>
                          <span>by {item.authorName}</span>
                          {item.authorTierName ? (
                            <span className="eh-feed-tier-pill">{item.authorTierName}</span>
                          ) : item.authorTierLevel ? (
                            <span className="eh-feed-tier-pill">Tier {item.authorTierLevel}</span>
                          ) : null}
                        </>
                      ) : (
                        <span>Community Contributor</span>
                      )}
                    </span>
                  </div>
                )}

                <div className="eh-feed-actions">
                  <button
                    type="button"
                    className={`eh-feed-like-btn${item.likedByMe ? ' is-liked' : ''}`}
                    aria-pressed={item.likedByMe}
                    aria-label={
                      item.likedByMe
                        ? `Unlike ${item.title} (${item.likeCount} likes)`
                        : `Like ${item.title} (${item.likeCount} likes)`
                    }
                    disabled={Boolean(likingIds[item.id])}
                    data-testid="feed-like-btn"
                    onClick={() => void handleToggleLike(item)}
                  >
                    <Heart
                      size={15}
                      aria-hidden="true"
                      fill={item.likedByMe ? 'currentColor' : 'none'}
                    />
                    <span>{item.likedByMe ? 'Liked' : 'Like'}</span>
                    <span className="eh-feed-like-count">{item.likeCount}</span>
                  </button>

                  {item.needsSecondWitness ? (
                    <button
                      type="button"
                      className="eh-feed-review-btn"
                      data-testid="feed-review-btn"
                      onClick={() => handleNavigate(reviewTarget)}
                    >
                      <span>2nd Witness Review</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  ) : item.deepLink ? (
                    <button
                      type="button"
                      className="eh-feed-view-btn"
                      data-testid="feed-view-btn"
                      onClick={() => handleNavigate(item.deepLink!)}
                    >
                      <span>View</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {nudgeTarget ? (
                  <div
                    className="eh-feed-nudge"
                    role="status"
                    data-testid="feed-like-review-nudge"
                  >
                    <span className="eh-feed-nudge-text">
                      Thanks for liking! Ready to give a 2nd-witness review?
                    </span>
                    <button
                      type="button"
                      className="eh-feed-nudge-btn"
                      data-testid="feed-nudge-review-btn"
                      onClick={() => handleNavigate(nudgeTarget)}
                    >
                      <span>Review a Mapping</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ImprovementsFeedPanel;
