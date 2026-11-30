'use client';

import { useEffect, useState } from 'react';
import { sharedStoryPath } from '@/lib/storyMedia';
import type { Story } from '@/types';
import { relativeTime } from '@/lib/storage';
import { toast } from '@/store/useToast';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';

export default function StoryViewer({
  stories,
  index,
  onIndex,
  onClose,
  onViewed,
}: {
  stories: Story[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  onViewed: (story: Story) => void;
}) {
  const story = stories[index];
  const [shareLink, setShareLink] = useState('');

  useEffect(() => {
    if (!story) return;
    const timer = shareLink || story.fileType === 'video' ? undefined : setTimeout(() => {
      if (index + 1 >= stories.length) onClose();
      else onIndex(index + 1);
    }, 6000);
    const onKey = (event: KeyboardEvent) => {
      if (shareLink) {
        if (event.key === 'Escape') setShareLink('');
        return;
      }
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
  }, [index, stories.length, story, onClose, onIndex, shareLink]);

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

        <div className={`story-stage-body${story.fileType === 'video' ? ' story-stage-video' : ''}`}>
          <button type="button" className="story-nav story-nav-previous" onClick={previous} aria-label="Previous story" />
          {story.fileType === 'video' ? (
            <video
              key={story.id}
              className="story-stage-media"
              src={story.fileUrl}
              autoPlay
              muted
              playsInline
              controls
              onPlaying={() => onViewed(story)}
              onEnded={() => { if (!shareLink) next(); }}
              onError={() => { onClose(); toast.error('This video story could not be played.'); }}
            />
          ) : (
            <img key={story.id} className="story-stage-media" src={story.fileUrl} alt="Story" onLoad={() => onViewed(story)} />
          )}
          <button type="button" className="story-nav story-nav-next" onClick={next} aria-label="Next story" />
        </div>

        <button type="button" className="btn btn-ghost story-share" onClick={() => {
          setShareLink(new URL(sharedStoryPath(story.id), window.location.origin).href);
        }}>Share</button>

        {shareLink ? (
          <div className="story-share-panel" role="group" aria-label="Share story link">
            <p>Share this link. Viewers still need permission to open the story.</p>
            <input className="input" aria-label="Story link" value={shareLink} readOnly onFocus={(event) => event.target.select()} />
            <div className="story-share-actions">
              <a className="btn btn-ghost" target="_blank" rel="noopener noreferrer"
                href={`https://wa.me/?text=${encodeURIComponent(shareLink)}`}>WhatsApp</a>
              <button type="button" className="btn btn-ghost" onClick={async () => {
                try {
                  if (navigator.share) await navigator.share({ title: 'Safe Conn story', url: shareLink });
                  else {
                    await navigator.clipboard.writeText(shareLink);
                    toast.success('Story link copied. Paste it into the app you want to share to.');
                  }
                } catch (error) {
                  if (!(error instanceof DOMException && error.name === 'AbortError')) {
                    toast.error('Select and copy the link to share it.');
                  }
                }
              }}>More apps</button>
              <button type="button" className="btn btn-ghost" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareLink);
                  toast.success('Story link copied.');
                } catch {
                  toast.error('Select and copy the link to share it.');
                }
              }}>Copy link</button>
              <button type="button" className="btn btn-ghost" onClick={() => setShareLink('')}>Done</button>
            </div>
          </div>
        ) : null}

        <button type="button" className="story-close" onClick={onClose} aria-label="Close stories">
          <Icon name="x" size={16} />
        </button>
      </div>
    </div>
  );
}
