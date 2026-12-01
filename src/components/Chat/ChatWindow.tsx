'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { useChatUI } from '@/contexts/ChatContext';
import { listenToChat } from '@/lib/chatService';
import { getUser } from '@/lib/userService';
import type { Chat, ChatMessage, UserProfile } from '@/types';
import MessageList from './MessageList';
import MessageInput from './MessageInput';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';

export default function ChatWindow({ chatId, initialChat, initialMessages, viewerId }: {
  chatId: string;
  initialChat?: Chat | null;
  initialMessages?: ChatMessage[] | null;
  viewerId?: string;
}) {
  const userId = useAuthStore((state) => state.user?.uid) ?? viewerId;
  const router = useRouter();
  const { closeChat } = useChatUI();
  const [chat, setChat] = useState<Chat | null>(initialChat ?? null);
  const [other, setOther] = useState<UserProfile | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) return;
    setError('');
    setOther(null);

    const unsubscribe = listenToChat(
      chatId,
      (data) => {
        setChat(data);
        const otherId = data?.participants?.find((participant) => participant !== userId);
        if (!otherId) return;
        getUser(otherId)
          .then(setOther)
          .catch((profileError) => console.error('Could not load chat partner', profileError));
      },
      (snapshotError) => setError(snapshotError.message),
    );

    return () => unsubscribe();
  }, [chatId, userId]);

  if (!userId) return null;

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
          <span className="spinner dark" />
          <p style={{ marginTop: 10 }}>Opening conversation…</p>
        </div>
      </div>
    );
  }

  const name = other?.name || 'Member';

  return (
    <section className="chat-window" aria-label={`Chat with ${name}`}>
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
        <Avatar name={name} size={36} src={other?.avatarUrl} />
        <div style={{ minWidth: 0 }}>
          <div className="chat-title">
            {other?.username ? <Link href={`/profile/${other.username}`}>@{other.username}</Link> : name}
          </div>
          <div className="chat-sub">
            <Icon name="mail" size={11} />
            {other?.name || other?.email || other?.phoneNumber || 'Verified member'}
          </div>
        </div>
        <span className="shield-pill" title="Messages are screened by AI before they are delivered">
          <Icon name="shield" size={13} />
          AI protected
        </span>
      </header>

      <MessageList key={chatId} chatId={chatId} currentUid={userId} initialMessages={initialMessages} otherName={name} otherId={chat.participants.find((id) => id !== userId)} />
      <MessageInput chatId={chatId} />
    </section>
  );
}
