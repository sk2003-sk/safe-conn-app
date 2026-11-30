import { supabase, uniqueChannel } from './supabase';
import type { Story, StoryVisibility } from '@/types';

import { STORY_MEDIA_BUCKET } from './storyMedia';
import { uploadFile } from './storage';
import { fetchSharedStory, fetchStories } from './storyQueries';

export function listenToStories(
  onData: (stories: Story[]) => void,
  onError?: (error: Error) => void,
  sharedStoryId?: string,
) {
  let active = true;

  const load = async () => {
    try {
      const [stories, shared] = await Promise.all([
        fetchStories(supabase),
        sharedStoryId ? fetchSharedStory(supabase, sharedStoryId) : null,
      ]);
      if (active) onData(shared ? [shared, ...stories.filter((story) => story.id !== shared.id)] : stories);
    } catch (error) {
      if (active) onError?.(error instanceof Error ? error : new Error('Could not load stories.'));
    }
  };

  void load();

  const channel = uniqueChannel('stories')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'follows' }, load)
    .subscribe((status) => { if (status === 'SUBSCRIBED') void load(); });

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function publishStory(userId: string, file: File, visibility: StoryVisibility) {
  const uploaded = await uploadFile('stories', file);
  const { error } = await supabase.from('stories').insert({
    user_id: userId,
    file_url: uploaded.url,
    file_type: uploaded.type,
    visibility,
  });
  if (error) {
    // A failed response can follow a committed write. Keep media if a story owns it.
    const lookup = await supabase.from('stories').select('id').eq('file_url', uploaded.url).maybeSingle();
    if (lookup.data) return;
    if (!lookup.error) await supabase.storage.from(STORY_MEDIA_BUCKET).remove([uploaded.url]);
    throw new Error(error.message);
  }
}
