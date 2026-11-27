'use client';

import { useEffect } from 'react';
import type { Story } from '@/types';
import { relativeTime } from '@/lib/storage';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';

export default function StoryViewer({
  stories,
  index,
  onIndex,
  onClose,
}: {
  stories: Story[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const story = stories[index];

  useEffect(() => {
    if (!story) return;
    const timer = setTimeout(() => {
      if (index + 1 >= stories.length) onClose();
      else onIndex(index + 1);
    }, story.fileType === 'video' ? 15000 : 6000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') {
        if (index + 1 >= stories.length) onClose();
        else onIndex(index + 1);
      }
      if (event.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [index, stories.length, story, onClose, onIndex]);

  if (!story) return null;

  const next = () => {
    if (index + 1 >= stories.length) onClose();
    else onIndex(index + 1);
  };

  const previous = () => {
    if (index === 0) return;
    onIndex(index - 1);
  };

  return (
    <div
      className="story-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={`Story by ${story.userName || 'Member'}`}
      onClick={onClose}
    >
      <div className="story-stage" onClick={(event) => event.stopPropagation()}>
        <div className="story-bars">
          {stories.map((item, barIndex) => (
            <div className="story-bar" key={item.id}>
              <span className={barIndex < index ? 'done' : barIndex === index ? 'running' : ''} />
            </div>
          ))}
        </div>

        <div
          className="story-stage-head"
          style={{ top: 20 }}
        >
          <Avatar name={story.userName || 'Member'} size={30} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 650 }}>{story.userName || 'Member'}</div>
            <div style={{ fontSize: 11, opacity: 0.8 }}>{relativeTime(story.createdAt)}</div>
          </div>
        </div>

        <div className="story-stage-body">
          <button type="button" className="story-nav" onClick={previous} aria-label="Previous story" />
          {story.fileType === 'video' ? (
            <video
              key={story.id}
              className="story-stage-media"
              src={story.fileUrl}
              autoPlay
              muted
              playsInline
              onEnded={next}
            />
          ) : (
            <img key={story.id} className="story-stage-media" src={story.fileUrl} alt="Story" />
          )}
          <button type="button" className="story-nav" onClick={next} aria-label="Next story" />
        </div>

        <button type="button" className="story-close" onClick={onClose} aria-label="Close stories">
          <Icon name="x" size={16} />
        </button>
      </div>
    </div>
  );
}
