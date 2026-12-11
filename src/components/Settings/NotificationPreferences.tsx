'use client';

import { useRef, useState } from 'react';
import { alertTypes, type AlertType } from '@/lib/notificationQueries';
import { setAlertEnabled } from '@/lib/notificationService';

const labels: Record<AlertType, string> = {
  like: 'Likes on your posts',
  comment: 'Comments on your posts',
  follow: 'New followers',
  message: 'New message alerts',
};

export function NotificationPreferences({ uid, initialMuted }: { uid: string; initialMuted: AlertType[] | null }) {
  const [muted, setMuted] = useState(initialMuted ?? []);
  const [pending, setPending] = useState<AlertType | null>(null);
  const [failure, setFailure] = useState(false);
  const [saved, setSaved] = useState(false);
  const busy = useRef(false);

  async function change(type: AlertType, enabled: boolean) {
    if (busy.current || !initialMuted) return;
    busy.current = true;
    setPending(type);
    setFailure(false);
    setSaved(false);
    try {
      await setAlertEnabled(uid, type, enabled);
      setMuted((current) => enabled ? current.filter((item) => item !== type) : [...current, type]);
      setSaved(true);
    } catch {
      setFailure(true);
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <section className="feed-card security-settings" aria-labelledby="notification-preferences-title">
      <header className="security-settings-heading">
        <div>
          <h2 id="notification-preferences-title">Notification preferences</h2>
          <p>Choose which new activity appears in Notifications. Unread chats still show in Messages.</p>
        </div>
      </header>
      {initialMuted ? <div className="notification-preferences">
        {alertTypes.map((type) => <label key={type}>
          <span>{labels[type]}</span>
          <input type="checkbox" checked={!muted.includes(type)} disabled={pending !== null}
            onChange={(event) => void change(type, event.target.checked)} />
        </label>)}
        <p role="status">{pending ? 'Saving…' : saved ? 'Preferences saved.' : ''}</p>
        {failure ? <p role="alert">Could not save this preference. Try again.</p> : null}
      </div> : <p role="alert">Notification preferences are temporarily unavailable.</p>}
    </section>
  );
}
