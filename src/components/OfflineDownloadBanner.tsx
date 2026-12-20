import React from 'react';
import { createPortal } from 'react-dom';
import { CloudDownload } from 'lucide-react';
import { getModalPortalRoot } from '../utils/portalRoot';
import { hapticLight, hapticSelection } from '../utils/haptics';
import '../styles/engagementHub.css';

export interface OfflineDownloadBannerProps {
  visible: boolean;
  formattedReadingTime?: string;
  onOpenOfflinePacks: () => void;
  onDismiss: () => void;
}

export const OfflineDownloadBanner: React.FC<OfflineDownloadBannerProps> = ({
  visible,
  formattedReadingTime,
  onOpenOfflinePacks,
  onDismiss,
}) => {
  if (!visible || typeof document === 'undefined') return null;

  return createPortal(
    <aside
      className="eh-offline-banner"
      role="region"
      aria-label="Offline scroll imagery download offer"
      data-testid="offline-download-banner"
    >
      <div className="eh-offline-banner-head">
        <span className="eh-offline-banner-icon" aria-hidden="true">
          <CloudDownload size={18} />
        </span>
        <p className="eh-offline-banner-copy">
          5+ minutes in Scripture
          {formattedReadingTime ? ` (${formattedReadingTime})` : ''} — download ancient scroll
          imagery for offline reading?
        </p>
      </div>
      <div className="eh-offline-banner-actions">
        <button
          type="button"
          className="eh-btn eh-btn--gold eh-btn--sm"
          data-testid="offline-banner-open-btn"
          onClick={() => {
            void hapticSelection();
            onOpenOfflinePacks();
          }}
        >
          Offline Packs
        </button>
        <button
          type="button"
          className="eh-btn eh-btn--ghost eh-btn--sm"
          data-testid="offline-banner-dismiss-btn"
          onClick={() => {
            void hapticLight();
            onDismiss();
          }}
        >
          Not now
        </button>
      </div>
    </aside>,
    getModalPortalRoot(),
  );
};

export default OfflineDownloadBanner;
