'use client';

import { useEffect, useState } from 'react';
import type { Story } from '@/types';
import { createChat, sendMessage } from '@/lib/chatService';
import { moderateContent } from '@/lib/moderation';
import { storyExpiresAt } from '@/lib/storyTimeline.mjs';
import { relativeTime } from '@/lib/storage';
import { toast } from '@/store/useToast';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import StoryPoll from './StoryPoll';

export default function StoryViewer({
  stories,
  index,
  onIndex,
  onClose,
  onViewed,
  viewerId,
}: {
  stories: Story[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  onViewed: (story: Story) => void;
  viewerId: string;
}) {
  const story = stories[index];
  const [replyOpen, setReplyOpen] = useState(false);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [pollInteractingStoryId, setPollInteractingStoryId] = useState<string | null>(null);
  const pollInteracting = pollInteractingStoryId === story?.id;

  useEffect(() => {
    if (!story) return;
    const timer = replyOpen || pollInteracting || story.fileType === 'video' ? undefined : setTimeout(() => {
      if (index + 1 >= stories.length) onClose();
      else onIndex(index + 1);
    }, 6000);
    const onKey = (event: KeyboardEvent) => {
      if (replyOpen) {
        if (event.key === 'Escape' && !sending) setReplyOpen(false);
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
  }, [index, stories.length, story, onClose, onIndex, replyOpen, sending, pollInteracting]);

  if (!story) return null;

  const next = () => {
    if (index + 1 >= stories.length) onClose();
    else onIndex(index + 1);
  };

  const previous = () => {
    if (index === 0) return;
    onIndex(index - 1);
  };

  async function shareStory() {
    if (!story || storyExpiresAt(story) <= Date.now()) return;
    const url = new URL(`/stories/${encodeURIComponent(story.id)}`, window.location.origin).href;
    try {
      if (typeof navigator.share === 'function') await navigator.share({ title: 'Safe Conn story', url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Story link copied.');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      toast.error('Could not share this story.');
    }
  }

  async function sendReply() {
    if (!story || story.userId === viewerId || !reply.trim() || sending) return;
    setSending(true);
    setReplyError('');
    try {
      const text = reply.trim();
      if (storyExpiresAt(story) <= Date.now()) throw new Error('This story has expired.');
      const verdict = await moderateContent({ text });
      if (verdict.flagged) throw new Error('Please edit your reply to meet the community guidelines.');
      if (storyExpiresAt(story) <= Date.now()) throw new Error('This story has expired.');
      const chat = await createChat(viewerId, story.userId);
      if (storyExpiresAt(story) <= Date.now()) throw new Error('This story has expired.');
      await sendMessage(chat, viewerId, { text, aiResponse: { ...verdict, storyId: story.id } });
      setReply('');
      setReplyOpen(false);
      toast.success('Reply sent in Messages.');
    } catch (error) {
      setReplyError(error instanceof Error ? error.message : 'Could not send your reply.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="story-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={`Story by ${story.userName || 'Member'}`}
      onClick={() => { if (!sending) onClose(); }}
    >
      <div className="story-stage" onClick={(event) => event.stopPropagation()}>
        <div className="story-bars">
          {stories.map((item, barIndex) => (
            <div className="story-bar" key={item.id}>
              <span className={barIndex < index ? 'done' : barIndex === index && !replyOpen ? 'running' : ''} />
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
          <button type="button" className="story-nav story-nav-previous" onClick={previous} disabled={replyOpen} aria-label="Previous story" />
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
              onEnded={() => { if (!replyOpen) next(); }}
              onError={() => { onClose(); toast.error('This video story could not be played.'); }}
            />
          ) : (
            <img key={story.id} className="story-stage-media" src={story.fileUrl} alt="Story" onLoad={() => onViewed(story)} />
          )}
          {story.stickers?.map((sticker, stickerIndex) => sticker.type === 'poll' ? (
            <StoryPoll key={`${story.id}-poll-${stickerIndex}`} storyId={story.id} stickerIndex={stickerIndex}
              sticker={sticker} isOwner={story.userId === viewerId} onInteract={() => setPollInteractingStoryId(story.id)} />
          ) : sticker.type === 'location' ? (
            <span key={`${story.id}-place-${stickerIndex}`} className="story-location-sticker story-viewer-location"
              style={{ left: `${sticker.x}%`, top: `${sticker.y}%` }}><Icon name="pin" size={15} />{sticker.location}</span>
          ) : sticker.type === 'music' ? (
            <span key={`${story.id}-music-${stickerIndex}`} className="story-music-sticker story-viewer-music"
              style={{ left: `${sticker.x}%`, top: `${sticker.y}%` }}><Icon name="audio" size={16} />
              <span><strong>{sticker.title}</strong><small>{sticker.artist}</small></span>
            </span>
          ) : (
            <span key={`${story.id}-sticker-${stickerIndex}`} className="story-text-sticker story-viewer-sticker"
              style={{ left: `${sticker.x}%`, top: `${sticker.y}%` }}>{sticker.text}</span>
          ))}
          <button type="button" className="story-nav story-nav-next" onClick={next} disabled={replyOpen} aria-label="Next story" />
        </div>

        {story.userId !== viewerId ? (
          <div className="story-reply">
            {replyOpen ? (
              <form onSubmit={(event) => { event.preventDefault(); void sendReply(); }}>
                <input className="input" aria-label="Private story reply" placeholder="Send a private reply…"
                  autoFocus value={reply} maxLength={2000} disabled={sending}
                  onChange={(event) => setReply(event.target.value)} />
                <button type="submit" className="btn btn-primary" disabled={sending || !reply.trim()}>
                  {sending ? 'Sending…' : 'Send'}
                </button>
                <button type="button" className="btn btn-ghost" disabled={sending} onClick={() => setReplyOpen(false)}>
                  Cancel
                </button>
                {replyError ? <p role="alert">{replyError}</p> : null}
              </form>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={() => setReplyOpen(true)}>
                <Icon name="comment" size={16} /> Reply
              </button>
            )}
          </div>
        ) : null}

        <button type="button" className="story-share" disabled={sending} onClick={() => void shareStory()} aria-label="Share story">
          <Icon name="share" size={16} />
        </button>
        <button type="button" className="story-close" disabled={sending} onClick={onClose} aria-label="Close stories">
          <Icon name="x" size={16} />
        </button>
      </div>
    </div>
  );
}
