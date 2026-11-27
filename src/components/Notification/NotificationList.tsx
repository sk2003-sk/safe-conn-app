'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { listenToNotifications } from '@/lib/notificationService';
import { relativeTime } from '@/lib/storage';
import type { AppNotification } from '@/types';
import { toast } from '@/store/useToast';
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

  const body = (item: AppNotification) => (
    <>
      <div className="notif-icon">
        <Icon name={ICONS[item.type] || 'bell'} size={16} />
      </div>
      <div className="notif-body">
        <div className="notif-text">{item.content}</div>
        <div className="notif-time">{relativeTime(item.createdAt)}</div>
      </div>
    </>
  );

  return (
    <div>
      {items.map((item) => {
        const href = hrefFor(item);
        return href ? (
          <button type="button" className="notif notif-link" key={item.id} onClick={() => router.push(href)}>
            {body(item)}
          </button>
        ) : (
          <div className="notif" key={item.id}>
            {body(item)}
          </div>
        );
      })}
    </div>
  );
}
