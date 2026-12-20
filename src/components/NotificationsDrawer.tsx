import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck, CheckCircle2, Crown, Sparkles, X } from 'lucide-react';
import {
  fetchNotifications,
  getAuthEngagementSnapshot,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeAuthEngagement,
  type AppNotification,
} from '../utils/authEngagementApi';
import { getModalPortalRoot } from '../utils/portalRoot';
import { hapticLight, hapticSelection } from '../utils/haptics';
import '../styles/engagementHub.css';

export interface NotificationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateDeepLink?: (deepLink: string, notification?: AppNotification) => void;
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  isOpen,
  onClose,
  onNavigateDeepLink,
}) => {
  const [notifications, setNotifications] = useState<AppNotification[]>(
    () => getAuthEngagementSnapshot().notifications,
  );
  const [unreadCount, setUnreadCount] = useState<number>(
    () => getAuthEngagementSnapshot().unreadCount,
  );
  const [markingAll, setMarkingAll] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const unsub = subscribeAuthEngagement((snap) => {
      setNotifications(snap.notifications);
      setUnreadCount(snap.unreadCount);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void fetchNotifications();
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      void hapticLight();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  const handleMarkAllRead = useCallback(async () => {
    if (markingAll || unreadCount === 0) return;
    void hapticSelection();
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
    } finally {
      setMarkingAll(false);
    }
  }, [markingAll, unreadCount]);

  const handleCardClick = useCallback(
    (item: AppNotification) => {
      void hapticLight();
      if (!item.isRead) {
        void markNotificationRead(item.id);
      }
      if (item.deepLink) {
        onNavigateDeepLink?.(item.deepLink, item);
      }
    },
    [onNavigateDeepLink],
  );

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="eh-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-drawer-title"
      data-testid="notifications-drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          void hapticLight();
          onClose();
        }
      }}
    >
      <div className="eh-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="eh-header">
          <div className="eh-header-text">
            <h2 className="eh-title" id="notifications-drawer-title">
              Notifications
            </h2>
            <p className="eh-subtitle">
              {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
            </p>
          </div>
          {notifications.length > 0 && (
            <button
              type="button"
              className="eh-btn eh-btn--ghost eh-btn--sm"
              onClick={handleMarkAllRead}
              disabled={markingAll || unreadCount === 0}
              data-testid="notifications-mark-all-read"
            >
              <CheckCheck size={15} aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          )}
          <button
            ref={closeBtnRef}
            type="button"
            className="eh-close-btn"
            onClick={() => {
              void hapticLight();
              onClose();
            }}
            aria-label="Close notifications"
            data-testid="notifications-drawer-close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="eh-body">
          {notifications.length === 0 ? (
            <div className="eh-empty-state" data-testid="notifications-empty-state">
              <Bell size={24} color="#e5b95c" aria-hidden="true" />
              <p>
                When a mapping fix you suggested is accepted, or product feedback you shared is
                acted on, you&apos;ll see it here.
              </p>
            </div>
          ) : (
            <div className="eh-notif-list">
              {notifications.map((item) => {
                const isMapping = item.kind === 'mapping_accepted';
                const isFeedback = item.kind === 'feedback_acted_on';
                const isTierUp = item.kind === 'tier_up';
                const iconClass = isMapping
                  ? 'eh-notif-icon eh-notif-icon--mapping'
                  : isFeedback
                    ? 'eh-notif-icon eh-notif-icon--feedback'
                    : 'eh-notif-icon eh-notif-icon--tier';
                const badgeClass = isMapping
                  ? 'eh-notif-badge eh-notif-badge--mapping'
                  : isFeedback
                    ? 'eh-notif-badge eh-notif-badge--feedback'
                    : 'eh-notif-badge eh-notif-badge--tier';
                const badgeText = isMapping
                  ? `+${item.xpAwarded || 50} XP`
                  : isFeedback
                    ? `+${item.xpAwarded || 100} XP · Co-Creator`
                    : item.xpAwarded > 0
                      ? `+${item.xpAwarded} XP`
                      : isTierUp
                        ? 'Tier Up'
                        : 'Update';
                const timeText = formatRelativeTime(item.createdAt);

                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`eh-notif-card${item.isRead ? '' : ' is-unread'}`}
                    onClick={() => handleCardClick(item)}
                    data-testid={`notification-item-${item.kind}`}
                  >
                    <span className={iconClass} aria-hidden="true">
                      {isMapping ? (
                        <CheckCircle2 size={17} />
                      ) : isFeedback ? (
                        <Sparkles size={17} />
                      ) : (
                        <Crown size={17} />
                      )}
                    </span>
                    <div className="eh-notif-body">
                      <div className="eh-notif-top">
                        <span className="eh-notif-title">{item.title}</span>
                        <span className={badgeClass}>{badgeText}</span>
                      </div>
                      {item.body && <p className="eh-notif-copy">{item.body}</p>}
                      {timeText && <div className="eh-notif-time">{timeText}</div>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    getModalPortalRoot(),
  );
};

export default NotificationsDrawer;
