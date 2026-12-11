import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, Share2, Sparkles, X } from 'lucide-react';
import type {
  ChallengeContext,
  DailyPuzzleBundle,
  ManuscriptCropRef,
  RootBranchAnchor,
  RootBranchChoice,
  RootBranchPuzzle,
} from '../types/dailyGames';
import type { WordSearchQuery } from '../types/mobile';
import { assetUrl } from '../utils/assetUrl';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { DailyShareModal, type RootBranchSharePayload } from './DailyShareModal';
import '../styles/dailyGames.css';

export interface RootBranchPuzzleProgress {
  step: 1 | 2 | 3;
  step1Locked: boolean;
  step1GuessId: string | null;
  step1Correct: boolean;
  hintUsed: boolean;
  step2Locked: boolean;
  step2GuessId: string | null;
  step2Correct: boolean;
  selectedBranchIdx: number;
  hasTappedBranch: boolean;
  solved: boolean;
}

export interface RootBranchStreakInfo {
  day: string;
  puzzleId: number;
  solvedCount: number;
  accurateCount: number;
  completedToday: boolean;
}

export interface RootBranchGameProps {
  bundle: DailyPuzzleBundle | null;
  day: string;
  loading?: boolean;
  error?: string | null;
  challenge?: ChallengeContext | null;
  onClose: () => void;
  onExploreConcordance: (query: WordSearchQuery) => void;
  onStreakChange?: (info: RootBranchStreakInfo) => void;
  buildShareUrl: (params: ChallengeContext) => string;
}

interface StoredRootBranchState {
  activePuzzleIndex: number;
  puzzles: RootBranchPuzzleProgress[];
}

const ROOT_BRANCH_HOWTO_KEY = 'root_branch_howto_seen_v1';

function hasSeenRootBranchHowTo(): boolean {
  try {
    return window.localStorage.getItem(ROOT_BRANCH_HOWTO_KEY) === '1';
  } catch {
    return false;
  }
}

function markRootBranchHowToSeen(): void {
  try {
    window.localStorage.setItem(ROOT_BRANCH_HOWTO_KEY, '1');
  } catch {
    // Ignore storage write errors
  }
}

const CHIME_PALETTES: number[][] = [
  [329.63, 261.63],
  [293.66, 392.0],
  [261.63, 311.13, 392.0],
  [349.23, 293.66],
  [246.94, 293.66, 369.99],
];

function createDefaultPuzzleProgress(): RootBranchPuzzleProgress {
  return {
    step: 1,
    step1Locked: false,
    step1GuessId: null,
    step1Correct: false,
    hintUsed: false,
    step2Locked: false,
    step2GuessId: null,
    step2Correct: false,
    selectedBranchIdx: 0,
    hasTappedBranch: false,
    solved: false,
  };
}

function loadStoredProgress(day: string, count: number, featuredIdx: number): StoredRootBranchState {
  const safeFeatured = Math.max(0, Math.min(Math.max(0, count - 1), featuredIdx));
  const fallback: StoredRootBranchState = {
    activePuzzleIndex: safeFeatured,
    puzzles: Array.from({ length: count }, () => createDefaultPuzzleProgress()),
  };
  if (count === 0) return fallback;
  try {
    const raw = window.localStorage.getItem(`sources_rb_progress_${day}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredRootBranchState>;
    if (!parsed || !Array.isArray(parsed.puzzles) || parsed.puzzles.length !== count) {
      return fallback;
    }
    return {
      activePuzzleIndex:
        typeof parsed.activePuzzleIndex === 'number' &&
        parsed.activePuzzleIndex >= 0 &&
        parsed.activePuzzleIndex < count
          ? parsed.activePuzzleIndex
          : safeFeatured,
      puzzles: parsed.puzzles.map((p) => ({
        ...createDefaultPuzzleProgress(),
        ...(p ?? {}),
      })),
    };
  } catch {
    return fallback;
  }
}

function saveStoredProgress(day: string, state: StoredRootBranchState): void {
  try {
    window.localStorage.setItem(`sources_rb_progress_${day}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function renderInlineBackticks(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <span key={idx} className="rb-inline-script-chip">
          {part.slice(1, -1)}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

type TrueVerseItem =
  | (RootBranchAnchor & { isAnchor: true })
  | (RootBranchChoice & { isAnchor?: false });

function getTrueVerses(puzzle: RootBranchPuzzle): TrueVerseItem[] {
  const trueChoices = (puzzle.choices ?? []).filter((c) => !c.isImpostor);
  return [{ ...puzzle.anchor, isAnchor: true }, ...trueChoices];
}

function boxOverlayStyle(crop?: ManuscriptCropRef): React.CSSProperties | undefined {
  if (!crop?.box) return undefined;
  return {
    left: `${(crop.box.x * 100).toFixed(4)}%`,
    top: `${(crop.box.y * 100).toFixed(4)}%`,
    width: `${(crop.box.w * 100).toFixed(4)}%`,
    height: `${(crop.box.h * 100).toFixed(4)}%`,
  };
}

export const RootBranchGame: React.FC<RootBranchGameProps> = ({
  bundle,
  day,
  loading = false,
  error = null,
  challenge = null,
  onClose,
  onExploreConcordance,
  onStreakChange,
  buildShareUrl,
}) => {
  const puzzles = useMemo(() => bundle?.rootAndBranch.puzzles ?? [], [bundle]);
  const featuredIdx = bundle?.rootAndBranch.featuredDayIndex ?? 0;

  const [gameState, setGameState] = useState<StoredRootBranchState>(() =>
    loadStoredProgress(day, puzzles.length, featuredIdx),
  );
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [shareOpen, setShareOpen] = useState<boolean>(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);
  const [howToOpen, setHowToOpen] = useState<boolean>(() => !hasSeenRootBranchHowTo());

  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioTimerRef = useRef<number | null>(null);

  const dismissHowTo = useCallback(() => {
    markRootBranchHowToSeen();
    setHowToOpen(false);
  }, []);

  // Escape dismisses How to Play orientation card (only when share modal is closed)
  useEffect(() => {
    if (!howToOpen || shareOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dismissHowTo();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [howToOpen, shareOpen, dismissHowTo]);

  // Reload state when bundle/day arrives or changes
  useEffect(() => {
    setGameState(loadStoredProgress(day, puzzles.length, featuredIdx));
  }, [day, puzzles.length, featuredIdx]);

  // Persist & report streak updates
  useEffect(() => {
    if (puzzles.length === 0) return;
    saveStoredProgress(day, gameState);
    const solvedCount = gameState.puzzles.filter((p) => p.solved).length;
    const accurateCount = gameState.puzzles.filter(
      (p) => p.solved && p.step1Correct && p.step2Correct,
    ).length;
    const featured = gameState.puzzles[featuredIdx];
    const activePuzzle = puzzles[gameState.activePuzzleIndex] ?? puzzles[0];
    onStreakChange?.({
      day,
      puzzleId: activePuzzle?.id ?? 1,
      solvedCount,
      accurateCount,
      completedToday: Boolean(featured?.solved || solvedCount > 0),
    });
  }, [day, featuredIdx, gameState, onStreakChange, puzzles]);

  useEffect(() => {
    return () => {
      if (audioTimerRef.current !== null) {
        window.clearTimeout(audioTimerRef.current);
      }
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const activeIdx = Math.max(0, Math.min(Math.max(0, puzzles.length - 1), gameState.activePuzzleIndex));
  const puzzle: RootBranchPuzzle | null = puzzles[activeIdx] ?? null;
  const pState: RootBranchPuzzleProgress =
    gameState.puzzles[activeIdx] ?? createDefaultPuzzleProgress();

  const solvedCount = useMemo(
    () => gameState.puzzles.filter((p) => p.solved).length,
    [gameState.puzzles],
  );

  const accurateSteps = useMemo(
    () =>
      gameState.puzzles.reduce((sum, p) => {
        if (!p.solved) return sum;
        return sum + (p.step1Correct ? 1 : 0) + (p.step2Correct ? 1 : 0);
      }, 0),
    [gameState.puzzles],
  );

  const updateCurrentPuzzle = useCallback(
    (updater: (prev: RootBranchPuzzleProgress) => RootBranchPuzzleProgress) => {
      setGameState((prev) => {
        const nextPuzzles = [...prev.puzzles];
        const current = nextPuzzles[activeIdx] ?? createDefaultPuzzleProgress();
        nextPuzzles[activeIdx] = updater(current);
        return { ...prev, puzzles: nextPuzzles };
      });
    },
    [activeIdx],
  );

  const switchToPuzzle = useCallback((idx: number) => {
    void hapticSelection();
    setGameState((prev) => ({ ...prev, activePuzzleIndex: idx }));
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0 });
    }
  }, []);

  const playPronunciation = useCallback(() => {
    if (!puzzle) return;
    void hapticLight();
    if (audioTimerRef.current !== null) {
      window.clearTimeout(audioTimerRef.current);
      audioTimerRef.current = null;
    }

    setIsPlayingAudio(true);

    const notes = CHIME_PALETTES[activeIdx % CHIME_PALETTES.length];
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtor();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + idx * 0.16);
          gain.gain.setValueAtTime(0.001, now + idx * 0.16);
          gain.gain.exponentialRampToValueAtTime(0.085, now + idx * 0.16 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.34);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.16);
          osc.stop(now + idx * 0.16 + 0.36);
        });
      }
    } catch {
      // Silent fallback
    }

    try {
      if ('speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function') {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(puzzle.speechText || puzzle.phonetic);
        utter.rate = 0.85;
        utter.pitch = 1.0;
        utter.volume = 0.85;
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // Silent fallback
    }

    audioTimerRef.current = window.setTimeout(() => {
      setIsPlayingAudio(false);
    }, 900);
  }, [activeIdx, puzzle]);

  const handleResetProgress = useCallback(() => {
    void hapticLight();
    const fresh: StoredRootBranchState = {
      activePuzzleIndex: 0,
      puzzles: Array.from({ length: puzzles.length }, () => createDefaultPuzzleProgress()),
    };
    setGameState(fresh);
    setShareOpen(false);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0 });
    }
  }, [puzzles.length]);

  const challengeUrl = useMemo(
    () =>
      buildShareUrl({
        game: 'root-and-branch',
        day,
        challengeStreak: Math.max(1, solvedCount),
      }),
    [buildShareUrl, day, solvedCount],
  );

  const sharePayload: RootBranchSharePayload = useMemo(
    () => ({
      game: 'root-and-branch',
      day,
      streakCount: solvedCount,
      accurateSteps,
      maxSteps: puzzles.length * 2,
      puzzles,
      puzzleStates: gameState.puzzles.map((p) => ({
        solved: p.solved,
        step1Correct: p.step1Correct,
        step2Correct: p.step2Correct,
      })),
    }),
    [accurateSteps, day, gameState.puzzles, puzzles, solvedCount],
  );

  const trueVerses = useMemo(() => (puzzle ? getTrueVerses(puzzle) : []), [puzzle]);
  const selectedBranch = trueVerses[pState.selectedBranchIdx] ?? trueVerses[0] ?? null;

  const branchTargets = useMemo(
    () => [
      { idx: 0, x: 58, path: 'M180,126 C180,92 58,100 58,62' },
      { idx: 1, x: 180, path: 'M180,126 L180,62' },
      { idx: 2, x: 302, path: 'M180,126 C180,92 302,100 302,62' },
    ],
    [],
  );

  // Z-order active green branch on top by placing it last
  const orderedBranchLines = useMemo(() => {
    const unselected = branchTargets.filter((t) => t.idx !== pState.selectedBranchIdx);
    const selected = branchTargets.find((t) => t.idx === pState.selectedBranchIdx);
    return selected ? [...unselected, selected] : branchTargets;
  }, [branchTargets, pState.selectedBranchIdx]);

  const nextUnsolvedIdx = useMemo(
    () => gameState.puzzles.findIndex((ps, i) => !ps.solved && i !== activeIdx),
    [activeIdx, gameState.puzzles],
  );

  return (
    <section
      className="dg-shell dg-shell--root-branch"
      aria-label="Root and Branch Ancient Word Discovery"
      data-testid="root-branch-game"
    >
      {/* Slim 52px Archival Header */}
      <header className="dg-header">
        <div className="dg-header-left">
          <button
            type="button"
            className="dg-back-btn"
            onClick={() => {
              void hapticLight();
              onClose();
            }}
            aria-label="Back to Home"
            data-testid="rb-back-btn"
          >
            <ChevronLeft size={16} />
            <span>Back</span>
          </button>
          <h1 className="dg-title">Root &amp; Branch</h1>
        </div>

        <nav className="rb-day-picker" aria-label="Puzzle days">
          {puzzles.map((p, idx) => {
            const ps = gameState.puzzles[idx];
            const isActive = idx === activeIdx;
            const isSolved = Boolean(ps?.solved);
            const isProgress = Boolean(!isSolved && (ps?.step1Locked || (ps?.step ?? 1) > 1));
            return (
              <button
                key={p.id}
                type="button"
                className={`rb-day-pill${isActive ? ' is-active' : ''}${
                  isSolved ? ' is-solved' : isProgress ? ' is-progress' : ''
                }`}
                aria-current={isActive ? 'page' : undefined}
                aria-label={`${p.dayLabel}${isSolved ? ' (Solved)' : ''}`}
                onClick={() => switchToPuzzle(idx)}
                data-testid={`rb-day-pill-${p.id}`}
              >
                <span className="rb-day-dot" aria-hidden="true" />
                <span>D{p.id}</span>
              </button>
            );
          })}
        </nav>

        <div className="rb-header-right">
          <button
            type="button"
            className={`rb-streak-chip${
              solvedCount > 0 && solvedCount < puzzles.length
                ? ' is-active-streak'
                : solvedCount > 0 && solvedCount === puzzles.length
                  ? ' is-complete-streak'
                  : ''
            }`}
            onClick={() => {
              void hapticLight();
              setShareOpen(true);
            }}
            aria-label={`${solvedCount}-day streak. View streak summary`}
            data-testid="rb-streak-chip"
          >
            <span>🔥 {solvedCount}</span>
          </button>

          <button
            type="button"
            className={`rb-help-btn${howToOpen ? ' is-open' : ''}`}
            onClick={() => {
              void hapticLight();
              if (howToOpen) {
                dismissHowTo();
              } else {
                setHowToOpen(true);
                mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            aria-label="How to play Root and Branch"
            aria-expanded={howToOpen}
            data-testid="rb-help-btn"
          >
            ?
          </button>
        </div>
      </header>

      {/* Optional Friend Challenge Banner */}
      {challenge?.game === 'root-and-branch' && !bannerDismissed && (
        <div className="dg-challenge-banner" data-testid="rb-challenge-banner">
          <span className="dg-challenge-banner-text">
            <Sparkles size={13} style={{ flexShrink: 0 }} />
            <span>
              A friend is on a{' '}
              <strong>🔥 {challenge.challengeStreak ?? 1}-Day Root &amp; Branch Streak</strong> — try
              today&apos;s puzzle!
            </span>
          </span>
          <button
            type="button"
            className="dg-challenge-banner-close"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss challenge banner"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {loading && (
        <div className="dg-loading-state">
          <div className="dg-spinner" />
          <p style={{ margin: 0, fontSize: 14, color: '#5e5448' }}>
            Preparing today&apos;s manuscript roots…
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="dg-loading-state">
          <p style={{ margin: 0, fontSize: 14, color: '#8f4023' }}>{error}</p>
          <button type="button" className="rb-btn-secondary" onClick={onClose}>
            Return Home
          </button>
        </div>
      )}

      {!loading && !error && puzzle && (
        <div ref={mainScrollRef} className="rb-main-scroll">
          {/* Sleek Dismissible First-Visit Orientation Card */}
          {howToOpen && (
            <aside
              className="rb-howto-card"
              aria-label="How to play Root and Branch"
              data-testid="rb-howto-card"
            >
              <div className="rb-howto-header">
                <span className="rb-howto-title">How to Play</span>
                <button
                  type="button"
                  className="rb-howto-close"
                  onClick={() => {
                    void hapticLight();
                    dismissHowTo();
                  }}
                  aria-label="Dismiss How to Play"
                  data-testid="rb-howto-close"
                >
                  <X size={14} />
                </button>
              </div>
              <p className="rb-howto-line">
                1. Look at the highlighted ancient word in the top verse.
              </p>
              <p className="rb-howto-line">
                2. Below, 2 verses secretly use that exact same ancient word in surprising
                ways—tap the <strong>1 impostor</strong> that uses a different word. One guess per
                step!
              </p>
              <div className="rb-howto-footer">
                <button
                  type="button"
                  className="rb-howto-dismiss-btn"
                  onClick={() => {
                    void hapticLight();
                    dismissHowTo();
                  }}
                  data-testid="rb-howto-dismiss"
                >
                  Got it
                </button>
              </div>
            </aside>
          )}

          {/* Top Centerpiece Card = Known Anchor Passage */}
          <section className="rb-artifact-card" aria-label="Known anchor manuscript specimen">
            <div
              className="rb-specimen-frame"
              style={{
                aspectRatio: `${puzzle.anchor.centerpiece.width || 640} / ${
                  puzzle.anchor.centerpiece.height || 210
                }`,
              }}
            >
              <img
                className="rb-specimen-img"
                src={assetUrl(puzzle.anchor.centerpiece.imageUrl)}
                alt={`${puzzle.anchor.centerpiece.manuscript || 'Ancient scroll'} specimen for ${
                  puzzle.phonetic
                } (${puzzle.anchor.ref})`}
              />
              <div
                className="rb-highlight-box"
                style={boxOverlayStyle(puzzle.anchor.centerpiece)}
                aria-hidden="true"
              >
                <span className="rb-corner tl" />
                <span className="rb-corner tr" />
                <span className="rb-corner bl" />
                <span className="rb-corner br" />
              </div>
            </div>

            <div className="rb-provenance-line">
              {[
                puzzle.anchor.centerpiece.manuscript || puzzle.anchor.manuscript,
                puzzle.anchor.centerpiece.date || puzzle.anchor.manuscriptDate,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>

            <div className="rb-artifact-meta">
              <div className="rb-pronunciation-block">
                <span className="rb-lang-tag">{puzzle.language}</span>
                <div className="rb-word-pair-row">
                  <span className="rb-phonetic-word">{puzzle.phonetic}</span>
                  <span className={`rb-ancient-word ${puzzle.dir === 'rtl' ? 'is-rtl' : 'is-ltr'}`}>
                    {puzzle.word}
                  </span>
                </div>
              </div>

              <button
                type="button"
                className={`rb-listen-btn${isPlayingAudio ? ' is-playing' : ''}`}
                onClick={playPronunciation}
                aria-label="Listen to pronunciation"
                data-testid="rb-listen-btn"
              >
                <span className="rb-sound-bars" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span>{isPlayingAudio ? 'Playing…' : 'Listen'}</span>
              </button>
            </div>

            <div className="rb-anchor-passage-box">
              <span className="rb-anchor-passage-label">Known Anchor · {puzzle.anchor.ref}</span>
              <p className="rb-anchor-passage-quote">
                &ldquo;{puzzle.anchor.textBefore}
                <mark className="rb-target-word">{puzzle.anchor.targetWord}</mark>
                {puzzle.anchor.textAfter}&rdquo;
              </p>
            </div>
          </section>

          {/* Step 1: Spot 1 Impostor out of 3 Other Verses (1-Guess Immediate Lock, GREEN correct outlier) */}
          {pState.step === 1 && (
            <section className="rb-stage-block" aria-live="polite" data-testid="rb-step1">
              <div>
                <div className="rb-step-label">Step 1 of 2 · Spot the Impostor</div>
                <h2 className="rb-stage-prompt">
                  {puzzle.prompt ||
                    '2 of these verses secretly share this exact ancient word. Tap the 1 impostor.'}
                </h2>
              </div>

              {pState.hintUsed && puzzle.hint && (
                <div className="rb-hint-banner" data-testid="rb-hint-banner">
                  {renderInlineBackticks(puzzle.hint)}
                </div>
              )}

              <div className="rb-verse-list">
                {puzzle.choices.map((choice) => {
                  const isPicked = pState.step1GuessId === choice.id;
                  const cardClass = !pState.step1Locked
                    ? 'rb-verse-card'
                    : choice.isImpostor
                      ? 'rb-verse-card is-correct-outlier'
                      : isPicked
                        ? 'rb-verse-card is-wrong-pick'
                        : 'rb-verse-card is-locked-neutral';

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      className={cardClass}
                      disabled={pState.step1Locked}
                      data-testid={`rb-choice-${choice.id}`}
                      onClick={() => {
                        if (pState.step1Locked) return;
                        void hapticMedium();
                        updateCurrentPuzzle((prev) => ({
                          ...prev,
                          step1Locked: true,
                          step1GuessId: choice.id,
                          step1Correct: Boolean(choice.isImpostor),
                        }));
                      }}
                    >
                      <div className="rb-verse-top">
                        <span className="rb-verse-ref">{choice.ref}</span>
                        {pState.step1Locked && choice.isImpostor && (
                          <span className="rb-status-tag is-green">
                            {isPicked ? '✓ Correct Outlier' : '✓ Outlier — different root'}
                          </span>
                        )}
                        {pState.step1Locked && !choice.isImpostor && isPicked && (
                          <span className="rb-status-tag is-wrong">× Shares the root</span>
                        )}
                      </div>

                      <p className="rb-verse-text">
                        {choice.textBefore}
                        <mark className="rb-target-word">{choice.targetWord}</mark>
                        {choice.textAfter}
                      </p>

                      {pState.step1Locked && choice.isImpostor && (
                        <div className="rb-verse-inline-note">
                          {renderInlineBackticks(
                            choice.impostorExplain || 'Uses a completely different ancient root.',
                          )}
                        </div>
                      )}

                      {pState.step1Locked && !choice.isImpostor && isPicked && (
                        <div className="rb-verse-inline-note">
                          {choice.ref} actually uses <strong>{puzzle.word}</strong> (
                          {puzzle.phonetic}).
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {pState.step1Locked ? (
                <button
                  type="button"
                  className="rb-btn-primary-full"
                  onClick={() => {
                    void hapticLight();
                    updateCurrentPuzzle((prev) => ({ ...prev, step: 2 }));
                  }}
                  data-testid="rb-continue-step2-btn"
                >
                  Continue to Root Thread →
                </button>
              ) : (
                <button
                  type="button"
                  className="rb-utility-btn"
                  aria-expanded={pState.hintUsed}
                  onClick={() => {
                    void hapticSelection();
                    updateCurrentPuzzle((prev) => ({ ...prev, hintUsed: !prev.hintUsed }));
                  }}
                  data-testid="rb-hint-btn"
                >
                  {pState.hintUsed ? 'Hide hint' : 'Need a hint?'}
                </button>
              )}
            </section>
          )}

          {/* Step 2: Physical Metaphor Choice (1-Guess Immediate Lock) */}
          {pState.step === 2 && (
            <section className="rb-stage-block" aria-live="polite" data-testid="rb-step2">
              <div className="rb-condensed-strip">
                {trueVerses.map((tv) => (
                  <span key={tv.id} className="rb-condensed-chip">
                    {tv.ref} · {tv.targetWord}
                  </span>
                ))}
              </div>

              <div>
                <div className="rb-step-label is-green">Step 2 of 2 · Name the Root Thread</div>
                <h2 className="rb-stage-prompt">
                  {puzzle.step2.prompt ||
                    'All 3 verses share this ancient word. Which physical image connects them?'}
                </h2>
              </div>

              <div className="rb-thread-list">
                {puzzle.step2.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="rb-thread-card"
                    data-testid={`rb-step2-opt-${opt.id}`}
                    onClick={() => {
                      if (pState.step2Locked) return;
                      void hapticMedium();
                      updateCurrentPuzzle((prev) => ({
                        ...prev,
                        step2Locked: true,
                        step2GuessId: opt.id,
                        step2Correct: Boolean(opt.isCorrect),
                        solved: true,
                        step: 3,
                      }));
                    }}
                  >
                    <span className="rb-thread-title">{opt.label}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Stage 3: Reveal (Compact Step 2 Receipt + Streak + 3-Scroll Proof Strip + SVG Diagram + Real Concordance) */}
          {pState.step === 3 && (
            <section className="rb-stage-block" aria-live="polite" data-testid="rb-stage3">
              {pState.step2Locked && (
                <div className="rb-step2-receipt-wrap">
                  <div className="rb-step2-receipt-label">
                    {pState.step2Correct
                      ? 'Step 2 · Root Thread Confirmed'
                      : 'Step 2 · Root Thread Revealed'}
                  </div>
                  <div className="rb-thread-list">
                    {puzzle.step2.options
                      .filter((opt) => opt.isCorrect || pState.step2GuessId === opt.id)
                      .map((opt) => {
                        const isPicked = pState.step2GuessId === opt.id;
                        return (
                          <div
                            key={opt.id}
                            className={`rb-thread-card is-compact ${
                              opt.isCorrect
                                ? 'is-correct-thread'
                                : isPicked
                                  ? 'is-wrong-thread'
                                  : ''
                            }`}
                          >
                            <span className="rb-thread-title">{opt.label}</span>
                            {opt.isCorrect ? (
                              <span className="rb-status-tag is-green">✓ Correct Thread</span>
                            ) : (
                              <span className="rb-status-tag is-wrong">× Not quite</span>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="rb-reveal-card">
                {(() => {
                  const hits = (pState.step1Correct ? 1 : 0) + (pState.step2Correct ? 1 : 0);
                  const receiptLabel =
                    hits === 2
                      ? '2 / 2 Spot-On'
                      : hits === 1
                        ? '1 / 2 Accurate'
                        : '0 / 2 Explored';
                  const receiptCls =
                    hits === 2 ? 'is-spot-on' : hits === 1 ? 'is-partial' : 'is-explored';

                  return (
                    <div className="rb-reveal-top-row">
                      <span className="rb-reveal-badge">✓ Root Thread Discovered</span>
                      <span className={`rb-receipt-badge ${receiptCls}`}>{receiptLabel}</span>
                    </div>
                  );
                })()}

                {/* Streak Celebration Pill + D1..D5 Dots */}
                <div className="rb-streak-banner">
                  <span className="rb-streak-banner-pill">
                    {solvedCount >= puzzles.length
                      ? `🔥 ${solvedCount}-Day Streak Complete!`
                      : `🔥 ${solvedCount}-Day Streak Kept!`}
                  </span>
                  <div className="rb-streak-dots-row" aria-label="Puzzle streak progress">
                    {puzzles.map((p, idx) => {
                      const done = Boolean(gameState.puzzles[idx]?.solved);
                      const isCur = done && idx === activeIdx;
                      return (
                        <span
                          key={p.id}
                          className={`rb-streak-day-dot${done ? ' is-done' : ''}${
                            isCur ? ' is-current-done' : ''
                          }`}
                        >
                          D{p.id}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* 3-Scroll Visual Proof Strip */}
                <div className="rb-proof-section" data-testid="rb-proof-strip">
                  <div className="rb-proof-title">
                    Same Ancient Word Across 3 Real Manuscripts
                  </div>
                  <div className="rb-proof-strip">
                    {trueVerses.map((tv, idx) => {
                      const crop = tv.proofCrop;
                      const isSelected = idx === pState.selectedBranchIdx;
                      const msLabel = [tv.manuscript, tv.manuscriptDate]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <button
                          key={tv.id}
                          type="button"
                          className={`rb-proof-card${isSelected ? ' is-selected' : ''}`}
                          onClick={() => {
                            void hapticSelection();
                            updateCurrentPuzzle((prev) => ({
                              ...prev,
                              selectedBranchIdx: idx,
                              hasTappedBranch: true,
                            }));
                          }}
                          aria-label={`Inspect ${tv.ref} manuscript crop for ${tv.targetWord}`}
                          data-testid={`rb-proof-card-${idx}`}
                        >
                          <div
                            className="rb-proof-img-wrap"
                            style={{
                              aspectRatio: `${crop?.width || 560} / ${crop?.height || 190}`,
                            }}
                          >
                            {crop?.imageUrl && (
                              <img
                                className="rb-proof-img"
                                src={assetUrl(crop.imageUrl)}
                                alt={`${tv.manuscript || 'Manuscript'} crop for ${tv.ref}`}
                              />
                            )}
                            {crop?.box && (
                              <div
                                className="rb-highlight-box"
                                style={boxOverlayStyle(crop)}
                                aria-hidden="true"
                              >
                                <span className="rb-corner tl" />
                                <span className="rb-corner tr" />
                                <span className="rb-corner bl" />
                                <span className="rb-corner br" />
                              </div>
                            )}
                          </div>
                          <div className="rb-proof-caption">
                            <span className="rb-proof-ref-word">
                              {tv.ref} → <mark>{tv.targetWord}</mark>
                            </span>
                            <span className="rb-proof-tradition">{msLabel || tv.provenance}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Interactive Animated SVG Root -> Branch Diagram (Active green branch z-ordered on top) */}
                <div className="rb-diagram-box">
                  <p className={`rb-diagram-cue${pState.hasTappedBranch ? ' is-muted' : ''}`}>
                    {pState.hasTappedBranch
                      ? 'Selected branch highlighted below'
                      : 'Tap any branch or manuscript strip to trace its verse'}
                  </p>
                  <svg
                    className="rb-svg-diagram"
                    viewBox="0 0 360 184"
                    role="img"
                    aria-label={`Root and branch diagram for ${puzzle.phonetic}`}
                    data-testid="rb-svg-diagram"
                  >
                    <g>
                      {orderedBranchLines.map((t) => {
                        const isSel = t.idx === pState.selectedBranchIdx;
                        return (
                          <path
                            key={t.idx}
                            d={t.path}
                            className={`rb-svg-branch-line${isSel ? ' is-selected' : ''}`}
                          />
                        );
                      })}
                    </g>

                    {trueVerses.slice(0, 3).map((tv, idx) => {
                      const cx = branchTargets[idx]?.x ?? 180;
                      const isSel = idx === pState.selectedBranchIdx;
                      const wordLabel = tv.branchMeaning || tv.targetWord;
                      const fontSize =
                        wordLabel.length > 16 ? '9.5' : wordLabel.length > 12 ? '11' : '12.5';
                      return (
                        <g
                          key={tv.id}
                          className={`rb-svg-branch-node${isSel ? ' is-selected' : ''}`}
                          tabIndex={0}
                          role="button"
                          aria-label={`Inspect branch ${tv.targetWord} in ${tv.ref}`}
                          onClick={() => {
                            void hapticSelection();
                            updateCurrentPuzzle((prev) => ({
                              ...prev,
                              selectedBranchIdx: idx,
                              hasTappedBranch: true,
                            }));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              void hapticSelection();
                              updateCurrentPuzzle((prev) => ({
                                ...prev,
                                selectedBranchIdx: idx,
                                hasTappedBranch: true,
                              }));
                            }
                          }}
                        >
                          <rect x={cx - 56} y={8} width={112} height={54} rx={10} />
                          <text
                            x={cx}
                            y={30}
                            textAnchor="middle"
                            fill="#231F1A"
                            fontSize={fontSize}
                            fontWeight={700}
                          >
                            {wordLabel}
                          </text>
                          <text
                            x={cx}
                            y={49}
                            textAnchor="middle"
                            fill="#3F6A47"
                            fontSize="10"
                            fontWeight={600}
                          >
                            {tv.ref}
                          </text>
                        </g>
                      );
                    })}

                    <g>
                      <rect
                        x={30}
                        y={126}
                        width={300}
                        height={52}
                        rx={12}
                        fill="#EFE7D6"
                        stroke="#A87C38"
                        strokeWidth={1.6}
                      />
                      {(() => {
                        const rootText = `${puzzle.word} · ${puzzle.phonetic}`;
                        return (
                          <text
                            x={180}
                            y={147}
                            textAnchor="middle"
                            fill="#231F1A"
                            fontSize={rootText.length > 22 ? '12.5' : '15'}
                            fontWeight={700}
                          >
                            {rootText}
                          </text>
                        );
                      })()}
                      <text
                        x={180}
                        y={166}
                        textAnchor="middle"
                        fill="#6B4D1E"
                        fontSize="11"
                        fontWeight={600}
                      >
                        {puzzle.reveal.rootLabel}
                      </text>
                    </g>
                  </svg>
                </div>

                {/* Selected Branch Detail Panel */}
                {selectedBranch && (
                  <div className="rb-branch-detail-panel">
                    <div className="rb-branch-detail-ref">
                      {selectedBranch.ref} —{' '}
                      {selectedBranch.branchMeaning || selectedBranch.targetWord}
                    </div>
                    <div className="rb-branch-detail-quote">
                      &ldquo;{selectedBranch.textBefore}
                      <mark className="rb-target-word">{selectedBranch.targetWord}</mark>
                      {selectedBranch.textAfter}&rdquo;
                    </div>
                    <div>{selectedBranch.branchNote}</div>
                  </div>
                )}

                {/* 2-Sentence Lexicon Insight */}
                {puzzle.reveal.insight && (
                  <div className="rb-insight-box">
                    <span className="rb-insight-label">Lexicon Insight</span>
                    {renderInlineBackticks(puzzle.reveal.insight)}
                  </div>
                )}

                {/* Real In-App Concordance Integration (opens WordSearchSheet!) */}
                <button
                  type="button"
                  className="rb-concordance-btn"
                  onClick={() => {
                    void hapticMedium();
                    onExploreConcordance({
                      strongs: puzzle.strongs,
                      englishWord: puzzle.englishQuery,
                      originalWord: puzzle.word,
                      transliteration: puzzle.phonetic,
                      sourceVerseRef: 'From Root & Branch',
                    });
                  }}
                  data-testid="rb-explore-concordance-btn"
                >
                  <span className="rb-concordance-btn-left">
                    <BookOpen size={16} style={{ flexShrink: 0 }} />
                    <span>
                      Explore {puzzle.word} in Concordance →
                    </span>
                  </span>
                  <span style={{ fontSize: 12, opacity: 0.78, flexShrink: 0 }}>
                    {puzzle.strongs}
                  </span>
                </button>

                {/* Share & Next Actions */}
                <div className="rb-reveal-actions">
                  <button
                    type="button"
                    className="rb-btn-secondary"
                    onClick={() => {
                      void hapticLight();
                      setShareOpen(true);
                    }}
                    data-testid="rb-share-btn"
                  >
                    <Share2 size={14} />
                    <span>Share &amp; Challenge</span>
                  </button>

                  {nextUnsolvedIdx !== -1 ? (
                    <button
                      type="button"
                      className="rb-btn-primary"
                      onClick={() => switchToPuzzle(nextUnsolvedIdx)}
                      data-testid="rb-next-puzzle-btn"
                    >
                      Next: {puzzles[nextUnsolvedIdx].dayLabel} →
                    </button>
                  ) : activeIdx < puzzles.length - 1 ? (
                    <button
                      type="button"
                      className="rb-btn-primary"
                      onClick={() => switchToPuzzle(activeIdx + 1)}
                      data-testid="rb-next-puzzle-btn"
                    >
                      Next: {puzzles[activeIdx + 1].dayLabel} →
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="rb-btn-primary"
                      onClick={() => {
                        void hapticLight();
                        setShareOpen(true);
                      }}
                      data-testid="rb-summary-btn"
                    >
                      View Streak Summary →
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Portaled Share & Streak Summary Modal */}
      <DailyShareModal
        isOpen={shareOpen}
        payload={sharePayload}
        challengeUrl={challengeUrl}
        onClose={() => setShareOpen(false)}
        onResetProgress={handleResetProgress}
      />
    </section>
  );
};

export default RootBranchGame;
