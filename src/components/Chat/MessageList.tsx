'use client';

import { useEffect, useRef, useState, Fragment } from 'react';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import { listenToMessages, messageText } from '@/lib/chatService';
import { clockTime } from '@/lib/storage';
import type { ChatMessage, UserProfile } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { storyReplyBody } from '@/lib/storyTimeline.mjs';
import { StoryReplyPreview } from './StoryReplyPreview';
import { PrivateMediaPreview } from '@/components/media/MediaPreview';

function dayLabel(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function MessageList({
  chatId,
  currentUid,
  otherName,
  otherId,
  memberProfiles = {},
  isGroup = false,
  initialMessages,
}: {
  chatId: string;
  currentUid: string;
  otherName: string;
  otherId?: string;
  memberProfiles?: Record<string, UserProfile | null>;
  isGroup?: boolean;
  initialMessages?: ChatMessage[] | null;
}) {
  const { markRead } = useUnreadActivity();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages ?? []);
  const [error, setError] = useState('');
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => { setHasMounted(true); }, []);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setError('');
    const unsubscribe = listenToMessages(
      chatId,
      (items) => setMessages(items),
      (snapshotError) => setError(snapshotError.message),
      Boolean(initialMessages),
    );
    return () => unsubscribe();
  }, [chatId, initialMessages]);

  useEffect(() => {
    if (!endRef.current) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    endRef.current.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' });
  }, [messages]);

  const latestIncoming = messages.findLast((message) => message.senderId !== currentUid)?.timestamp;
  useEffect(() => {
    if (!latestIncoming) return;
    const read = () => {
      if (document.visibilityState === 'visible') markRead({ chatId, through: latestIncoming });
    };
    read();
    document.addEventListener('visibilitychange', read);
    window.addEventListener('focus', read);
    return () => {
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('focus', read);
    };
  }, [chatId, latestIncoming, markRead]);

  return (
    <div className="messages">
      <div className="messages-inner">
        {error ? (
          <div className="error-banner" role="alert" style={{ margin: '16px 0' }}>
            <Icon name="alert" size={15} />
            <span>{error}</span>
          </div>
        ) : null}

        {!error && messages.length === 0 ? (
          <div className="empty" style={{ padding: '40px 10px' }}>
            <div className="empty-icon">
              <Icon name="chat" size={20} />
            </div>
            <h3>Start the conversation</h3>
            <p>Say hello. Every message is checked by AI before it is delivered.</p>
          </div>
        ) : null}

        {messages.map((message, index) => {
          const own = message.senderId === currentUid;
          const previous = messages[index - 1];
          const label = hasMounted ? dayLabel : (timestamp: string) => timestamp.slice(0, 10);
          const showDay = !previous || label(previous.timestamp) !== label(message.timestamp);
          const storyId = message.aiResponse?.storyId;
          const { text, isStoryReply } = storyReplyBody(messageText(message), storyId);
          const safe = Boolean(message.aiResponse);
          const sender = memberProfiles[message.senderId];

          return (
            <Fragment key={`${message.timestamp}-${index}`}>
              {showDay ? <div className="day-divider" suppressHydrationWarning>{label(message.timestamp)}</div> : null}
              <div className={`msg-row${own ? ' own' : ''}`}>
                {!own ? <Avatar name={sender?.name || otherName} size={26} src={sender?.avatarUrl} /> : null}
                <div className="bubble">
                  {isGroup && !own ? <div className="msg-sender">{sender?.username ? `@${sender.username}` : sender?.name || 'Member'}</div> : null}
                  {message.fileUrl ? (
                    <div className="bubble-media">
                      <PrivateMediaPreview path={message.fileUrl} kind={message.fileType} />
                    </div>
                  ) : null}
                  {isStoryReply ? <StoryReplyPreview key={storyId || 'legacy'} storyId={storyId} authorId={own ? otherId : currentUid} /> : null}
                  {text ? <p>{text}</p> : null}
                  <div className={`msg-meta${safe ? ' safe' : ''}`}>
                    {safe ? <Icon name="shield" size={10} /> : null}
                    <span suppressHydrationWarning>{clockTime(message.timestamp)}</span>
                  </div>
                </div>
              </div>
            </Fragment>
          );
        })}

        <div ref={endRef} />
      </div>
    </div>
  );
}
