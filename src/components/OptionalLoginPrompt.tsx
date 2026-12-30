import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mail, ShieldCheck, X } from 'lucide-react';
import {
  fetchAuthProviders,
  getAuthEngagementSnapshot,
  markFirstActionLoginPromptSeen,
  requestMagicLink,
  startOAuthLogin,
  subscribeAuthEngagement,
  type AuthProvidersStatus,
} from '../utils/authEngagementApi';
import { getModalPortalRoot } from '../utils/portalRoot';
import { hapticLight, hapticMedium } from '../utils/haptics';
import '../styles/engagementHub.css';

export type OptionalLoginReason = 'fix_mapping' | 'feedback' | 'manual';

export interface OptionalLoginPromptProps {
  isOpen: boolean;
  reason?: OptionalLoginReason;
  onClose: () => void;
  onContinueGuest?: () => void;
  onAuthenticated?: () => void;
}

const SUBTITLE_BY_REASON: Record<OptionalLoginReason, string> = {
  fix_mapping:
    'Save your contributions and get notified when your mapping fix is accepted.',
  feedback:
    "Save your feedback and get notified when it's acted on toward Co-Creator.",
  manual:
    'Sync your Explorer-to-Co-Creator progress and get notified when your contributions ship.',
};

export const OptionalLoginPrompt: React.FC<OptionalLoginPromptProps> = ({
  isOpen,
  reason = 'manual',
  onClose,
  onContinueGuest,
  onAuthenticated,
}) => {
  const [providers, setProviders] = useState<AuthProvidersStatus>(
    () => getAuthEngagementSnapshot().providers,
  );
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [startingProvider, setStartingProvider] = useState<'google' | 'github' | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const wasAuthRef = useRef<boolean>(getAuthEngagementSnapshot().authenticated);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const unsub = subscribeAuthEngagement((snap) => {
      setProviders(snap.providers);
      const becameAuthed = !wasAuthRef.current && snap.authenticated;
      wasAuthRef.current = snap.authenticated;
      if (isOpen && becameAuthed) {
        onAuthenticated?.();
      }
    });
    return unsub;
  }, [isOpen, onAuthenticated]);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg(null);
    void fetchAuthProviders();
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const handleDismiss = useCallback(() => {
    void hapticLight();
    if (reason !== 'manual') {
      markFirstActionLoginPromptSeen();
    }
    onClose();
  }, [onClose, reason]);

  const handleContinueWithoutSignIn = useCallback(() => {
    void hapticLight();
    markFirstActionLoginPromptSeen();
    if (onContinueGuest) {
      onContinueGuest();
    } else {
      onClose();
    }
  }, [onClose, onContinueGuest]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      handleDismiss();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, handleDismiss]);

  const handleOAuth = useCallback(async (provider: 'google' | 'github') => {
    void hapticMedium();
    setStartingProvider(provider);
    setStatusMsg(null);
    try {
      await startOAuthLogin(provider);
    } catch {
      setStatusMsg({
        kind: 'err',
        text: 'Unable to open sign-in right now. You can continue without signing in anytime.',
      });
    } finally {
      setStartingProvider(null);
    }
  }, []);

  const handleMagicLinkSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (sendingEmail) return;
      void hapticMedium();
      setSendingEmail(true);
      setStatusMsg(null);
      const res = await requestMagicLink(email, displayName.trim() || undefined);
      setSendingEmail(false);
      if (res.ok) {
        setStatusMsg({
          kind: 'ok',
          text: `Sign-in link sent to ${res.email || email}. Open the link to sign in — or continue right now as a guest.`,
        });
      } else {
        setStatusMsg({
          kind: 'err',
          text: res.error || 'Could not send email link right now.',
        });
      }
    },
    [displayName, email, sendingEmail],
  );

  if (!isOpen || typeof document === 'undefined') return null;

  const googleEnabled = Boolean(providers.providers.google);
  const githubEnabled = Boolean(providers.providers.github);
  const magicLinkEnabled = Boolean(providers.providers.magicLink);
  const hasOAuth = googleEnabled || githubEnabled;

  return createPortal(
    <div
      className="eh-backdrop eh-backdrop--center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="optional-login-title"
      data-testid="optional-login-prompt"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleDismiss();
        }
      }}
    >
      <div className="eh-modal" onClick={(e) => e.stopPropagation()}>
        <div className="eh-header">
          <div className="eh-header-text">
            <h2 className="eh-title" id="optional-login-title">
              Sign in (Optional)
            </h2>
            <p className="eh-subtitle">{SUBTITLE_BY_REASON[reason]}</p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="eh-close-btn"
            onClick={handleDismiss}
            aria-label="Close sign in prompt"
            data-testid="optional-login-close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="eh-body">
          {/* OAuth providers (Google / GitHub when configured) */}
          {hasOAuth && (
            <div className="eh-oauth-stack">
              {googleEnabled && (
                <button
                  type="button"
                  className="eh-btn eh-btn--full"
                  disabled={startingProvider !== null}
                  onClick={() => handleOAuth('google')}
                  data-testid="auth-oauth-google-btn"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    style={{ flexShrink: 0 }}
                  >
                    <path
                      fill="#4285F4"
                      d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.3z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.9v2.6C4.6 19.7 8 22 12 22z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M6.2 13.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8V7.6H2.9C2.3 8.9 2 10.4 2 12s.3 3.1.9 4.4l3.3-2.6z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8 2 4.6 4.3 2.9 7.6l3.3 2.6C7 7.7 9.3 5.9 12 5.9z"
                    />
                  </svg>
                  <span>
                    {startingProvider === 'google' ? 'Opening Google…' : 'Continue with Google'}
                  </span>
                </button>
              )}

              {githubEnabled && (
                <button
                  type="button"
                  className="eh-btn eh-btn--full"
                  disabled={startingProvider !== null}
                  onClick={() => handleOAuth('github')}
                  data-testid="auth-oauth-github-btn"
                >
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>
                    {startingProvider === 'github' ? 'Opening GitHub…' : 'Continue with GitHub'}
                  </span>
                </button>
              )}
            </div>
          )}

          {hasOAuth && magicLinkEnabled && <div className="eh-divider">or</div>}

          {/* 1-Click Email Sign-In (only rendered when server advertises magicLink: true) */}
          {magicLinkEnabled && (
            <form className="eh-card" onSubmit={handleMagicLinkSubmit}>
              <p className="eh-section-label">1-Click Email Sign-In</p>
              <div className="eh-input-row">
                <input
                  type="email"
                  className="eh-input"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  aria-label="Email address for sign-in link"
                  data-testid="auth-magic-email-input"
                />
              </div>
              <div className="eh-input-row">
                <input
                  type="text"
                  className="eh-input"
                  placeholder="Display name (optional)"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={32}
                  aria-label="Optional display name"
                  data-testid="auth-magic-name-input"
                />
              </div>
              <button
                type="submit"
                className="eh-btn eh-btn--full"
                disabled={sendingEmail || !email.trim()}
                data-testid="auth-magic-submit-btn"
              >
                <Mail size={16} aria-hidden="true" />
                <span>{sendingEmail ? 'Sending sign-in link…' : 'Send 1-click sign-in link'}</span>
              </button>
            </form>
          )}

          {statusMsg && (
            <div
              className={`eh-status-banner ${
                statusMsg.kind === 'ok' ? 'eh-status-banner--ok' : 'eh-status-banner--err'
              }`}
              role="status"
            >
              {statusMsg.text}
            </div>
          )}

          {/* Primary guilt-free escape hatch right where it's unmistakable */}
          <button
            type="button"
            className="eh-btn eh-btn--gold eh-btn--full"
            data-testid="auth-continue-guest-btn"
            onClick={handleContinueWithoutSignIn}
          >
            Continue without signing in
          </button>

          <p className="eh-reassure-note">
            Putting your name on the public leaderboard is always optional.
          </p>
        </div>
      </div>
    </div>,
    getModalPortalRoot(),
  );
};

export default OptionalLoginPrompt;
