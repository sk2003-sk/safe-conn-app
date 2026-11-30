'use client';

import { useEffect, useRef, useState, Fragment } from 'react';
import { listenToMessages, messageText } from '@/lib/chatService';
import { clockTime } from '@/lib/storage';
import { useAuthStore } from '@/store/useAuthStore';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import type { ChatMessage } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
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
}: {
  chatId: string;
  currentUid: string;
  otherName: string;
}) {
  const reduceMotion = useAuthStore((state) => state.user?.reduceMotion);
  const { markRead } = useUnreadActivity();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages([]);
    setError('');
    const unsubscribe = listenToMessages(
      chatId,
      (items) => setMessages(items),
      (snapshotError) => setError(snapshotError.message),
    );
    return () => unsubscribe();
  }, [chatId]);

  useEffect(() => {
    if (!endRef.current) return;
    const reduced = reduceMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    endRef.current.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' });
  }, [messages, reduceMotion]);

  const latestIncoming = messages.findLast((message) => message.senderId !== currentUid)?.timestamp;
  useEffect(() => {
    if (!latestIncoming) return;
    const read = () => {
      if (document.visibilityState === 'visible') {
        void markRead({ chatId, through: latestIncoming }).catch(console.error);
      }
    };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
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
          const showDay = !previous || dayLabel(previous.timestamp) !== dayLabel(message.timestamp);
          const text = messageText(message);
          const safe = Boolean(message.aiResponse);

          return (
            <Fragment key={`${message.timestamp}-${index}`}>
              {showDay ? <div className="day-divider">{dayLabel(message.timestamp)}</div> : null}
              <div className={`msg-row${own ? ' own' : ''}`}>
                {!own ? <Avatar name={otherName} size={26} /> : null}
                <div className="bubble">
                  {message.fileUrl ? (
                    <div className="bubble-media">
                      <PrivateMediaPreview path={message.fileUrl} kind={message.fileType} />
                    </div>
                  ) : null}
                  {text ? <p>{text}</p> : null}
                  <div className={`msg-meta${safe ? ' safe' : ''}`}>
                    {safe ? <Icon name="shield" size={10} /> : null}
                    <span>{clockTime(message.timestamp)}</span>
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
