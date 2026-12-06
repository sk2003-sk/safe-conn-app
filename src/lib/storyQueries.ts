import type { SupabaseClient } from '@supabase/supabase-js';
import type { Story, StoryHighlight, StorySticker } from '@/types';
import { storyMediaUrl } from './storyMedia';

import { STORY_LIFETIME_MS } from './storyTimeline.mjs';

interface StoryRow {
  id: string;
  user_id: string;
  file_url: string;
  file_type: string;
  created_at: string;
  stickers?: StorySticker[] | null;
  author: { name: string } | null;
}

function mapStory(row: StoryRow): Story {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.author?.name,
    fileUrl: storyMediaUrl(row.id, row.file_url),
    fileType: row.file_type,
    createdAt: row.created_at,
    stickers: Array.isArray(row.stickers) ? row.stickers : [],
  };
}

export async function fetchStories(client: SupabaseClient, storyId?: string): Promise<Story[]> {
  const threshold = new Date(Date.now() - STORY_LIFETIME_MS).toISOString();
  const query = client
    .from('stories')
    .select('id, user_id, file_url, file_type, created_at, stickers, author:profiles!stories_user_id_fkey(name)')
    .gt('created_at', threshold)
    .in('file_type', ['image', 'video'])
    .order('created_at', { ascending: false })
    .limit(storyId ? 1 : 100);
  const { data, error } = await (storyId ? query.eq('id', storyId) : query);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as StoryRow[])
    .filter((story) => story.file_type === 'image' || story.file_type === 'video')
    .map(mapStory);
}

export async function fetchStoryHistory(client: SupabaseClient, userId: string, offset: number, limit: number) {
  const { data, error } = await client.from('stories')
    .select('id,user_id,file_url,file_type,created_at,stickers')
    .eq('user_id', userId)
    .in('file_type', ['image', 'video'])
    .order('created_at', { ascending: false }).order('id')
    .range(offset, offset + limit);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as StoryRow[];
  return { stories: rows.slice(0, limit).map(mapStory), hasMore: rows.length > limit };
}

export async function fetchStoryHighlights(client: SupabaseClient, userId: string): Promise<StoryHighlight[]> {
  const { data, error } = await client.from('story_highlights').select('id,title,story_ids')
    .eq('user_id', userId).order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { id: string; title: string; story_ids: string[] }[];
  const allIds = [...new Set(rows.flatMap(({ story_ids }) => story_ids))];
  if (!allIds.length) return [];
  const { data: storyData, error: storyError } = await client.from('stories')
    .select('id,user_id,file_url,file_type,created_at,stickers').in('id', allIds);
  if (storyError) throw new Error(storyError.message);
  const byId = new Map(((storyData ?? []) as unknown as StoryRow[]).map((row) => [row.id, mapStory(row)]));
  return rows.map(({ id, title, story_ids }) => ({ id, title, stories: story_ids.map((storyId) => byId.get(storyId)).filter((story): story is Story => Boolean(story)) }))
    .filter(({ stories }) => stories.length > 0);
}
