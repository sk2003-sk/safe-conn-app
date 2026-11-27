'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface ChatUIContextValue {
  selectedChatId: string | null;
  openChat: (chatId: string | null) => void;
  closeChat: () => void;
}

const ChatUIContext = createContext<ChatUIContextValue | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);

  const openChat = useCallback((chatId: string | null) => setSelectedChatId(chatId), []);
  const closeChat = useCallback(() => setSelectedChatId(null), []);

  const value = useMemo(
    () => ({ selectedChatId, openChat, closeChat }),
    [selectedChatId, openChat, closeChat],
  );

  return <ChatUIContext.Provider value={value}>{children}</ChatUIContext.Provider>;
}

export function useChatUI() {
  const value = useContext(ChatUIContext);
  if (!value) throw new Error('useChatUI must be used inside ChatProvider');
  return value;
}
