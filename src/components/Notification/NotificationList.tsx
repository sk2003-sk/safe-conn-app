'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { listenToNotifications } from '@/lib/notificationService';
import { relativeTime } from '@/lib/storage';
import type { AppNotification } from '@/types';
import { toast } from '@/store/useToast';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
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

export default function NotificationList({ userId }: { userId: string }) {
  const { hasNotifications, markRead } = useUnreadActivity();
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) return;
    const unsubscribe = listenToNotifications(
      userId,
      (next) => {
        setItems(next);
        setLoading(false);
      },
      (error) => {
        console.error(error);
        toast.error('Could not load notifications.');
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, [userId]);

  if (loading) {
    return (
      <div className="empty">
        <span className="spinner dark" />
        <p style={{ marginTop: 10 }}>Loading notifications…</p>
      </div>
    );
  }

  if (items.length === 0) {
    return <EmptyState icon="bell" title="Nothing here yet" hint="Likes, comments, and safety alerts will appear here." />;
  }

  const hrefFor = (item: AppNotification) => {
    if (item.type === 'message' && item.chatId) return `/chat/${item.chatId}`;
    if (item.type === 'follow' && item.username) return `/profile/${item.username}`;
    if (item.postId) return `/p/${item.postId}`;
    return null;
  };

  const read = async (item?: AppNotification) => {
    if (item?.readAt) return;
    try {
      await markRead(item ? { id: item.id } : undefined);
      setItems((current) => current.map((row) => (!item || row.id === item.id)
        ? { ...row, readAt: row.readAt ?? new Date().toISOString() } : row));
    } catch (error) {
      console.error(error);
      toast.error('Could not mark the notification as read.');
    }
  };

  const body = (item: AppNotification) => (
    <>
      <div className="notif-icon">
        <Icon name={ICONS[item.type] || 'bell'} size={16} />
      </div>
      <div className="notif-body">
        <div className="notif-text">{item.content}</div>
        <div className="notif-time">{relativeTime(item.createdAt)}</div>
      </div>
      {!item.readAt ? <UnreadDot /> : null}
    </>
  );

  return (
    <div>
      {hasNotifications || items.some((item) => !item.readAt) ? (
        <div className="notification-read-actions">
          <button type="button" className="link-btn" onClick={() => void read()}>Mark all as read</button>
        </div>
      ) : null}
      {items.map((item) => {
        const href = hrefFor(item);
        return (
          <button type="button" className={`notif notif-link${item.readAt ? '' : ' notif-unread'}`} key={item.id}
            onClick={async () => {
              await read(item);
              if (href) router.push(href);
            }}>
            {body(item)}
          </button>
        );
      })}
    </div>
  );
}
