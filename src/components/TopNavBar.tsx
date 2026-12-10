import React from 'react';
import { Search } from 'lucide-react';
import type { CosmicStage, NavDestination } from '../types/mobile';
import '../styles/topNav.css';

export interface TopNavBarProps {
  activeDestination: NavDestination;
  stage: CosmicStage;
  onGoHome: () => void;
  onSelectDestination: (dest: NavDestination) => void;
  onOpenSearch: () => void;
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
}) => {
  const isArchival = stage === 'overview' && activeDestination === 'explore';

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
    </header>
  );
};

export default TopNavBar;
