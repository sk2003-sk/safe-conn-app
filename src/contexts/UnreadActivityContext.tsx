'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { supabase, uniqueChannel } from '@/lib/supabase';
import { markNotificationsRead } from '@/lib/notificationService';

type ReadTarget = Parameters<typeof markNotificationsRead>[1];
const emptyActivity = { hasNotifications: false, chatIds: [] as string[] };
const UnreadContext = createContext({ ...emptyActivity, markRead: async (_target?: ReadTarget) => {} });

export function UnreadActivityProvider({ children }: { children: ReactNode }) {
  const uid = useAuthStore((state) => state.user?.uid);
  const [snapshot, setSnapshot] = useState<{ uid: string; hasNotifications: boolean; chatIds: string[] }>();
  const sequence = useRef({ generation: 0 });

  const refresh = useCallback(async () => {
    if (!uid) return;
    const request = ++sequence.current.generation;
    const { data, error } = await supabase.rpc('get_unread_activity').maybeSingle();
    if (request !== sequence.current.generation || error || !data) return;
    const row = data as { has_notifications: boolean; chat_ids: string[] };
    setSnapshot({ uid, hasNotifications: row.has_notifications, chatIds: row.chat_ids });
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    const requests = sequence.current;
    void refresh();
    const channel = uniqueChannel('unread-activity')
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}`,
      }, () => { void refresh(); })
      .subscribe((status) => { if (status === 'SUBSCRIBED') void refresh(); });
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      requests.generation++;
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
    };
  }, [uid, refresh]);

  const markRead = useCallback(async (target?: ReadTarget) => {
    if (!uid) return;
    await markNotificationsRead(uid, target);
    await refresh();
  }, [uid, refresh]);

  const activity = snapshot && snapshot.uid === uid ? snapshot : emptyActivity;
  return <UnreadContext.Provider value={{ ...activity, markRead }}>{children}</UnreadContext.Provider>;
}

export function useUnreadActivity() {
  return useContext(UnreadContext);
}
