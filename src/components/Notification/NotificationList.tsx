'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import { relativeTime } from '@/lib/storage';
import type { AppNotification } from '@/types';
import { UnreadDot } from '@/components/ui/UnreadDot';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon, type IconName } from '@/components/ui/Icon';

const ICONS: Record<string, IconName> = {
  like: 'heart',
  comment: 'comment',
  message: 'chat',
  follow: 'user',
  system: 'shield',
};

export default function NotificationList({ initialItems }: { initialItems: AppNotification[] | null }) {
  const router = useRouter();
  const { notifications, unreadNotificationIds, markRead, loading, notificationError } = useUnreadActivity();

  const items = loading || notificationError ? initialItems ?? notifications : notifications;

  const latest = items[0]?.createdAt;
  useEffect(() => {
    if (!latest) return;
    const markVisible = () => {
      if (document.visibilityState === 'visible') markRead({ notificationsThrough: latest });
    };
    markVisible();
    document.addEventListener('visibilitychange', markVisible);
    return () => document.removeEventListener('visibilitychange', markVisible);
  }, [latest, markRead]);

  if (loading && !initialItems) {
    return (
      <div className="empty">
        <span className="spinner dark" />
        <p style={{ marginTop: 10 }}>Loading notifications…</p>
      </div>
    );
  }

  if (notificationError && !items.length) return <p role="alert" className="rail-empty">Could not load notifications.</p>;

  if (items.length === 0) {
    return <EmptyState icon="bell" title="Nothing here yet" hint="Likes, comments, and safety alerts will appear here." />;
  }

  const hrefFor = (item: AppNotification) => {
    if (item.type === 'message' && item.chatId) return `/chat/${item.chatId}`;
    if (item.type === 'follow' && item.username) return `/profile/${item.username}`;
    if (item.postId) return `/p/${item.postId}`;
    return null;
  };

  const body = (item: AppNotification) => (
    <>
      <div className="notif-icon">
        <Icon name={ICONS[item.type] || 'bell'} size={16} />
      </div>
      <div className="notif-body">
        <div className="notif-text">{item.content}</div>
        <div className="notif-time" suppressHydrationWarning>{relativeTime(item.createdAt)}</div>
      </div>
      {unreadNotificationIds.has(item.id) ? <UnreadDot /> : null}
    </>
  );

  return (
    <div>
      {unreadNotificationIds.size ? (
        <div className="notification-read-actions">
          <button type="button" className="link-btn" onClick={() => markRead({ notificationIds: [...unreadNotificationIds] })}>
            Mark all as read
          </button>
        </div>
      ) : null}
      {items.map((item) => (
        <button type="button" className="notif notif-link" key={item.id}
          onClick={() => {
            markRead({ notificationIds: [item.id] });
            const href = hrefFor(item);
            if (href) router.push(href);
          }}>
          {body(item)}
        </button>
      ))}
    </div>
  );
}
