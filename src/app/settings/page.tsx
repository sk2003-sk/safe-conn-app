'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import { sendPasswordReset, signOutUser } from '@/lib/authService';
import { updateUser, type ProfileUpdates } from '@/lib/userService';
import { toast } from '@/store/useToast';
import { Icon } from '@/components/ui/Icon';

export default function SettingsPage() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const logout = useAuthStore((state) => state.logout);
  const { hasNotifications, markRead } = useUnreadActivity();
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [marking, setMarking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function save(updates: ProfileUpdates) {
    if (!user || saving) return;
    setSaving(true);
    try {
      const updated = await updateUser(user.uid, updates);
      if (!updated) throw new Error('Your settings could not be refreshed. Please sign in again.');
      if (useAuthStore.getState().user?.uid === user.uid) setUser(updated);
      toast.success('Settings saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function resetPassword() {
    if (!user?.email || sending) return;
    setSending(true);
    try {
      await sendPasswordReset(user.email);
      toast.success('Password reset email requested. Check your inbox.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not send the reset email.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="page feed-page">
      <div className="feed-column settings-column">
        <header className="feed-title"><h1>Settings</h1></header>
        <section className="feed-card settings-card" aria-labelledby="settings-account">
          <h2 id="settings-account"><Icon name="user" size={18} /> Account</h2>
          <div className="settings-row">
            <div><strong>Profile information</strong><p>Edit your name, username, photo, and bio.</p></div>
            <Link href="/profile/me" className="btn btn-ghost">Open profile</Link>
          </div>
          <div className="settings-row">
            <div><strong>Password</strong><p>Request a reset link for your account email.</p></div>
            <button type="button" className="btn btn-ghost" onClick={resetPassword} disabled={!user?.email || sending}>
              {sending ? 'Sending…' : 'Send reset email'}
            </button>
          </div>
        </section>

        <section className="feed-card settings-card" aria-labelledby="settings-privacy">
          <h2 id="settings-privacy"><Icon name="lock" size={18} /> Story privacy</h2>
          <div className="settings-row">
            <div>
              <label htmlFor="settings-story-audience"><strong>Default story audience</strong></label>
              <p>Applies to new stories. You can choose a different audience when posting.</p>
            </div>
            <select id="settings-story-audience" className="input" value={user?.defaultStoryVisibility ?? 'private'}
              disabled={!user || saving} onChange={(event) => void save({
                defaultStoryVisibility: event.target.value === 'public' ? 'public' : 'private',
              })}>
              <option value="private">Private · Mutual followers</option>
              <option value="public">Public · Signed-in members</option>
            </select>
          </div>
        </section>

        <section className="feed-card settings-card" aria-labelledby="settings-notifications">
          <h2 id="settings-notifications"><Icon name="bell" size={18} /> Notifications</h2>
          <label className="settings-row">
            <span><strong>Show unread badges</strong><small>Show red dots in navigation and the conversation list.</small></span>
            <input type="checkbox" checked={user?.showUnreadBadges ?? true} disabled={!user || saving}
              onChange={(event) => void save({ showUnreadBadges: event.target.checked })} />
          </label>
          <div className="settings-row">
            <Link href="/notifications" className="link-btn">Open notifications</Link>
            <button type="button" className="btn btn-ghost" disabled={!hasNotifications || marking} onClick={async () => {
              setMarking(true);
              try {
                await markRead();
                toast.success('All notifications marked as read.');
              } catch {
                toast.error('Could not mark notifications as read.');
              } finally {
                setMarking(false);
              }
            }}>Mark all as read</button>
          </div>
        </section>

        <section className="feed-card settings-card" aria-labelledby="settings-accessibility">
          <h2 id="settings-accessibility">Accessibility</h2>
          <label className="settings-row">
            <span><strong>Reduce motion</strong><small>Shorten animations and turn off smooth scrolling in the app.</small></span>
            <input type="checkbox" checked={user?.reduceMotion ?? false} disabled={!user || saving}
              onChange={(event) => void save({ reduceMotion: event.target.checked })} />
          </label>
        </section>

        <section className="feed-card settings-card" aria-labelledby="settings-session">
          <h2 id="settings-session"><Icon name="logout" size={18} /> Session</h2>
          <div className="settings-row">
            <span>Sign out of Safe Conn on this browser.</span>
            <button type="button" className="btn btn-ghost danger" disabled={!user || signingOut} onClick={async () => {
              setSigningOut(true);
              try {
                await signOutUser();
                logout();
                window.location.replace('/auth/login');
              } catch {
                toast.error('Could not sign out. Please try again.');
                setSigningOut(false);
              }
            }}>Sign out</button>
          </div>
        </section>
      </div>
    </div>
  );
}
