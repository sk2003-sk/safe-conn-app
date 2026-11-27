'use client';

import { useEffect } from 'react';
import { useChatUI } from '@/contexts/ChatContext';
import ChatWindow from '@/components/Chat/ChatWindow';
import { ChatRail } from '@/components/Chat/ChatRail';
import { Icon } from '@/components/ui/Icon';

export function ChatWorkspace({ initialChatId }: { initialChatId?: string }) {
  const { selectedChatId, openChat, closeChat } = useChatUI();

  useEffect(() => {
    if (initialChatId) openChat(initialChatId);
    else closeChat();
  }, [initialChatId, openChat, closeChat]);

  return (
    <div className={`dm-page${selectedChatId ? ' has-chat' : ''}`}>
      <section className="dm-rail" aria-label="Conversations">
        <header className="dm-rail-head">
          <h1>Messages</h1>
        </header>
        <ChatRail />
      </section>

      <section className="dm-pane">
        {selectedChatId ? (
          <ChatWindow chatId={selectedChatId} />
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
