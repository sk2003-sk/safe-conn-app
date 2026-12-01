'use client';

import type { Chat, ChatMessage } from '@/types';
import { useEffect } from 'react';
import { useChatUI } from '@/contexts/ChatContext';
import ChatWindow from '@/components/Chat/ChatWindow';
import { ChatRail } from '@/components/Chat/ChatRail';
import { Icon } from '@/components/ui/Icon';

export function ChatWorkspace({ initialChatId, initialChat, initialMessages, viewerId }: {
  initialChatId?: string;
  initialChat?: Chat | null;
  initialMessages?: ChatMessage[] | null;
  viewerId?: string;
}) {
  const { selectedChatId, openChat, closeChat } = useChatUI();

  useEffect(() => {
    if (initialChatId) openChat(initialChatId);
    else closeChat();
  }, [initialChatId, openChat, closeChat]);

  const activeChatId = initialChatId ?? selectedChatId;

  return (
    <div className={`dm-page${activeChatId ? ' has-chat' : ''}`}>
      <section className="dm-rail" aria-label="Conversations">
        <header className="dm-rail-head">
          <h1>Messages</h1>
        </header>
        <ChatRail />
      </section>

      <section className="dm-pane">
        {activeChatId ? (
          <ChatWindow key={activeChatId} chatId={activeChatId} initialChat={initialChat} initialMessages={initialMessages} viewerId={viewerId} />
        ) : (
          <div className="chat-empty">
            <div className="chat-empty-inner">
              <div className="chat-empty-icon">
                <Icon name="chat" size={34} />
              </div>
              <h2>Your messages</h2>
              <p>Send a private, AI-protected message to someone in the community.</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => document.getElementById('people-search')?.focus()}
              >
                Send message
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
