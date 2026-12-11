import { useEffect, useMemo, useRef } from 'react';

export interface ExpeditionCompletePayload {
  score: number;
  maxScore: number;
  pioneerXp: number;
  rank: string;
}

export interface ExpeditionFeedbackPayload {
  score?: number;
  rank?: string;
}

export interface ScrollSeekExpeditionProps {
  onClose: () => void;
  onComplete: (payload: ExpeditionCompletePayload) => void;
  onOpenFeedback: (payload?: ExpeditionFeedbackPayload) => void;
}

interface ExpeditionBridgeMessage {
  type?: unknown;
  score?: unknown;
  maxScore?: unknown;
  pioneerXp?: unknown;
  rank?: unknown;
}

export function ScrollSeekExpedition({
  onClose,
  onComplete,
  onOpenFeedback,
}: ScrollSeekExpeditionProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const iframeSrc = useMemo(() => {
    const rawBase = import.meta.env.BASE_URL || '/';
    const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
    const origin =
      typeof window !== 'undefined' &&
      window.location?.origin &&
      window.location.origin !== 'null'
        ? window.location.origin
        : 'https://joeyspinny.github.io';
    const shareUrl = `${origin}${normalizedBase}?game=expedition`;
    return `${normalizedBase}expedition/index.html?embed=1&shareBase=${encodeURIComponent(shareUrl)}`;
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (typeof window === 'undefined') return;
      const isTrustedOrigin =
        event.origin === window.location.origin ||
        window.location.origin === 'null';
      const isFromIframe =
        iframeRef.current?.contentWindow !== null &&
        event.source === iframeRef.current?.contentWindow;
      if (!isTrustedOrigin && !isFromIframe) return;

      const data = event.data as ExpeditionBridgeMessage | null | undefined;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') {
        return;
      }

      if (data.type === 'scrollseek-expedition:close') {
        onClose();
        return;
      }

      if (data.type === 'scrollseek-expedition:complete') {
        const score = typeof data.score === 'number' && Number.isFinite(data.score) ? data.score : 0;
        const maxScore =
          typeof data.maxScore === 'number' && Number.isFinite(data.maxScore)
            ? data.maxScore
            : 1000;
        const pioneerXp =
          typeof data.pioneerXp === 'number' && Number.isFinite(data.pioneerXp)
            ? data.pioneerXp
            : 0;
        const rank =
          typeof data.rank === 'string' && data.rank.trim()
            ? data.rank.trim()
            : 'Apprentice Scribe';
        onComplete({ score, maxScore, pioneerXp, rank });
        return;
      }

      if (data.type === 'scrollseek-expedition:feedback') {
        const score = typeof data.score === 'number' && Number.isFinite(data.score) ? data.score : undefined;
        const rank = typeof data.rank === 'string' && data.rank.trim() ? data.rank.trim() : undefined;
        onOpenFeedback({ score, rank });
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (typeof document !== 'undefined' && document.querySelector('.fb-backdrop')) {
        return;
      }
      onClose();
    };

    window.addEventListener('message', handleMessage);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, onComplete, onOpenFeedback]);

  return (
    <div
      className="expedition-overlay"
      data-testid="scroll-seek-expedition-overlay"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 35,
        background: '#14100d',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <iframe
        ref={iframeRef}
        src={iframeSrc}
        title="Scroll Seek — The Alexandria Expedition"
        className="expedition-iframe"
        allow="geolocation; clipboard-write"
        style={{
          border: 0,
          width: '100%',
          height: '100%',
          flex: 1,
          display: 'block',
        }}
      />
    </div>
  );
}

export default ScrollSeekExpedition;
