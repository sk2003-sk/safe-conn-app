import type { SupabaseClient } from '@supabase/supabase-js';
import { storyMediaPath } from './storyMedia';
import type { Story } from '@/types';

const STORY_COLUMNS = 'id, user_id, file_url, file_type, created_at, author:profiles!stories_user_id_fkey(name)';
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
    fileUrl: `/api/story-media/${row.id}`,
    fileType: row.file_type,
    createdAt: row.created_at,
  };
}

function canRender(story: StoryRow) {
  return storyMediaPath(story.user_id, story.file_url) && (story.file_type === 'image' || story.file_type === 'video');
}

export async function fetchSharedStory(client: SupabaseClient, id: string): Promise<Story | null> {
  const { data, error } = await client.from('stories').select(STORY_COLUMNS)
    .eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  const story = data as unknown as StoryRow | null;
  return story && canRender(story) ? mapStory(story) : null;
}

export async function fetchStories(client: SupabaseClient): Promise<Story[]> {
  const threshold = new Date(Date.now() - DAY_MS).toISOString();
  const { data, error } = await client
    .from('stories')
    .select(STORY_COLUMNS)
    .gte('created_at', threshold)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as StoryRow[])
    .filter(canRender)
    .map(mapStory);
}
