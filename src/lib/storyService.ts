import { supabase, uniqueChannel } from './supabase';
import type { Story } from '@/types';

import { fetchStories } from './storyQueries';

export function listenToStories(
  onData: (stories: Story[]) => void,
  onError?: (error: Error) => void,
  storyId?: string,
) {
  let active = true;

  const load = async () => {
    try {
      const stories = await fetchStories(supabase, storyId);
      if (active) onData(stories);
    } catch (error) {
      if (active) onError?.(error instanceof Error ? error : new Error('Could not load stories.'));
    }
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
  visibility: 'private' | 'public';
  fileUrl: string;
  fileType: string;
}) {
  const { error } = await supabase.from('stories').insert({
    user_id: payload.userId,
    file_url: payload.fileUrl,
    visibility: payload.visibility,
    file_type: payload.fileType,
  });
  if (error) throw new Error(error.message);
}
