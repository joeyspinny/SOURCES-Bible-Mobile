import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type {
  DailyFlightSpec,
  DailyGameId,
  DailyPuzzleBundle,
  PlaytestModeId,
  PlaytestProgress,
} from '../types/dailyGames';
import type { WordSearchQuery } from '../types/mobile';
import { getPlaytestProgress, markPlaytestModeDone } from '../utils/dailyGamesApi';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { ScrollSeekVariation } from './ScrollSeekVariation';
import { HybridJourneyVariation } from './HybridJourneyVariation';
import { CommunityWitnessVariation } from './CommunityWitnessVariation';
import { VoteModal } from './VoteModal';

export interface DailyPlaytestHubProps {
  bundle: DailyPuzzleBundle | null;
  initialGame: DailyGameId;
  flightActive: boolean;
  onStartFlight: (spec: Omit<DailyFlightSpec, 'active'>) => void;
  onSkipFlight: () => void;
  onClose: () => void;
  onProgressChange?: (progress: PlaytestProgress) => void;
  onExploreConcordance: (query: WordSearchQuery) => void;
}

const MODE_TABS: Array<{ id: PlaytestModeId; label: string }> = [
  { id: 'scroll-seek', label: '1 · Seek' },
  { id: 'daily-run', label: '2 · Journey' },
  { id: 'witness', label: '3 · Witness' },
];

function resolveInitialMode(game: DailyGameId): PlaytestModeId {
  if (game === 'daily-run') return 'daily-run';
  if (game === 'witness') return 'witness';
  return 'scroll-seek';
}

export const DailyPlaytestHub: React.FC<DailyPlaytestHubProps> = ({
  bundle,
  initialGame,
  flightActive,
  onStartFlight,
  onSkipFlight,
  onClose,
  onProgressChange,
  onExploreConcordance,
}) => {
  const [activeMode, setActiveMode] = useState<PlaytestModeId>(() =>
    resolveInitialMode(initialGame),
  );
  const [progress, setProgress] = useState<PlaytestProgress>(() => getPlaytestProgress());
  const [voteOpen, setVoteOpen] = useState<boolean>(() => initialGame === 'vote');
  const [replayCueNonce, setReplayCueNonce] = useState<number>(0);

  // Sync mode if deep link / initialGame changes externally
  useEffect(() => {
    if (initialGame === 'vote') {
      setVoteOpen(true);
    } else if (
      initialGame === 'scroll-seek' ||
      initialGame === 'daily-run' ||
      initialGame === 'witness'
    ) {
      setActiveMode(initialGame);
    }
  }, [initialGame]);

  // Escape skips active 3D flight when no inner modal owns Escape
  useEffect(() => {
    if (!flightActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onSkipFlight();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [flightActive, onSkipFlight]);

  // Outermost Escape returns to Home if no inner modal/cue/flight consumed it
  useEffect(() => {
    if (voteOpen || flightActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      void hapticLight();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, false);
    return () => window.removeEventListener('keydown', onKeyDown, false);
  }, [flightActive, onClose, voteOpen]);

  const handleModeSwitch = useCallback(
    (nextMode: PlaytestModeId) => {
      if (nextMode === activeMode) return;
      void hapticSelection();
      if (flightActive) onSkipFlight();
      setActiveMode(nextMode);
    },
    [activeMode, flightActive, onSkipFlight],
  );

  const handleCompleteMode = useCallback(
    (
      mode: PlaytestModeId,
      meta: { score?: number; consensusPoints?: number; wordsMapped?: number; elapsedSec?: number },
    ) => {
      const next = markPlaytestModeDone(mode, { ...meta, completed: true });
      setProgress(next);
      onProgressChange?.(next);
    },
    [onProgressChange],
  );

  const allModesDone = progress.completedCount >= 3;
  const voteGlowing = progress.completedCount >= 1;

  return (
    <section
      className={`dg-shell dg-shell--playtest${flightActive ? ' is-flight-active' : ''}`}
      style={flightActive ? { opacity: 0, pointerEvents: 'none' } : undefined}
      aria-label="Daily Scroll Lab"
      data-testid="daily-playtest-hub"
      data-active-mode={activeMode}
      data-flight-active={flightActive ? 'true' : 'false'}
    >
      {/* Ultra-slim 50px Top Bar */}
      <header className="pt-topbar" data-testid="pt-topbar">
        <button
          type="button"
          className="pt-back-btn"
          onClick={() => {
            void hapticLight();
            onClose();
          }}
          aria-label="Back to Home"
          data-testid="pt-back-btn"
        >
          <ChevronLeft size={16} />
        </button>

        <nav className="pt-mode-switcher" aria-label="Gameplay modes">
          {MODE_TABS.map((tab) => {
            const isActive = activeMode === tab.id;
            const isDone = progress.modes[tab.id]?.completed;
            return (
              <button
                key={tab.id}
                type="button"
                className={`pt-mode-tab${isActive ? ' is-active' : ''}${isDone ? ' is-done' : ''}`}
                aria-pressed={isActive}
                onClick={() => handleModeSwitch(tab.id)}
                data-testid={`pt-mode-${tab.id}`}
              >
                <span>{tab.label}</span>
                {isDone && (
                  <span className="pt-mode-done-dot" aria-label="completed">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-topbar-right">
          <button
            type="button"
            className={`pt-vote-pill${voteGlowing ? ' is-glowing' : ''}`}
            onClick={() => {
              void hapticSelection();
              setVoteOpen(true);
            }}
            data-testid="pt-vote-btn"
          >
            Vote
          </button>
          <button
            type="button"
            className="pt-cue-btn"
            onClick={() => {
              void hapticLight();
              setReplayCueNonce((n) => n + 1);
            }}
            aria-label="Replay visual orientation cue"
            title="Replay visual cue"
            data-testid="pt-cue-btn"
          >
            ?
          </button>
        </div>
      </header>

      {/* Active Mode Viewport */}
      {activeMode === 'scroll-seek' && (
        <ScrollSeekVariation
          flightActive={flightActive}
          replayCueNonce={replayCueNonce}
          allModesDone={allModesDone}
          onStartFlight={onStartFlight}
          onCompleteMode={(meta) => handleCompleteMode('scroll-seek', meta)}
          onNextMode={() => handleModeSwitch('daily-run')}
          onGoToVote={() => setVoteOpen(true)}
        />
      )}

      {activeMode === 'daily-run' && (
        <HybridJourneyVariation
          bundle={bundle}
          flightActive={flightActive}
          replayCueNonce={replayCueNonce}
          allModesDone={allModesDone}
          onStartFlight={onStartFlight}
          onCompleteMode={(meta) => handleCompleteMode('daily-run', meta)}
          onExploreConcordance={onExploreConcordance}
          onNextMode={() => handleModeSwitch('witness')}
          onGoToVote={() => setVoteOpen(true)}
        />
      )}

      {activeMode === 'witness' && (
        <CommunityWitnessVariation
          flightActive={flightActive}
          replayCueNonce={replayCueNonce}
          onStartFlight={onStartFlight}
          onCompleteMode={(meta) => handleCompleteMode('witness', meta)}
          onGoToVote={() => setVoteOpen(true)}
        />
      )}

      {/* Portaled Vote Modal */}
      <VoteModal
        isOpen={voteOpen && !flightActive}
        progress={progress}
        onClose={() => setVoteOpen(false)}
        onVoted={() => {
          const next = getPlaytestProgress();
          setProgress(next);
          onProgressChange?.(next);
        }}
      />
    </section>
  );
};
