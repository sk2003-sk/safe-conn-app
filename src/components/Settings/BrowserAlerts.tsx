'use client';

import { useEffect, useState } from 'react';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { applicationServerKey, disableBrowserPush, pushOwner, setPushOwner, updateBrowserPush } from '@/lib/browserPush';

export function BrowserAlerts({ uid, publicKey }: { uid: string; publicKey: string | null }) {
  const [supported, setSupported] = useState(true);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!publicKey) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setSupported(false);
      return;
    }
    let active = true;
    void navigator.serviceWorker.register('/web-push.js', { updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then(async (worker) => {
        const subscription = await worker.pushManager.getSubscription();
        if (!active) return;
        setRegistration(worker);
        setEnabled(Boolean(subscription) && pushOwner() === uid);
      }).catch(() => { if (active) setError('Could not prepare browser alerts.'); });
    return () => { active = false; };
  }, [publicKey, uid]);

  async function change() {
    if (!registration || !publicKey || pending) return;
    setPending(true);
    setError('');
    try {
      if (enabled) {
        await disableBrowserPush();
        setEnabled(false);
      } else {
        // Calling subscribe from the click gives the browser the user gesture it requires.
        const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationServerKey(publicKey) });
        await updateBrowserPush(subscription, true);
        setPushOwner(uid);
        setEnabled(true);
      }
    } catch (failure) {
      setError(Notification.permission === 'denied' ? 'Allow notifications for Safe Conn in your browser settings.'
        : failure instanceof Error ? failure.message : 'Could not update browser alerts.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="feed-card security-settings" aria-labelledby="browser-alerts-title">
      <header className="security-settings-heading"><div>
        <h2 id="browser-alerts-title">Browser alerts</h2>
        <p>Receive a private activity alert on this browser when Safe Conn is closed.</p>
      </div></header>
      {!publicKey ? <p>Browser alerts are temporarily unavailable.</p>
        : !supported ? <p>Use a browser that supports push notifications. On iPhone or iPad, open Safari’s Share menu, choose Add to Home Screen, and open Safe Conn from its new icon.</p>
          : <>
            {registration ? <button type="button" className="btn btn-ghost" disabled={pending} onClick={() => void change()}>
              {pending ? 'Saving…' : enabled ? 'Turn off browser alerts' : 'Turn on browser alerts'}
            </button> : !error ? <LoadingSkeleton kind="button" label="Preparing browser alerts" /> : null}
            {error ? <p role="alert">{error}</p> : null}
          </>}
    </section>
  );
}
