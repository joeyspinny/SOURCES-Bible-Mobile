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
  pngDataUrl?: unknown;
  filename?: unknown;
  text?: unknown;
  title?: unknown;
  url?: unknown;
}

function dataUrlToPngFile(dataUrl: string, filename: string): File | null {
  try {
    const match = /^data:([^;,]+)?(?:;base64)?,(.*)$/i.exec(dataUrl.trim());
    if (!match) return null;
    const mime = match[1] || 'image/png';
    const b64 = match[2] || '';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    return new File([blob], filename || 'scroll-seek.png', { type: mime });
  } catch {
    return null;
  }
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
        : 'https://sources-bible-mobile.pages.dev';
    const shareUrl = `${origin}${normalizedBase}daily`;
    const params = new URLSearchParams();
    params.set('embed', '1');
    if (typeof window !== 'undefined' && window.location?.search) {
      const dayParam = new URLSearchParams(window.location.search).get('day');
      if (dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam)) {
        params.set('day', dayParam);
      }
    }
    params.set('shareBase', shareUrl);
    return `${normalizedBase}expedition/index.html?${params.toString()}`;
  }, []);

  useEffect(() => {
    const postShareResult = (method: 'files' | 'text' | 'clipboard') => {
      const targetWindow = iframeRef.current?.contentWindow;
      if (!targetWindow) return;
      targetWindow.postMessage(
        {
          type: 'scrollseek-expedition:share-result',
          method,
        },
        '*',
      );
    };

    const handleShareMessage = async (data: ExpeditionBridgeMessage) => {
      if (typeof navigator === 'undefined') return;
      const pngDataUrl = typeof data.pngDataUrl === 'string' ? data.pngDataUrl : '';
      const filename =
        typeof data.filename === 'string' && data.filename.trim()
          ? data.filename.trim()
          : 'scroll-seek.png';
      const title =
        typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Scroll Seek';
      const url = typeof data.url === 'string' ? data.url.trim() : '';
      const text = typeof data.text === 'string' && data.text ? data.text : url;

      const file = pngDataUrl ? dataUrlToPngFile(pngDataUrl, filename) : null;

      if (
        file &&
        typeof navigator.canShare === 'function' &&
        typeof navigator.share === 'function'
      ) {
        try {
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title, text });
            postShareResult('files');
            return;
          }
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') {
            return;
          }
        }
      }

      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, text });
          postShareResult('text');
          return;
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') {
            return;
          }
        }
      }

      if (text && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(text);
          postShareResult('clipboard');
          return;
        } catch {
          // ignore clipboard permission errors
        }
      }
    };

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
        return;
      }

      if (data.type === 'scrollseek-expedition:share') {
        void handleShareMessage(data);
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
        allow="geolocation; clipboard-write; web-share"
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
