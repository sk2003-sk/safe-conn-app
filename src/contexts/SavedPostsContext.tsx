'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { parseSavedPosts, toggleSavedPost } from '@/lib/postNavigation.mjs';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/store/useToast';
import { supabase } from '@/lib/supabase';

const none: string[] = [];
const defaultCollection = 'Saved';
type SavedEntry = { post_id: string; collection: string };
type SavedContextValue = {
  ids: string[];
  collections: string[];
  collectionFor: (id: string) => string;
  ready: boolean;
  toggle: (id: string) => void;
  createCollection: (name: string) => Promise<void>;
  moveToCollection: (id: string, collection: string) => Promise<void>;
};
const savedContext = createContext<SavedContextValue>({
  ids: none, collections: [defaultCollection], collectionFor: () => defaultCollection,
  ready: false, toggle: () => {}, createCollection: async () => {}, moveToCollection: async () => {},
});

export function SavedPostsProvider({ children }: { children: ReactNode }) {
  const uid = useAuthStore((state) => state.user?.uid);
  const key = uid ? `safe-conn.saved-posts.${uid}` : null;
  const [snapshot, setSnapshot] = useState<{ key: string; entries: SavedEntry[]; collections: string[] }>();
  const current = useRef<typeof snapshot>(undefined);

  useEffect(() => {
    if (!key) return;
    let active = true;
    const read = async () => {
      let legacyIds = none;
      try { legacyIds = parseSavedPosts(localStorage.getItem(key)); } catch { /* Storage can be disabled. */ }
      const [{ data, error }, { data: savedCollections }] = await Promise.all([
        supabase.from('saved_posts').select('post_id,collection').order('created_at', { ascending: false }),
        supabase.from('saved_collections').select('name').order('name'),
      ]);
      const entries: SavedEntry[] = !error && data ? data : [];
      const knownIds = new Set(entries.map(({ post_id }) => post_id));
      for (const post_id of legacyIds) if (!knownIds.has(post_id)) entries.push({ post_id, collection: defaultCollection });
      if (!active) return;
      const collections = [...new Set([defaultCollection, ...(savedCollections ?? []).map(({ name }) => name), ...entries.map(({ collection }) => collection)])];
      current.current = { key, entries, collections };
      setSnapshot(current.current);
    };
    const sync = (event: StorageEvent) => { if (event.key === key || event.key === null) void read(); };
    void read();
    window.addEventListener('storage', sync);
    return () => { active = false; window.removeEventListener('storage', sync); };
  }, [key]);

  const toggle = useCallback((id: string) => {
    if (!key || current.current?.key !== key) return;
    const ids = toggleSavedPost(current.current.entries.map(({ post_id }) => post_id), id);
    const entries = ids.includes(id)
      ? [{ post_id: id, collection: defaultCollection }, ...current.current.entries.filter((entry) => entry.post_id !== id)]
      : current.current.entries.filter((entry) => entry.post_id !== id);
    current.current = { ...current.current, key, entries };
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
        ? await supabase.from('saved_posts').upsert({ user_id: user.id, post_id: id, collection: defaultCollection }, { onConflict: 'user_id,post_id' })
        : await supabase.from('saved_posts').delete().eq('user_id', user.id).eq('post_id', id);
      if (error) toast.error('Could not sync this bookmark.');
    })();
  }, [key]);

  const mine = snapshot?.key === key ? snapshot : undefined;
  const createCollection = useCallback(async (rawName: string) => {
    const name = rawName.trim();
    if (!name || name.toLowerCase() === defaultCollection.toLowerCase() || name.length > 40) throw new Error('Use a unique collection name up to 40 characters.');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !key || current.current?.key !== key) throw new Error('Sign in to create a collection.');
    const { error } = await supabase.from('saved_collections').insert({ user_id: user.id, name });
    if (error) throw new Error(error.code === '23505' ? 'That collection already exists.' : error.message);
    const collections = [...new Set([...current.current.collections, name])];
    current.current = { ...current.current, collections };
    setSnapshot(current.current);
  }, [key]);

  const moveToCollection = useCallback(async (id: string, collection: string) => {
    const prior = current.current;
    if (!key || prior?.key !== key || !prior.entries.some((entry) => entry.post_id === id)) return;
    const entries = prior.entries.map((entry) => entry.post_id === id ? { ...entry, collection } : entry);
    current.current = { ...prior, entries };
    setSnapshot(current.current);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('saved_posts').update({ collection }).eq('user_id', user.id).eq('post_id', id);
    if (error) {
      current.current = prior;
      setSnapshot(prior);
      toast.error('Could not move this bookmark.');
    }
  }, [key]);

  const entries = mine?.entries ?? [];
  return <savedContext.Provider value={{
    ids: entries.map(({ post_id }) => post_id),
    collections: mine?.collections ?? [defaultCollection],
    collectionFor: (id) => entries.find((entry) => entry.post_id === id)?.collection ?? defaultCollection,
    ready: Boolean(mine), toggle, createCollection, moveToCollection,
  }}>{children}</savedContext.Provider>;
}

export function useSavedPosts() {
  return useContext(savedContext);
}
