import { redirect } from 'next/navigation';
import { getServerIdentity } from '@/lib/serverSession';
import { fetchNotificationRows } from '@/lib/notificationQueries';
import NotificationList from '@/components/Notification/NotificationList';

export default async function NotificationsPage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');
  const items = await fetchNotificationRows(client, uid).catch(() => null);

  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Notifications</h1>
          <p>Activity on your posts and chats.</p>
        </header>

        <div className="feed-card" style={{ overflow: 'hidden' }}>
          <NotificationList initialItems={items} />
        </div>
      </div>
    </div>
  );
}
