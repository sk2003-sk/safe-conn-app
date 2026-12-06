import type { SupabaseClient } from '@supabase/supabase-js';
import type { Note } from '@/types';

interface NoteRow {
  id: string;
  user_id: string;
  text: string;
  created_at: string;
  expires_at: string;
  author: { name: string; username: string | null; avatar_url: string | null } | null;
}

function mapNote(row: NoteRow): Note {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.author?.name,
    username: row.author?.username ?? undefined,
    avatarUrl: row.author?.avatar_url ?? null,
    text: row.text,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

export async function fetchNotes(client: SupabaseClient): Promise<Note[]> {
  const { data, error } = await client.from('notes')
    .select('id,user_id,text,created_at,expires_at,author:profiles!notes_user_id_fkey(name,username,avatar_url)')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as NoteRow[]).map(mapNote);
}
