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
import { MessageEditor } from './MessageEditor';
import { PrivateMediaPreview } from '@/components/media/MediaPreview';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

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
  onForward,
  onUnsend,
  onUnsent,
  unsentIds,
}: {
  chatId: string;
  currentUid: string;
  otherName: string;
  otherId?: string;
  memberProfiles?: Record<string, UserProfile | null>;
  isGroup?: boolean;
  initialMessages?: ChatMessage[] | null;
  onReply: (message: ChatReplyQuote) => void;
  onForward: (message: ChatMessage) => void;
  onUnsend: (id: string) => void;
  onUnsent: (id: string) => void;
  unsentIds: ReadonlySet<string>;
}) {
  const { markRead } = useUnreadActivity();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages ?? []);
  const [loaded, setLoaded] = useState(Boolean(initialMessages));
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [readStates, setReadStates] = useState<ChatReadState[]>([]);
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => { setHasMounted(true); }, []);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setError('');
    const unsubscribe = listenToMessages(
      chatId,
      (items) => {
        setMessages(items);
        setLoaded(true);
      },
      (snapshotError) => setError(snapshotError.message),
      Boolean(initialMessages),
      onUnsent,
    );
    return () => unsubscribe();
  }, [chatId, initialMessages, onUnsent]);

  useEffect(() => listenToChatReadStates(
    chatId,
    setReadStates,
    (readError) => console.error('Could not load chat read receipts', readError),
  ), [chatId]);

  const newestMessageId = messages.at(-1)?.id;
  useEffect(() => {
    if (!endRef.current) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    endRef.current.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' });
  }, [newestMessageId]);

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

  const latestOwnMessageIndex = messages.findLastIndex((message) => (
    message.senderId === currentUid && !message.unsentAt && !unsentIds.has(message.id)
  ));
  const loadedMessages = new Set(messages.map((message) => message.id));
  const activeEdit = editing && !unsentIds.has(editing) ? editing : null;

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

  function finishEditing(id: string) {
    setEditing((current) => current === id ? null : current);
    document.getElementById(`message-${id}`)?.focus({ preventScroll: true });
  }

  function applyEdit(message: ChatMessage, content: string, editedAt: string, expectedEdit: string | null) {
    setMessages((current) => {
      const target = current.find(({ id }) => id === message.id);
      if (!target || (target.editedAt ?? null) !== expectedEdit) return current;
      const { text, isStoryReply } = storyReplyBody(content, target.aiResponse?.storyId, target.forwarded);
      return current.map((item) => {
        if (item.id === target.id) return { ...item, content, editedAt };
        if (item.replyTarget?.id !== target.id) return item;
        return { ...item, replyTarget: { ...item.replyTarget, excerpt: messageReplyExcerpt(text, target.fileType, isStoryReply) } };
      });
    });
    finishEditing(message.id);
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

        {!error && !loaded ? <LoadingSkeleton kind="messages" label="Loading messages" /> : null}

        {!error && loaded && messages.length === 0 ? (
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
          const { text, isStoryReply } = storyReplyBody(messageText(message), storyId, message.forwarded);
          const removed = Boolean(message.unsentAt) || unsentIds.has(message.id);
          const safe = !removed && Boolean(message.aiResponse);
          const sender = memberProfiles[message.senderId];
          const reply = message.replyTarget && !unsentIds.has(message.replyTarget.id) ? message.replyTarget : null;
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
                <div className={`bubble${removed ? ' message-unsent' : ''}`}>
                  {isGroup && !own ? <div className="msg-sender">{sender?.username ? `@${sender.username}` : sender?.name || 'Member'}</div> : null}
                  {removed ? <p>Message unsent</p> : <>
                    {message.forwarded ? <div className="msg-forwarded"><Icon name="forward" size={12} /> Forwarded</div> : null}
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
                    {activeEdit === message.id ? (
                      <MessageEditor chatId={chatId} id={message.id} initialText={text} initialEditedAt={message.editedAt ?? null}
                        onSave={(content, editedAt, expectedEdit) => applyEdit(message, content, editedAt, expectedEdit)}
                        onClose={() => finishEditing(message.id)} />
                    ) : text ? <p>{text}</p> : null}
                  </>}
                  <div className={`msg-meta${safe ? ' safe' : ''}`}>
                    {safe ? <Icon name="shield" size={10} /> : null}
                    <span suppressHydrationWarning>{clockTime(message.timestamp)}</span>
                    {!removed && message.editedAt ? <span>Edited</span> : null}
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
                {!removed ? <div className="message-actions">
                  <button
                    type="button"
                    className="icon-btn message-action"
                    title="Reply"
                    aria-label={own ? 'Reply to your message' : `Reply to message from ${senderName(message.senderId)}`}
                    onClick={() => onReply({
                      id: message.id, senderId: message.senderId, excerpt: messageReplyExcerpt(text, message.fileType, isStoryReply),
                    })}
                  >
                    <Icon name="reply" size={17} />
                  </button>
                  {own && text.trim() && !activeEdit ? (
                    <button type="button" className="icon-btn message-action" title="Edit message" aria-label="Edit your message"
                      onClick={() => setEditing(message.id)}>
                      <Icon name="edit" size={16} />
                    </button>
                  ) : null}
                  {text.trim() || message.fileUrl ? (
                    <button type="button" className="icon-btn message-action" title="Forward message" aria-label="Forward message"
                      onClick={() => onForward(message)}>
                      <Icon name="forward" size={16} />
                    </button>
                  ) : null}
                  {own ? <button type="button" className="icon-btn message-action" title="Unsend message" aria-label="Unsend your message"
                    onClick={() => onUnsend(message.id)}>
                    <Icon name="trash" size={16} />
                  </button> : null}
                </div> : null}
              </div>
            </Fragment>
          );
        })}

        <div ref={endRef} />
      </div>
    </div>
  );
}
