'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { activityTime, newestActivityTime } from '@/lib/activityProgress.mjs';
import { readAccountActivity, saveAccountActivity } from '@/lib/accountActivity';
import { fetchNotifications } from '@/lib/notificationService';
import { supabase, uniqueChannel } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import type { AppNotification } from '@/types';

type IncomingMessage = { chat_id: string; created_at: string };
type ReadState = { notificationIds: string[]; notificationsThrough?: string; chatThrough: Record<string, string> };
type ReadTarget = { notificationsThrough: string } | { notificationIds: string[] } | { chatId: string; through: string };

const NOTIFICATIONS_FIELD = 'safe_conn_notifications_through';
const emptyRead: ReadState = { notificationIds: [], chatThrough: {} };
const emptyItems: AppNotification[] = [];
const emptyMessages: IncomingMessage[] = [];
const unreadContext = createContext({
  notifications: emptyItems,
  loading: true,
  notificationError: false,
  unreadNotificationIds: new Set<string>(),
  unreadChatIds: new Set<string>(),
  markRead: (_target: ReadTarget) => {},
});

function readStorage(key: string): ReadState {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null') as ReadState | null;
    if (value && Array.isArray(value.notificationIds) && value.chatThrough && typeof value.chatThrough === 'object') return value;
  } catch {
    // A blocked or cleared browser store starts a fresh read history.
  }
  return emptyRead;
}

function isAfter(timestamp: string, through?: string) {
  return !through || timestamp > through;
}

export function UnreadActivityProvider({ children }: { children: ReactNode }) {
  const uid = useAuthStore((state) => state.user?.uid);
  const [readScope, setReadScope] = useState<{ uid: string; state: ReadState }>();
  const readRef = useRef<{ uid: string; state: ReadState } | undefined>(undefined);
  const [snapshot, setSnapshot] = useState<{
    uid: string;
    notifications: AppNotification[];
    messages: IncomingMessage[];
    notificationError: boolean;
  }>();

  useEffect(() => {
    if (!uid) return;
    const key = `safe-conn.activity-read.${uid}`;
    const loadReadState = () => {
      readRef.current = { uid, state: readStorage(key) };
      setReadScope(readRef.current);
    };
    loadReadState();
    let active = true;
    void readAccountActivity(uid, NOTIFICATIONS_FIELD).then((remote) => {
      if (!active || readRef.current?.uid !== uid) return;
      const current = readRef.current.state;
      const through = newestActivityTime(current.notificationsThrough, remote);
      if (typeof through !== 'string' || through === current.notificationsThrough) return;
      readRef.current = { uid, state: { ...current, notificationsThrough: through } };
      setReadScope(readRef.current);
      try { localStorage.setItem(key, JSON.stringify(readRef.current.state)); } catch { /* Optional cache. */ }
    }).catch(() => {});
    const onStorage = (event: StorageEvent) => { if (event.key === key) loadReadState(); };
    window.addEventListener('storage', onStorage);

    let generation = 0;
    const refresh = async () => {
      const current = ++generation;
      const [notifications, messages] = await Promise.allSettled([
        fetchNotifications(uid),
        supabase.from('messages').select('chat_id,created_at').neq('sender_id', uid)
          .order('created_at', { ascending: false }).limit(500),
      ]);
      if (!active || current !== generation) return;
      setSnapshot((previous) => ({
        uid,
        notifications: notifications.status === 'fulfilled'
          ? notifications.value : previous?.uid === uid ? previous.notifications : emptyItems,
        messages: messages.status === 'fulfilled' && !messages.value.error
          ? messages.value.data ?? emptyMessages : previous?.uid === uid ? previous.messages : emptyMessages,
        notificationError: notifications.status === 'rejected',
      }));
    };

    const initialRefresh = window.setTimeout(refresh, 750);
    const channel = uniqueChannel('unread-activity')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, refresh)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}`,
      }, refresh)
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        window.clearTimeout(initialRefresh);
        void refresh();
      });
    const refreshVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(refreshVisible, 15_000);
    document.addEventListener('visibilitychange', refreshVisible);
    window.addEventListener('focus', refreshVisible);
    return () => {
      active = false;
      window.clearTimeout(initialRefresh);
      window.clearInterval(timer);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('focus', refreshVisible);
      void supabase.removeChannel(channel);
    };
  }, [uid]);

  const markRead = useCallback((target: ReadTarget) => {
    if (!uid) return;
    const key = `safe-conn.activity-read.${uid}`;
    const current = readRef.current?.uid === uid ? readRef.current.state : readStorage(key);
    let next: ReadState;
    if ('notificationsThrough' in target) {
      if (activityTime(target.notificationsThrough) <= activityTime(current.notificationsThrough)) return;
      next = { ...current, notificationsThrough: target.notificationsThrough };
      saveAccountActivity(uid, NOTIFICATIONS_FIELD, (saved) => newestActivityTime(saved, target.notificationsThrough));
    } else if ('notificationIds' in target) {
      next = { ...current, notificationIds: [...new Set([...current.notificationIds, ...target.notificationIds])].slice(-500) };
    } else {
      if (!isAfter(target.through, current.chatThrough[target.chatId])) return;
      next = { ...current, chatThrough: { ...current.chatThrough, [target.chatId]: target.through } };
    }
    readRef.current = { uid, state: next };
    setReadScope(readRef.current);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Keep the read state in memory if local storage is unavailable.
    }
  }, [uid]);

  const visible = snapshot?.uid === uid ? snapshot : undefined;
  const notifications = visible?.notifications ?? emptyItems;
  const messages = visible?.messages ?? emptyMessages;
  const read = readScope?.uid === uid ? readScope?.state ?? emptyRead : emptyRead;

  const value = useMemo(() => {
    const seen = new Set(read.notificationIds);
    const unreadChatIds = new Set(messages
      .filter((message) => isAfter(message.created_at, read.chatThrough[message.chat_id]))
      .map((message) => message.chat_id));
    const unreadNotificationIds = new Set<string>();
    for (const item of notifications) {
      if (seen.has(item.id) || activityTime(item.createdAt) <= activityTime(read.notificationsThrough)) continue;
      if (item.type === 'message' && item.chatId) {
        if (!isAfter(item.createdAt, read.chatThrough[item.chatId])) continue;
        unreadChatIds.add(item.chatId);
      }
      unreadNotificationIds.add(item.id);
    }
    return {
      notifications,
      unreadNotificationIds,
      unreadChatIds,
      loading: !visible,
      notificationError: visible?.notificationError ?? false,
      markRead,
    };
  }, [markRead, messages, notifications, read, visible]);

  return <unreadContext.Provider value={value}>{children}</unreadContext.Provider>;
}

export function useUnreadActivity() {
  return useContext(unreadContext);
}
