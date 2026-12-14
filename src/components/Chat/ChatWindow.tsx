'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { useChatUI } from '@/contexts/ChatContext';
import { listenToChat } from '@/lib/chatService';
import { getUser } from '@/lib/userService';
import type { Chat, ChatMessage, ChatReplyQuote, UserProfile } from '@/types';
import MessageList from './MessageList';
import MessageInput from './MessageInput';
import { MessageSearch } from './MessageSearch';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { type useChats } from '@/hooks/useChats';
import { ForwardMessageDialog } from './ForwardMessageDialog';
import { UnsendMessageDialog } from './UnsendMessageDialog';
import { GroupDetailsDialog } from './GroupDetailsDialog';
import { groupPhotoUrl } from '@/lib/groupPhoto';

export default function ChatWindow({ chatId, initialChat, initialMessages, viewerId, conversations }: {
  chatId: string;
  initialChat?: Chat | null;
  initialMessages?: ChatMessage[] | null;
  viewerId?: string;
  conversations: ReturnType<typeof useChats>;
}) {
  const userId = useAuthStore((state) => state.user?.uid) ?? viewerId;
  const router = useRouter();
  const { closeChat } = useChatUI();
  const [chat, setChat] = useState<Chat | null>(initialChat ?? null);
  const [accessChecked, setAccessChecked] = useState(Boolean(initialChat));
  const [memberProfiles, setMemberProfiles] = useState<Record<string, UserProfile | null>>({});
  const [error, setError] = useState('');
  const [replyDraft, setReplyDraft] = useState<ChatReplyQuote | null>(null);
  const [forwarding, setForwarding] = useState<ChatMessage | null>(null);
  const [unsendTarget, setUnsendTarget] = useState<string | null>(null);
  const [unsentIds, setUnsentIds] = useState<ReadonlySet<string>>(() => new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [groupDetailsOpen, setGroupDetailsOpen] = useState(false);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const groupToggle = useRef<HTMLButtonElement>(null);

  const handleUnsent = useCallback((id: string) => {
    setUnsentIds((current) => current.has(id) ? current : new Set([...current, id]));
    setReplyDraft((current) => current?.id === id ? null : current);
    setForwarding((current) => current?.id === id ? null : current);
  }, []);

  function closeSearch() {
    setSearchOpen(false);
    searchToggle.current?.focus();
  }

  useEffect(() => {
    if (!userId) return;
    setError('');

    const unsubscribe = listenToChat(
      chatId,
      (data) => {
        setChat(data);
        setAccessChecked(true);
        setError('');
        if (!data) {
          setGroupDetailsOpen(false);
          setReplyDraft(null);
          setForwarding(null);
          setUnsendTarget(null);
          setSearchOpen(false);
        }
      },
      (snapshotError) => setError(snapshotError.message),
    );

    return () => unsubscribe();
  }, [chatId, userId]);

  const memberKey = chat?.participants.filter((id) => id !== userId).join(',') ?? '';
  useEffect(() => {
    if (!memberKey) {
      setMemberProfiles({});
      return;
    }
    let active = true;
    void Promise.all(memberKey.split(',').map(async (id) => [id, await getUser(id)] as const))
      .then((entries) => { if (active) setMemberProfiles(Object.fromEntries(entries)); })
      .catch((profileError) => console.error('Could not load chat participants', profileError));
    return () => { active = false; };
  }, [memberKey]);

  if (!userId || (!chat && !accessChecked && !error)) {
    return <div className="chat-window"><LoadingSkeleton kind="messages" label="Opening conversation" /></div>;
  }

  if (error) {
    return (
      <div className="chat-window">
        <div className="empty" style={{ margin: 'auto' }}>
          <div className="empty-icon">
            <Icon name="alert" size={20} />
          </div>
          <h3>This chat is unavailable</h3>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  if (!chat) {
    return (
      <div className="chat-window">
        <div className="empty" style={{ margin: 'auto' }}>
          <h3>This chat is unavailable</h3>
          <Link href="/chat" className="btn btn-ghost">Back to messages</Link>
        </div>
      </div>
    );
  }

  const isGroup = chat.chatType === 'group';
  const otherId = chat.participants.find((id) => id !== userId);
  const other = otherId ? memberProfiles[otherId] : null;
  const name = isGroup ? chat.title || 'Group chat' : other?.name || 'Member';
  const memberNames = chat.participants
    .filter((participant) => participant !== userId)
    .map((participant) => memberProfiles[participant]?.name)
    .filter(Boolean)
    .join(', ');
  const replySender = replyDraft?.senderId === userId ? 'yourself'
    : replyDraft && (memberProfiles[replyDraft.senderId]?.name || (isGroup ? 'a member' : name));

  return (
    <section className="chat-window" aria-label={`${isGroup ? 'Group chat' : 'Chat with'} ${name}`}>
      <header className="chat-head">
        <button
          type="button"
          className="icon-btn mobile-only"
          onClick={() => {
            closeChat();
            router.push('/chat');
          }}
          aria-label="Back to chats"
        >
          <Icon name="arrow-left" size={18} />
        </button>
        <Avatar name={name} size={36} src={isGroup ? groupPhotoUrl(chat) : other?.avatarUrl} />
        <div style={{ minWidth: 0 }}>
          <div className="chat-title">
            {!isGroup && other?.username ? <Link href={`/profile/${other.username}`}>@{other.username}</Link> : name}
          </div>
          <div className="chat-sub">
            <Icon name="mail" size={11} />
            {isGroup ? `${chat.participants.length} members${memberNames ? ` · ${memberNames}` : ''}` : other?.name || other?.email || other?.phoneNumber || 'Verified member'}
          </div>
        </div>
        <span className="shield-pill" title="Messages are screened by AI before they are delivered">
          <Icon name="shield" size={13} />
          AI protected
        </span>
        <button ref={searchToggle} type="button" className="icon-btn chat-search-toggle"
          aria-expanded={searchOpen} aria-controls={searchOpen ? 'chat-message-search' : undefined}
          aria-label={searchOpen ? 'Close message search' : 'Search this conversation'}
          onClick={() => searchOpen ? closeSearch() : setSearchOpen(true)}>
          <Icon name={searchOpen ? 'x' : 'search'} size={18} />
        </button>
        {isGroup ? <button ref={groupToggle} type="button" className="icon-btn chat-search-toggle"
          aria-label="Group details" aria-haspopup="dialog" onClick={() => setGroupDetailsOpen(true)}>
          <Icon name="users" size={18} />
        </button> : null}
      </header>

      {isGroup && groupDetailsOpen ? <GroupDetailsDialog chat={chat} viewerId={userId} profiles={memberProfiles}
        onChange={setChat} onLeave={() => { setChat(null); closeChat(); router.replace('/chat'); }}
        onClose={() => { setGroupDetailsOpen(false); groupToggle.current?.focus(); }} /> : null}

      {searchOpen ? <MessageSearch chatId={chatId} onClose={closeSearch}
        unsentIds={unsentIds} senderName={(id) => id === userId ? 'You' : memberProfiles[id]?.name || (isGroup ? 'Member' : name)} /> : null}

      <MessageList
        key={chatId}
        chatId={chatId}
        currentUid={userId}
        initialMessages={initialMessages}
        otherName={name}
        otherId={otherId}
        memberProfiles={memberProfiles}
        isGroup={isGroup}
        onReply={setReplyDraft}
        onForward={setForwarding}
        onUnsend={setUnsendTarget}
        onUnsent={handleUnsent}
        unsentIds={unsentIds}
      />
      {forwarding ? <ForwardMessageDialog message={forwarding} sourceChat={chatId} conversations={conversations}
        onClose={() => {
          setForwarding(null);
          document.getElementById(`message-${forwarding.id}`)?.focus({ preventScroll: true });
        }} /> : null}
      {unsendTarget ? <UnsendMessageDialog chatId={chatId} messageId={unsendTarget} onUnsent={handleUnsent}
        onClose={() => {
          setUnsendTarget(null);
          document.getElementById(`message-${unsendTarget}`)?.focus({ preventScroll: true });
        }} /> : null}
      <MessageInput
        chatId={chatId}
        replyDraft={replyDraft}
        replySender={replySender ?? undefined}
        onClearReply={(id) => setReplyDraft((current) => current?.id === id ? null : current)}
      />
    </section>
  );
}
