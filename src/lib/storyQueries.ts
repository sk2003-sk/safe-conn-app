import type { SupabaseClient } from '@supabase/supabase-js';
import type { Story } from '@/types';

const DAY_MS = 24 * 60 * 60 * 1000;

interface StoryRow {
  id: string;
  user_id: string;
  file_url: string;
  file_type: string;
  created_at: string;
  author: { name: string } | null;
}

function mapStory(row: StoryRow): Story {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.author?.name,
    fileUrl: row.file_url,
    fileType: row.file_type,
    createdAt: row.created_at,
  };
}

export async function fetchStories(client: SupabaseClient): Promise<Story[]> {
  const threshold = new Date(Date.now() - DAY_MS).toISOString();
  const { data, error } = await client
    .from('stories')
    .select('id, user_id, file_url, file_type, created_at, author:profiles!stories_user_id_fkey(name)')
    .gte('created_at', threshold)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as StoryRow[])
    .filter((story) => story.file_type === 'image' || story.file_type === 'video')
    .map(mapStory);
}
