'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { groupActiveStories, storyExpiresAt } from '@/lib/storyTimeline.mjs';
import { listenToStories } from '@/lib/storyService';
import { useAuthStore } from '@/store/useAuthStore';
import { useCreateUI } from '@/contexts/CreateContext';
import type { Story, UserProfile } from '@/types';
import { toast } from '@/store/useToast';
import StoryViewer from './StoryViewer';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';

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

export default function StoryCarousel({ initialStories = null, initialUser, initialNow }: {
  initialStories?: Story[] | null;
  initialUser: UserProfile;
  initialNow: number;
}) {
  const currentUser = useAuthStore((state) => state.user);
  const user = currentUser ?? initialUser;
  const { openCreate } = useCreateUI();
  const [stories, setStories] = useState<Story[]>(initialStories ?? []);
  const [loading, setLoading] = useState(initialStories === null);
  const [viewing, setViewing] = useState<{ authorId: string; storyId: string } | null>(null);
  const [now, setNow] = useState(initialNow);
  const closeViewer = useCallback(() => setViewing(null), []);
  const viewKey = user ? `safe-conn.story-views.${user.uid}` : null;
  const [views, setViews] = useState<{ key: string; items: Record<string, number> } | null>(null);

  useEffect(() => {
    setViews(viewKey ? { key: viewKey, items: readViews(viewKey) } : null);
  }, [viewKey]);

  const markViewed = useCallback((story: Story) => {
    if (!viewKey) return;
    const items = { ...readViews(viewKey), [story.id]: storyExpiresAt(story) };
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
        setNow(Date.now());
      },
      (error) => {
        console.error(error);
        toast.error('Could not load stories.');
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const expiration = Math.min(...stories.map(storyExpiresAt).filter((time) => time > now));
    const timer = Number.isFinite(expiration) ? window.setTimeout(refresh, Math.max(0, expiration - Date.now())) : undefined;
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [now, stories]);

  const watched = views?.key === viewKey ? views?.items ?? {} : {};
  const groups = useMemo(() => groupActiveStories(stories, now), [stories, now]);
  const ownerStories = groups.get(user.uid);
  const activeGroup = viewing ? groups.get(viewing.authorId) : undefined;
  const activeIndex = activeGroup?.findIndex(({ id }) => id === viewing?.storyId) ?? -1;
  const selectIndex = useCallback((index: number) => {
    const story = activeGroup?.[index];
    setViewing(story ? { authorId: story.userId, storyId: story.id } : null);
  }, [activeGroup]);

  function openGroup(stories: Story[]) {
    const first = stories.find((story) => !watched[story.id]) ?? stories[0];
    if (first) setViewing({ authorId: first.userId, storyId: first.id });
  }
  const allWatched = (stories: Story[]) => stories.every((story) => Boolean(watched[story.id]));

  return (
    <>
      <div className="story-strip" aria-label="Stories">
        <button
          type="button"
          className="story-item"
          onClick={() => (ownerStories ? openGroup(ownerStories) : openCreate('story'))}
          aria-label={ownerStories ? 'View your story' : 'Add to your story'}
        >
          <span className={`story-ring story-ring-add${ownerStories && allWatched(ownerStories) ? ' story-ring-viewed' : ''}`}>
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
          [...groups].filter(([id]) => id !== user.uid).map(([id, authorStories]) => {
            const story = authorStories[authorStories.length - 1];
            const viewed = allWatched(authorStories);
            return (
              <button
                type="button"
                className="story-item"
                key={id}
                onClick={() => openGroup(authorStories)}
                aria-label={`Open story by ${story.userName || 'Member'}${viewed ? ', viewed' : ''}`}
              >
                <span className={`story-ring${viewed ? ' story-ring-viewed' : ''}`}>
                  <span className="story-ring-inner">
                    {story.fileType === 'image' ? (
                      <img className="story-thumb" src={story.fileUrl} alt="" loading="lazy" />
                    ) : (
                      <span className="story-thumb">
                        <Icon name="video" size={20} />
                      </span>
                    )}
                  </span>
                </span>
                <span className="story-name">{story.userName || 'Member'}</span>
              </button>
            );
          })
        )}
      </div>

      {activeGroup && activeIndex >= 0 ? (
        <StoryViewer
          key={activeGroup[activeIndex].id}
          stories={activeGroup}
          index={activeIndex}
          onIndex={selectIndex}
          onViewed={markViewed}
          onClose={closeViewer}
          viewerId={user.uid}
        />
      ) : null}
    </>
  );
}
