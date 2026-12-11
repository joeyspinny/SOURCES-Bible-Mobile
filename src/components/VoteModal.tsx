import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Sparkles, X } from 'lucide-react';
import type {
  GameVoteChoice,
  GameVoteTallies,
  PlaytestProgress,
} from '../types/dailyGames';
import { fetchGameVoteTallies, submitGameVote } from '../utils/dailyGamesApi';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';

export interface VoteModalProps {
  isOpen: boolean;
  progress: PlaytestProgress;
  onClose: () => void;
  onVoted?: (tallies: GameVoteTallies) => void;
}

interface VoteOptionDef {
  choice: GameVoteChoice;
  modeKey: 'scroll-seek' | 'daily-run' | 'witness';
  num: string;
  title: string;
  subtitle: string;
}

const VOTE_OPTIONS: VoteOptionDef[] = [
  {
    choice: 'scroll-seek',
    modeKey: 'scroll-seek',
    num: '1',
    title: 'Scroll Seek',
    subtitle: 'Pure visual ink hunt across 3 ancient scrolls',
  },
  {
    choice: 'hybrid-journey',
    modeKey: 'daily-run',
    num: '2',
    title: 'Hybrid Journey',
    subtitle: 'Scroll hunt + root family tree + imagery + 3D flight',
  },
  {
    choice: 'community-witness',
    modeKey: 'witness',
    num: '3',
    title: 'Community Witness',
    subtitle: 'Untimed consensus mapping on faint fragments',
  },
];

export const VoteModal: React.FC<VoteModalProps> = ({
  isOpen,
  progress,
  onClose,
  onVoted,
}) => {
  const [selectedChoice, setSelectedChoice] = useState<GameVoteChoice | null>(
    () => progress.votedChoice ?? null,
  );
  const [voterName, setVoterName] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [tallies, setTallies] = useState<GameVoteTallies | null>(null);
  const [submittedConfirmation, setSubmittedConfirmation] = useState<boolean>(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (progress.votedChoice && !selectedChoice) {
      setSelectedChoice(progress.votedChoice);
    }
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [isOpen, progress.votedChoice, selectedChoice]);

  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    if (progress.votedChoice && !submittedConfirmation && !tallies) {
      void fetchGameVoteTallies().then((res) => {
        if (alive && res.ok) setTallies(res);
      });
    }
    return () => {
      alive = false;
    };
  }, [isOpen, progress.votedChoice, submittedConfirmation, tallies]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        void hapticLight();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedChoice || submitting) return;
      void hapticMedium();
      setSubmitting(true);
      try {
        const res = await submitGameVote({
          choice: selectedChoice,
          voterName: voterName.trim() || undefined,
          comment: comment.trim() || undefined,
        });
        setTallies(res);
        setSubmittedConfirmation(true);
        onVoted?.(res);
      } finally {
        setSubmitting(false);
      }
    },
    [comment, onVoted, selectedChoice, submitting, voterName],
  );

  if (!isOpen || typeof document === 'undefined') return null;

  const totalVotes = tallies?.total ?? 0;

  return createPortal(
    <div
      className="dg-modal-backdrop vote-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vote-modal-title"
      data-testid="vote-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          void hapticLight();
          onClose();
        }
      }}
    >
      <div className="dg-modal-panel vote-modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="dg-modal-header">
          <h2 className="dg-modal-title" id="vote-modal-title">
            Which gameplay did you like best?
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="dg-modal-close"
            onClick={() => {
              void hapticLight();
              onClose();
            }}
            aria-label="Close vote modal"
            data-testid="vote-modal-close"
          >
            <X size={17} />
          </button>
        </div>

        {submittedConfirmation && tallies ? (
          <div className="vote-results-view" data-testid="vote-confirmation">
            <div className="vote-confirm-banner">
              <Sparkles size={15} aria-hidden="true" />
              <span>Vote logged — thanks for helping shape SOURCES Bible!</span>
            </div>

            <div className="vote-tallies-list">
              {VOTE_OPTIONS.map((opt) => {
                const count = tallies.counts[opt.choice] ?? 0;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const isMine = selectedChoice === opt.choice;
                return (
                  <div
                    key={opt.choice}
                    className={`vote-tally-row${isMine ? ' is-mine' : ''}`}
                    data-testid={`vote-tally-${opt.choice}`}
                  >
                    <div className="vote-tally-top">
                      <span className="vote-tally-label">
                        {opt.num} · {opt.title}
                        {isMine ? ' (Your pick)' : ''}
                      </span>
                      <span className="vote-tally-nums">
                        {count} · {pct}%
                      </span>
                    </div>
                    <div className="vote-tally-track">
                      <div className="vote-tally-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="vote-tallies-footer">
              <span>Total community votes: {totalVotes}</span>
              <button
                type="button"
                className="vote-change-btn"
                onClick={() => setSubmittedConfirmation(false)}
              >
                Update vote
              </button>
            </div>

            <button
              type="button"
              className="dg-modal-btn-primary is-green"
              onClick={() => {
                void hapticLight();
                onClose();
              }}
              data-testid="vote-done-btn"
            >
              Done
            </button>
          </div>
        ) : (
          <form className="vote-form" onSubmit={(e) => void handleSubmit(e)}>
            <div className="vote-options-list" role="radiogroup" aria-label="Game variations">
              {VOTE_OPTIONS.map((opt) => {
                const isSelected = selectedChoice === opt.choice;
                const isPlayed = progress.modes[opt.modeKey]?.completed;
                return (
                  <button
                    key={opt.choice}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`vote-option-card${isSelected ? ' is-selected' : ''}`}
                    onClick={() => {
                      void hapticSelection();
                      setSelectedChoice(opt.choice);
                    }}
                    data-testid={`vote-option-${opt.choice}`}
                  >
                    <div className="vote-option-top">
                      <span className="vote-option-title">
                        <span className="vote-option-num">{opt.num}</span>
                        <span>{opt.title}</span>
                      </span>
                      {isPlayed && (
                        <span className="vote-played-pill">
                          <Check size={11} strokeWidth={2.6} aria-hidden="true" />
                          <span>Played</span>
                        </span>
                      )}
                    </div>
                    <div className="vote-option-sub">{opt.subtitle}</div>
                  </button>
                );
              })}
            </div>

            <div className="vote-inputs-stack">
              <input
                type="text"
                className="vote-input"
                placeholder="Your name (optional)"
                maxLength={80}
                value={voterName}
                onChange={(e) => setVoterName(e.target.value)}
                aria-label="Your name (optional)"
                data-testid="vote-name-input"
              />
              <textarea
                className="vote-textarea"
                placeholder="Quick note (optional)"
                maxLength={600}
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                aria-label="Quick note (optional)"
                data-testid="vote-note-input"
              />
            </div>

            <button
              type="submit"
              className="dg-modal-btn-primary"
              disabled={!selectedChoice || submitting}
              data-testid="vote-submit-btn"
            >
              {submitting ? 'Submitting…' : 'Submit Vote'}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
};
