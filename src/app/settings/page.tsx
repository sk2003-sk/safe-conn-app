import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerIdentity } from '@/lib/serverSession';
import { SettingsSignOut } from '@/components/Settings/SettingsSignOut';
import { FollowRequests } from '@/components/Settings/FollowRequests';
import { SecuritySettings } from '@/components/Settings/SecuritySettings';
import { Icon } from '@/components/ui/Icon';
import { NotificationPreferences } from '@/components/Settings/NotificationPreferences';
import { fetchMutedAlerts } from '@/lib/notificationQueries';
import { BrowserAlerts } from '@/components/Settings/BrowserAlerts';

export default async function SettingsPage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');
  const muted = await fetchMutedAlerts(client, uid).catch(() => null);

  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title"><h1>Settings</h1></header>
        <section className="feed-card settings-options" aria-label="Account settings">
          <Link href="/settings/story-history" className="settings-option">
            <Icon name="image" size={20} />
            <span><strong>Story history</strong><small>View the stories you posted, including expired ones.</small></span>
          </Link>
          <Link href="/saved" className="settings-option">
            <Icon name="bookmark" size={20} />
            <span><strong>Bookmarks</strong><small>Open your saved posts and collections.</small></span>
          </Link>
          <Link href="/channels" className="settings-option">
            <Icon name="broadcast" size={20} />
            <span><strong>Broadcast channels</strong><small>Find channels and manage your own.</small></span>
          </Link>
          <Link href="/dashboard/professional" className="settings-option">
            <Icon name="sparkle" size={20} />
            <span><strong>Creator insights</strong><small>See your posts, engagement and audience counts.</small></span>
          </Link>
        </section>
        <FollowRequests uid={uid} />
        <NotificationPreferences key={uid} uid={uid} initialMuted={muted} />
        <BrowserAlerts key={`push-${uid}`} uid={uid}
          publicKey={process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY ?? null : null} />
        <SecuritySettings />
        <section className="feed-card settings-options" aria-label="Session">
          <SettingsSignOut />
        </section>
      </div>
    </div>
  );
}
