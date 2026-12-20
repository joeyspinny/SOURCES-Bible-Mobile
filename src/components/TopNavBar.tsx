import React from 'react';
import { Award, Bell, Crown, Search, Sparkles } from 'lucide-react';
import type { CosmicStage, NavDestination } from '../types/mobile';
import type { TierLevel } from '../utils/authEngagementApi';
import '../styles/topNav.css';

export interface TopNavBarProps {
  activeDestination: NavDestination;
  stage: CosmicStage;
  onGoHome: () => void;
  onSelectDestination: (dest: NavDestination) => void;
  onOpenSearch: () => void;
  tierLevel?: TierLevel;
  tierName?: string;
  displayName?: string | null;
  authenticated?: boolean;
  unreadCount?: number;
  onOpenProfile?: () => void;
  onOpenNotifications?: () => void;
}

const DESTINATIONS: Array<{ id: NavDestination; label: string }> = [
  { id: 'explore', label: 'Explore' },
  { id: 'sources', label: 'Sources' },
  { id: 'story', label: 'Story' },
];

export const TopNavBar: React.FC<TopNavBarProps> = ({
  activeDestination,
  stage,
  onGoHome,
  onSelectDestination,
  onOpenSearch,
  tierLevel = 1,
  tierName = 'Explorer',
  displayName,
  authenticated = false,
  unreadCount = 0,
  onOpenProfile,
  onOpenNotifications,
}) => {
  const isArchival = stage === 'overview' && activeDestination === 'explore';
  const shortProfileLabel =
    displayName && displayName.trim()
      ? displayName.trim().split(/\s+/)[0].slice(0, 12)
      : tierName;

  const TierIcon = tierLevel >= 5 ? Crown : tierLevel >= 3 ? Sparkles : Award;

  return (
    <header
      className={`top-nav-bar${isArchival ? ' top-nav-bar--archival' : ''}`}
      data-testid="top-nav-bar"
    >
      <button
        type="button"
        className="top-nav-logo-btn"
        data-testid="home-logo-btn"
        onClick={onGoHome}
        aria-label="SOURCES Bible Home"
        title="Return Home"
      >
        <span className="top-nav-wordmark" aria-hidden="true">
          <span className="top-nav-wordmark-cons">
            <span>S</span>
            <span className="top-nav-wordmark-gap top-nav-wordmark-gap--ou">
              <span className="top-nav-wordmark-vowel top-nav-wordmark-vowel--o">o</span>
              <span className="top-nav-wordmark-vowel top-nav-wordmark-vowel--u">u</span>
            </span>
            <span>RC</span>
            <span className="top-nav-wordmark-gap top-nav-wordmark-gap--e">
              <span className="top-nav-wordmark-vowel top-nav-wordmark-vowel--e">e</span>
            </span>
            <span>S</span>
          </span>
          <span className="top-nav-wordmark-bible">Bible</span>
        </span>
      </button>

      <nav className="top-nav-tabs" role="tablist" aria-label="Primary navigation">
        {DESTINATIONS.map((dest) => {
          const active = activeDestination === dest.id;
          return (
            <button
              key={dest.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`nav-tab-${dest.id}`}
              className={`top-nav-tab${active ? ' is-active' : ''}`}
              onClick={() => onSelectDestination(dest.id)}
            >
              {dest.label}
            </button>
          );
        })}
      </nav>

      <div className="top-nav-actions">
        <button
          type="button"
          className="top-nav-search-btn"
          data-testid="unified-search-btn"
          onClick={onOpenSearch}
          aria-label="Search books, manuscripts, or verses"
          title="Search books, sources & verses"
        >
          <Search size={14} aria-hidden="true" />
          <span className="top-nav-search-label">Search</span>
        </button>

        {onOpenProfile && (
          <button
            type="button"
            className={`top-nav-profile-pill${authenticated ? ' is-authed' : ''}${
              tierLevel >= 5 ? ' is-cocreator' : ''
            }`}
            data-testid="mobile-profile-pill"
            onClick={onOpenProfile}
            aria-label={`Profile and progress: Tier ${tierLevel} ${tierName}${
              authenticated ? ' (Signed in)' : ''
            }`}
            title={`Tier ${tierLevel} ${tierName} · Journey & Offline Packs`}
          >
            <TierIcon size={14} aria-hidden="true" />
            <span className="top-nav-profile-tier" aria-hidden="true">
              T{tierLevel}
            </span>
            <span className="top-nav-profile-label">{shortProfileLabel}</span>
            {authenticated && <span className="top-nav-auth-dot" aria-hidden="true" />}
          </button>
        )}

        {onOpenNotifications && (
          <button
            type="button"
            className="top-nav-bell-btn"
            data-testid="mobile-notifications-bell"
            onClick={onOpenNotifications}
            aria-label={
              unreadCount > 0
                ? `Notifications (${unreadCount} unread)`
                : 'Notifications'
            }
            title="Notifications"
          >
            <Bell size={14} aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="top-nav-bell-badge" data-testid="mobile-notifications-badge">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        )}
      </div>
    </header>
  );
};

export default TopNavBar;
