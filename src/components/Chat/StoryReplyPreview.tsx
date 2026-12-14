'use client';

import { useEffect, useState } from 'react';
import { storyMediaUrl } from '@/lib/storyMedia';
import { supabase } from '@/lib/supabase';
import { STORY_LIFETIME_MS, storyExpiresAt } from '@/lib/storyTimeline.mjs';
import { Icon } from '@/components/ui/Icon';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

type Preview = { url: string; type: string };

export function StoryReplyPreview({ storyId, authorId }: { storyId?: string; authorId?: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(Boolean(storyId && authorId));

  useEffect(() => {
    if (!storyId || !authorId) return;
    let active = true;
    let expiration: ReturnType<typeof setTimeout> | undefined;
    void supabase.from('stories').select('file_type,created_at')
      .eq('id', storyId).eq('user_id', authorId)
      .gt('created_at', new Date(Date.now() - STORY_LIFETIME_MS).toISOString())
      .in('file_type', ['image', 'video']).maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setLoading(false);
        if (!data) return;
        const remaining = storyExpiresAt({ createdAt: data.created_at }) - Date.now();
        if (remaining <= 0) return;
        setPreview({ url: storyMediaUrl(storyId), type: data.file_type });
        expiration = setTimeout(() => setPreview(null), remaining);
      });
    return () => {
      active = false;
      clearTimeout(expiration);
    };
  }, [storyId, authorId]);

  return (
    <div className="chat-story-preview">
      <span><Icon name="image" size={13} /> {preview || loading ? 'Story' : storyId ? 'Story expired or unavailable' : 'Story'}</span>
      {loading ? <LoadingSkeleton kind="media" label="Loading Story preview" className="skeleton-inline" /> : null}
      {preview?.type === 'image' ? <img src={preview.url} alt="Story preview" loading="lazy" /> : null}
      {preview?.type === 'video' ? <video src={preview.url} controls playsInline preload="none" aria-label="Story video" /> : null}
    </div>
  );
}
