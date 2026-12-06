import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import {
  ESV_COPYRIGHT_URL,
  ESV_CREATE_APP_URL,
  clearStoredEsvApiKey,
  getStoredEsvApiKey,
  setStoredEsvApiKey,
  validateEsvApiKey,
} from '../utils/esvApi';
import { hapticLight, hapticMedium } from '../utils/haptics';

export interface EsvKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnected?: () => void;
}

function maskApiKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 6) return '••••••';
  return `${'•'.repeat(Math.min(14, clean.length - 4))}${clean.slice(-4)}`;
}

export function EsvKeyModal({ isOpen, onClose, onConnected }: EsvKeyModalProps) {
  const [savedKey, setSavedKey] = useState<string>(() => getStoredEsvApiKey());
  const [inputKey, setInputKey] = useState<string>('');
  const [showKey, setShowKey] = useState<boolean>(false);
  const [validating, setValidating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const current = getStoredEsvApiKey();
    setSavedKey(current);
    setInputKey(current);
    setShowKey(false);
    setValidating(false);
    setErrorMsg(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !validating) {
        event.preventDefault();
        void hapticLight();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, validating, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (validating) return;

    const trimmed = inputKey.trim();
    if (!trimmed) {
      setErrorMsg('Please paste your Crossway ESV API key.');
      return;
    }

    setValidating(true);
    setErrorMsg(null);

    const result = await validateEsvApiKey(trimmed);
    setValidating(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Could not verify ESV API key.');
      return;
    }

    void hapticMedium();
    setStoredEsvApiKey(trimmed);
    setSavedKey(trimmed);
    onConnected?.();
    onClose();
  };

  const handleDisconnect = () => {
    void hapticLight();
    clearStoredEsvApiKey();
    setSavedKey('');
    setInputKey('');
    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      className="esv-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="esv-modal-title"
      data-testid="esv-key-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !validating) {
          void hapticLight();
          onClose();
        }
      }}
    >
      <div className="esv-modal-card">
        <div className="esv-modal-hairline" aria-hidden="true" />

        <div className="esv-modal-head">
          <div className="esv-modal-title-group">
            <span className="esv-modal-kicker">
              <KeyRound size={11} aria-hidden="true" />
              <span>Official Crossway ESV API</span>
            </span>
            <h2 id="esv-modal-title" className="esv-modal-title">
              Connect Live ESV Translation
            </h2>
          </div>

          <button
            type="button"
            className="esv-modal-close"
            data-testid="esv-modal-close"
            onClick={() => {
              if (validating) return;
              void hapticLight();
              onClose();
            }}
            aria-label="Close ESV API key modal"
          >
            <X size={16} />
          </button>
        </div>

        <p className="esv-modal-desc">
          Stream live English Standard Version (ESV) Scripture directly from Crossway&apos;s
          official API. Your personal token is stored only on this device&apos;s local storage
          and is never shared.
        </p>

        {savedKey && (
          <div className="esv-modal-connected-pill" data-testid="esv-modal-connected-status">
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>
              Connected locally: <code className="mono-meta">{maskApiKey(savedKey)}</code>
            </span>
          </div>
        )}

        <a
          href={ESV_CREATE_APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="esv-modal-getkey-link"
          data-testid="esv-create-app-link"
        >
          <span>Get a free Crossway ESV API key</span>
          <ExternalLink size={12} aria-hidden="true" />
        </a>

        <form className="esv-modal-form" onSubmit={handleSubmit}>
          <label className="esv-modal-label" htmlFor="esv-api-key-input">
            Crossway API Token
          </label>
          <div className="esv-modal-input-wrap">
            <input
              id="esv-api-key-input"
              type={showKey ? 'text' : 'password'}
              className="esv-modal-input"
              data-testid="esv-key-input"
              value={inputKey}
              onChange={(e) => {
                setInputKey(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Paste your Crossway API token…"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              disabled={validating}
            />
            <button
              type="button"
              className="esv-modal-eye-btn"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? 'Hide API token' : 'Show API token'}
              disabled={validating}
            >
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>

          {errorMsg && (
            <div className="esv-modal-error" role="alert" data-testid="esv-key-error">
              {errorMsg}
            </div>
          )}

          <div className="esv-modal-actions">
            <button
              type="submit"
              className="esv-modal-save-btn"
              data-testid="esv-key-save-btn"
              disabled={validating}
            >
              {validating ? (
                <>
                  <Loader2 size={14} className="esv-spin" aria-hidden="true" />
                  <span>Validating…</span>
                </>
              ) : (
                <span>{savedKey ? 'Update & Verify Key' : 'Validate & Save Key'}</span>
              )}
            </button>

            {savedKey && (
              <button
                type="button"
                className="esv-modal-disconnect-btn"
                data-testid="esv-key-disconnect-btn"
                onClick={handleDisconnect}
                disabled={validating}
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </form>

        <p className="esv-modal-footnote">
          Without a key, the reader seamlessly shows the public-domain BSB fallback. Local ESV
          cache is strictly capped at 500 verses per Crossway terms (
          <a
            href={ESV_COPYRIGHT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="esv-modal-footnote-link"
          >
            esv.org
          </a>
          ).
        </p>
      </div>
    </div>
  );
}

export default EsvKeyModal;
