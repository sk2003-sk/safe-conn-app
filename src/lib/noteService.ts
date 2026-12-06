import type { Note } from '@/types';
import { supabase, uniqueChannel } from './supabase';
import { fetchNotes } from './noteQueries';

export function listenToNotes(onData: (notes: Note[]) => void, onError?: (error: Error) => void) {
  let active = true;
  let expiryTimer: number | undefined;
  const load = () => void fetchNotes(supabase).then((notes) => {
    if (!active) return;
    onData(notes);
    window.clearTimeout(expiryTimer);
    const nextExpiry = Math.min(...notes.map((note) => new Date(note.expiresAt).getTime()));
    if (Number.isFinite(nextExpiry)) expiryTimer = window.setTimeout(load, Math.max(0, nextExpiry - Date.now() + 100));
  }).catch((error) => {
    if (active) onError?.(error instanceof Error ? error : new Error('Could not load notes.'));
  });
  void load();
  const channel = uniqueChannel('notes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'follows' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'user_blocks' }, load)
    .subscribe();
  return () => {
    active = false;
    window.clearTimeout(expiryTimer);
    void supabase.removeChannel(channel);
  };
}

export function refreshNotes() {
  return fetchNotes(supabase);
}

export async function publishNote(text: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in again to publish.');
  const response = await fetch('/api/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ kind: 'note', text }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message || 'Could not publish your note.') as Error & { flagged?: boolean; reasons?: string[] };
    error.flagged = Boolean(data?.flagged);
    error.reasons = Array.isArray(data?.reasons) ? data.reasons : [];
    throw error;
  }
}

export async function deleteNote(noteId: string) {
  const { error } = await supabase.from('notes').delete().eq('id', noteId);
  if (error) throw new Error(error.message);
}
