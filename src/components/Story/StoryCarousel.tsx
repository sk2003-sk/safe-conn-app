'use client';

import { useEffect, useState } from 'react';
import { listenToStories } from '@/lib/storyService';
import { useAuthStore } from '@/store/useAuthStore';
import { useCreateUI } from '@/contexts/CreateContext';
import type { Story } from '@/types';
import { toast } from '@/store/useToast';
import StoryViewer from './StoryViewer';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';

export default function StoryCarousel({ initialStories = null }: { initialStories?: Story[] | null }) {
  const user = useAuthStore((state) => state.user);
  const { openCreate } = useCreateUI();
  const [stories, setStories] = useState<Story[]>(initialStories ?? []);
  const [loading, setLoading] = useState(initialStories === null);
  const [viewing, setViewing] = useState<number | null>(null);

  useEffect(() => {
    const unsubscribe = listenToStories(
      (items) => {
        setStories(items);
        setLoading(false);
        setViewing((current) => (current !== null && current >= items.length ? null : current));
      },
      (error) => {
        console.error(error);
        toast.error('Could not load stories.');
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, []);

  const ownIndex = user ? stories.findIndex((story) => story.userId === user.uid) : -1;

  return (
    <>
      <div className="story-strip" aria-label="Stories">
        <button
          type="button"
          className="story-item"
          onClick={() => (ownIndex >= 0 ? setViewing(ownIndex) : openCreate('story'))}
          aria-label={ownIndex >= 0 ? 'View your story' : 'Add to your story'}
        >
          <span className="story-ring story-ring-add">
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
          stories.map((story, index) => (
            <button
              type="button"
              className="story-item"
              key={story.id}
              onClick={() => setViewing(index)}
              aria-label={`Open story by ${story.userName || 'Member'}`}
            >
              <span className="story-ring">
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

      {viewing !== null ? (
        <StoryViewer
          stories={stories}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
        />
      ) : null}
    </>
  );
}
