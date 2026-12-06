import { supabase, uniqueChannel } from './supabase';
import type { Story, StorySticker } from '@/types';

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
  visibility: 'private' | 'public';
  fileUrl: string;
  fileType: string;
  moderationImages: string[];
  stickers?: StorySticker[];
}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in again to publish.');
  const response = await fetch('/api/publish', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ kind: 'story', visibility: payload.visibility, fileUrl: payload.fileUrl,
      fileType: payload.fileType, moderationImages: payload.moderationImages, stickers: payload.stickers ?? [] }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message || 'Could not publish that story.') as Error & { flagged?: boolean; reasons?: string[] };
    error.flagged = Boolean(data?.flagged);
    error.reasons = Array.isArray(data?.reasons) ? data.reasons : [];
    throw error;
  }
}
