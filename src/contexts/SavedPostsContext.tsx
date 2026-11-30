'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { parseSavedPosts, toggleSavedPost } from '@/lib/postNavigation.mjs';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/store/useToast';

const none: string[] = [];
const savedContext = createContext({ ids: none, ready: false, toggle: (_id: string) => {} });

export function SavedPostsProvider({ children }: { children: ReactNode }) {
  const uid = useAuthStore((state) => state.user?.uid);
  const key = uid ? `safe-conn.saved-posts.${uid}` : null;
  const [snapshot, setSnapshot] = useState<{ key: string; ids: string[] }>();
  const current = useRef<typeof snapshot>(undefined);

  useEffect(() => {
    if (!key) return;
    const read = () => {
      let ids = none;
      try { ids = parseSavedPosts(localStorage.getItem(key)); } catch { /* Storage can be disabled. */ }
      current.current = { key, ids };
      setSnapshot(current.current);
    };
    const sync = (event: StorageEvent) => { if (event.key === key || event.key === null) read(); };
    read();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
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
  }, [key]);

  const mine = snapshot?.key === key ? snapshot : undefined;
  return <savedContext.Provider value={{ ids: mine?.ids ?? none, ready: Boolean(mine), toggle }}>{children}</savedContext.Provider>;
}

export function useSavedPosts() {
  return useContext(savedContext);
}
