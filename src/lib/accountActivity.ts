import { supabase } from './supabase';

const pending = new Map<string, Promise<void>>();

export async function readAccountActivity(uid: string, field: string) {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user.id === uid ? session.user.user_metadata[field] : undefined;
}

export function saveAccountActivity(uid: string, field: string, merge: (saved: unknown) => unknown) {
  const key = `${uid}:${field}`;
  const task = (pending.get(key) ?? Promise.resolve()).then(async () => {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || user?.id !== uid) return;
    const saved = user.user_metadata[field];
    const next = merge(saved);
    if (JSON.stringify(next) === JSON.stringify(saved)) return;
    await supabase.auth.updateUser({ data: { [field]: next } });
  }).catch(() => {
    // Browser storage still preserves progress when account sync is unavailable.
  });
  pending.set(key, task);
  void task.finally(() => { if (pending.get(key) === task) pending.delete(key); });
}
