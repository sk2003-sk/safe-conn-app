'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { parseSavedPosts, toggleSavedPost } from '@/lib/postNavigation.mjs';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/store/useToast';
import { supabase } from '@/lib/supabase';

const none: string[] = [];
const savedContext = createContext({ ids: none, ready: false, toggle: (_id: string) => {} });

export function SavedPostsProvider({ children }: { children: ReactNode }) {
  const uid = useAuthStore((state) => state.user?.uid);
  const key = uid ? `safe-conn.saved-posts.${uid}` : null;
  const [snapshot, setSnapshot] = useState<{ key: string; ids: string[] }>();
  const current = useRef<typeof snapshot>(undefined);

  useEffect(() => {
    if (!key) return;
    let active = true;
    const read = async () => {
      let ids = none;
      try { ids = parseSavedPosts(localStorage.getItem(key)); } catch { /* Storage can be disabled. */ }
      const { data, error } = await supabase.from('saved_posts').select('post_id').order('created_at', { ascending: false });
      if (!error && data) ids = [...new Set([...data.map(({ post_id }) => post_id), ...ids])];
      if (!active) return;
      current.current = { key, ids };
      setSnapshot(current.current);
    };
    const sync = (event: StorageEvent) => { if (event.key === key || event.key === null) void read(); };
    void read();
    window.addEventListener('storage', sync);
    return () => { active = false; window.removeEventListener('storage', sync); };
  }, [key]);

  const toggle = useCallback((id: string) => {
    if (!key || current.current?.key !== key) return;
    const ids = toggleSavedPost(current.current.ids, id);
    current.current = { key, ids };
    setSnapshot(current.current);
    try {
      localStorage.setItem(key, JSON.stringify(ids));
    } catch {
      toast.error('This browser could not save the change for your next visit.');
    }
    void (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const saved = ids.includes(id);
      const { error } = saved
        ? await supabase.from('saved_posts').upsert({ user_id: user.id, post_id: id }, { onConflict: 'user_id,post_id' })
        : await supabase.from('saved_posts').delete().eq('user_id', user.id).eq('post_id', id);
      if (error) toast.error('Could not sync this bookmark.');
    })();
  }, [key]);

  const mine = snapshot?.key === key ? snapshot : undefined;
  return <savedContext.Provider value={{ ids: mine?.ids ?? none, ready: Boolean(mine), toggle }}>{children}</savedContext.Provider>;
}

export function useSavedPosts() {
  return useContext(savedContext);
}
