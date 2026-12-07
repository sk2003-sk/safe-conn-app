'use client';

import { useEffect, useRef, useState, Fragment } from 'react';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import { listenToChatReadStates, listenToMessages, markChatDelivered, markChatRead, messageText, type ChatReadState } from '@/lib/chatService';
import { clockTime } from '@/lib/storage';
import type { ChatMessage, ChatReplyQuote, UserProfile } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { storyReplyBody } from '@/lib/storyTimeline.mjs';
import { messageReplyExcerpt } from '@/lib/messageReply.mjs';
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
  onReply,
}: {
  chatId: string;
  currentUid: string;
  otherName: string;
  otherId?: string;
  memberProfiles?: Record<string, UserProfile | null>;
  isGroup?: boolean;
  initialMessages?: ChatMessage[] | null;
  onReply: (message: ChatReplyQuote) => void;
}) {
  const { markRead } = useUnreadActivity();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages ?? []);
  const [error, setError] = useState('');
  const [readStates, setReadStates] = useState<ChatReadState[]>([]);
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

  useEffect(() => listenToChatReadStates(
    chatId,
    setReadStates,
    (readError) => console.error('Could not load chat read receipts', readError),
  ), [chatId]);

  useEffect(() => {
    if (!endRef.current) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    endRef.current.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' });
  }, [messages]);

  const latestIncoming = messages.findLast((message) => message.senderId !== currentUid)?.timestamp;
  useEffect(() => {
    if (!latestIncoming) return;
    void markChatDelivered(chatId, latestIncoming).catch((deliveryError) => {
      console.error('Could not sync message delivery status', deliveryError);
    });
  }, [chatId, latestIncoming]);

  useEffect(() => {
    if (!latestIncoming) return;
    const read = () => {
      if (document.visibilityState === 'visible') {
        markRead({ chatId, through: latestIncoming });
        void markChatRead(chatId, latestIncoming).catch((readError) => {
          console.error('Could not sync chat read status', readError);
        });
      }
    };
    read();
    document.addEventListener('visibilitychange', read);
    window.addEventListener('focus', read);
    return () => {
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('focus', read);
    };
  }, [chatId, latestIncoming, markRead]);

  const latestOwnMessageIndex = messages.findLastIndex((message) => message.senderId === currentUid);
  const loadedMessages = new Set(messages.map((message) => message.id));

  function senderName(id: string) {
    if (id === currentUid) return 'You';
    return memberProfiles[id]?.name || (isGroup ? 'Member' : otherName);
  }

  function goToMessage(id: string) {
    const original = document.getElementById(`message-${id}`);
    if (!original) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    original.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    original.focus({ preventScroll: true });
  }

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
          const reply = message.replyTarget;
          const quote = reply ? <><strong>{senderName(reply.senderId)}</strong><span>{reply.excerpt}</span></> : null;
          const recipients = own && index === latestOwnMessageIndex
            ? readStates.filter((state) => state.user_id !== currentUid)
            : [];
          const readers = recipients.filter((state) => state.last_read_at && state.last_read_at >= message.timestamp);
          const deliveredCount = recipients.filter((state) => state.last_delivered_at && state.last_delivered_at >= message.timestamp).length;

          return (
            <Fragment key={message.id}>
              {showDay ? <div className="day-divider" suppressHydrationWarning>{label(message.timestamp)}</div> : null}
              <div id={`message-${message.id}`} className={`msg-row${own ? ' own' : ''}`} tabIndex={-1}>
                {!own ? <Avatar name={sender?.name || otherName} size={26} src={sender?.avatarUrl} /> : null}
                <div className="bubble">
                  {isGroup && !own ? <div className="msg-sender">{sender?.username ? `@${sender.username}` : sender?.name || 'Member'}</div> : null}
                  {reply && loadedMessages.has(reply.id) ? (
                    <button type="button" className="message-quote" onClick={() => goToMessage(reply.id)}
                      aria-label={`Go to original message from ${senderName(reply.senderId)}: ${reply.excerpt}`}>
                      {quote}
                    </button>
                  ) : message.replyToId ? (
                    <div className="message-quote">{quote ?? <span>Original message unavailable</span>}</div>
                  ) : null}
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
                    {own && index === latestOwnMessageIndex ? readers.length ? (
                      <span className="msg-seen" aria-label={`Seen by ${readers.length} ${readers.length === 1 ? 'member' : 'members'}`}>
                        {readers.length === 1
                          ? `Seen by ${memberProfiles[readers[0].user_id]?.username
                            ? `@${memberProfiles[readers[0].user_id]?.username}`
                            : memberProfiles[readers[0].user_id]?.name || 'member'}`
                          : `Seen by ${readers.length}`}
                      </span>
                    ) : deliveredCount ? (
                      <span className="msg-seen">{isGroup ? `Delivered to ${deliveredCount}` : 'Delivered'}</span>
                    ) : <span className="msg-seen">Sent</span> : null}
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn message-reply-action"
                  title="Reply"
                  aria-label={own ? 'Reply to your message' : `Reply to message from ${senderName(message.senderId)}`}
                  onClick={() => onReply({
                    id: message.id, senderId: message.senderId, excerpt: messageReplyExcerpt(text, message.fileType, isStoryReply),
                  })}
                >
                  <Icon name="reply" size={17} />
                </button>
              </div>
            </Fragment>
          );
        })}

        <div ref={endRef} />
      </div>
    </div>
  );
}
