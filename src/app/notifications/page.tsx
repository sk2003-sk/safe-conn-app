'use client';

import { useAuthStore } from '@/store/useAuthStore';
import NotificationList from '@/components/Notification/NotificationList';

export default function NotificationsPage() {
  const user = useAuthStore((state) => state.user);

  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Notifications</h1>
          <p>Activity on your posts and chats.</p>
        </header>

        <div className="feed-card" style={{ overflow: 'hidden' }}>
          {user ? <NotificationList userId={user.uid} /> : null}
        </div>
      </div>
    </div>
  );
}
