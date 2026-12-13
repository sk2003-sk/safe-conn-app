import { supabase } from './supabase';

const preferenceKey = 'safe-conn.push-owner';

export function pushOwner() {
  try { return localStorage.getItem(preferenceKey); } catch { return null; }
}

export function setPushOwner(userId: string | null) {
  try {
    if (userId) localStorage.setItem(preferenceKey, userId);
    else localStorage.removeItem(preferenceKey);
  } catch { /* Subscription still works with browser storage disabled. */ }
}

export function applicationServerKey(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

export async function updateBrowserPush(subscription: PushSubscription, enabled: boolean) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to change browser alerts.');
  const response = await fetch('/api/push/subscriptions', {
    method: enabled ? 'POST' : 'DELETE',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(subscription),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.message || 'Could not update browser alerts.');
  }
}

export async function disableBrowserPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const registration = await navigator.serviceWorker.getRegistration('/');
  if (registration?.active?.scriptURL !== new URL('/web-push.js', window.location.origin).href) return;
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    const results = await Promise.allSettled([updateBrowserPush(subscription, false), subscription.unsubscribe()]);
    if (results.every((result) => result.status === 'rejected')) throw new Error('Could not turn off alerts for this browser.');
  }
  setPushOwner(null);
}
