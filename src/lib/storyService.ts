import { supabase, uniqueChannel } from './supabase';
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

export function listenToStories(
  onData: (stories: Story[]) => void,
  onError?: (error: Error) => void,
) {
  let active = true;

  const load = async () => {
    const threshold = new Date(Date.now() - DAY_MS).toISOString();
    const { data, error } = await supabase
      .from('stories')
      .select('id, user_id, file_url, file_type, created_at, author:profiles!stories_user_id_fkey(name)')
      .gte('created_at', threshold)
      .order('created_at', { ascending: false })
      .limit(100);
    if (!active) return;
    if (error) {
      onError?.(new Error(error.message));
      return;
    }
    onData(
      ((data ?? []) as unknown as StoryRow[])
        .filter((story) => story.file_type === 'image' || story.file_type === 'video')
        .map(mapStory),
    );
  };

  void load();

  const channel = uniqueChannel('stories')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, load)
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function createStory(payload: {
  userId: string;
  userName: string;
  fileUrl: string;
  fileType: string;
}) {
  const { error } = await supabase.from('stories').insert({
    user_id: payload.userId,
    file_url: payload.fileUrl,
    file_type: payload.fileType,
  });
  if (error) throw new Error(error.message);
}
