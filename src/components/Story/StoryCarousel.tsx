'use client';

import { useCallback, useEffect, useState } from 'react';
import { listenToStories } from '@/lib/storyService';
import { useAuthStore } from '@/store/useAuthStore';
import { useCreateUI } from '@/contexts/CreateContext';
import type { Story } from '@/types';
import { toast } from '@/store/useToast';
import StoryViewer from './StoryViewer';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';

const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;

function readViews(key: string): Record<string, number> {
  try {
    const views: unknown = JSON.parse(localStorage.getItem(key) || '{}');
    if (!views || typeof views !== 'object' || Array.isArray(views)) return {};
    return Object.fromEntries(Object.entries(views).filter(([, expiration]) => (
      typeof expiration === 'number' && expiration > Date.now()
    )));
  } catch {
    return {};
  }
}

export default function StoryCarousel({ initialStories = null, sharedStoryId }: { initialStories?: Story[] | null; sharedStoryId?: string }) {
  const user = useAuthStore((state) => state.user);
  const { openCreate } = useCreateUI();
  const [stories, setStories] = useState<Story[]>(initialStories ?? []);
  const [loading, setLoading] = useState(initialStories === null);
  const [viewingId, setViewingId] = useState<string | null>(sharedStoryId ?? null);
  const closeViewer = useCallback(() => setViewingId(null), []);
  const viewKey = user ? `safe-conn.story-views.${user.uid}` : null;
  const [views, setViews] = useState<{ key: string; items: Record<string, number> } | null>(null);

  useEffect(() => {
    setViews(viewKey ? { key: viewKey, items: readViews(viewKey) } : null);
  }, [viewKey]);

  const markViewed = useCallback((story: Story) => {
    if (!viewKey) return;
    const items = { ...readViews(viewKey), [story.id]: Date.parse(story.createdAt) + STORY_LIFETIME_MS };
    setViews({ key: viewKey, items });
    try {
      localStorage.setItem(viewKey, JSON.stringify(items));
    } catch {
      // The current view still shows as watched when browser storage is unavailable.
    }
  }, [viewKey]);

  useEffect(() => {
    const unsubscribe = listenToStories(
      (items) => {
        setStories(items);
        setLoading(false);
      },
      (error) => {
        console.error(error);
        toast.error('Could not load stories.');
        setLoading(false);
      },
      sharedStoryId,
    );
    return () => unsubscribe();
  }, [sharedStoryId]);

  const selectViewerIndex = useCallback((index: number) => setViewingId(stories[index]?.id ?? null), [stories]);
  const viewing = stories.findIndex((story) => story.id === viewingId);
  const watched = views?.key === viewKey ? views?.items ?? {} : {};
  const ownIndex = user ? stories.findIndex((story) => story.userId === user.uid) : -1;

  return (
    <>
      <div className="story-strip" aria-label="Stories">
        <button
          type="button"
          className="story-item"
          onClick={() => (ownIndex >= 0 ? setViewingId(stories[ownIndex].id) : openCreate('story'))}
          aria-label={ownIndex >= 0 ? 'View your story' : 'Add to your story'}
        >
          <span className={`story-ring story-ring-add${ownIndex >= 0 && watched[stories[ownIndex].id] ? ' story-ring-viewed' : ''}`}>
            <span className="story-ring-inner">
              <Avatar name={user?.name || 'You'} size={56} />
              <span className="story-add-badge">
                <Icon name="plus" size={12} />
              </span>
            </span>
          </span>
          <span className="story-name">Your story</span>
        </button>

        {loading ? (
          <span className="story-loading">
            <span className="spinner dark" />
          </span>
        ) : (
          stories.map((story) => (
            <button
              type="button"
              className="story-item"
              key={story.id}
              onClick={() => setViewingId(story.id)}
              aria-label={`Open story by ${story.userName || 'Member'}${watched[story.id] ? ', viewed' : ''}`}
            >
              <span className={`story-ring${watched[story.id] ? ' story-ring-viewed' : ''}`}>
                <span className="story-ring-inner">
                  {story.fileType === 'image' ? (
                    <img className="story-thumb" src={story.fileUrl} alt="" />
                  ) : (
                    <span className="story-thumb">
                      <Icon name="video" size={20} />
                    </span>
                  )}
                </span>
              </span>
              <span className="story-name">{story.userName || 'Member'}</span>
            </button>
          ))
        )}
      </div>

      {viewing >= 0 ? (
        <StoryViewer
          key={stories[viewing].id}
          stories={stories}
          index={viewing}
          onIndex={selectViewerIndex}
          onViewed={markViewed}
          onClose={closeViewer}
        />
      ) : null}
    </>
  );
}
