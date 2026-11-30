'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { useChatUI } from '@/contexts/ChatContext';
import { useChats } from '@/hooks/useChats';
import { createChat } from '@/lib/chatService';
import { searchUsers } from '@/lib/userService';
import { toast } from '@/store/useToast';
import type { UserProfile } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import { UnreadDot } from '@/components/ui/UnreadDot';
import { Icon } from '@/components/ui/Icon';

export function ChatRail() {
  const { chatIds } = useUnreadActivity();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const { selectedChatId, openChat } = useChatUI();
  const { rows, loading, error } = useChats(user?.uid);

  const [term, setTerm] = useState('');
  const [results, setResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!user) return;
    const query = term.trim();
    if (query.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const found = await searchUsers(query, user.uid);
        if (active) setResults(found);
      } catch (searchError) {
        console.error('User search failed', searchError);
        if (active) toast.error('Could not search people right now.');
      } finally {
        if (active) setSearching(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, user]);

  const startChat = async (profile: UserProfile) => {
    if (!user || creating) return;
    setCreating(true);
    try {
      const chatId = await createChat(user.uid, profile.uid);
      openChat(chatId);
      setTerm('');
      setResults([]);
      router.push(`/chat/${chatId}`);
    } catch (chatError) {
      console.error(chatError);
      toast.error(chatError instanceof Error ? chatError.message : 'Could not start that chat.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="rail">
      <div className="rail-search">
        <Icon name="search" size={15} />
        <input
          id="people-search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search by name, username, or email"
          aria-label="Search people to chat with"
          autoComplete="off"
        />
      </div>

      {searching ? (
        <div className="rail-empty" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="spinner dark" /> Searching…
        </div>
      ) : null}

      {results.length > 0 ? (
        <div className="rail-results">
          {results.map((profile) => (
            <button
              key={profile.uid}
              type="button"
              className="rail-result"
              onClick={() => startChat(profile)}
              disabled={creating}
            >
              <Avatar name={profile.name} size={28} src={profile.avatarUrl} />
              <span style={{ minWidth: 0 }}>
                <span className="rail-result-name" style={{ display: 'block' }}>
                  {profile.username ? `@${profile.username}` : profile.name}
                </span>
                <span className="rail-result-sub">{profile.name}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {term.trim().length >= 2 && !searching && results.length === 0 ? (
        <div className="rail-empty">No people found for “{term.trim()}”.</div>
      ) : null}

      <div className="rail-label">Conversations</div>

      <div className="rail-list">
        {loading ? (
          <div className="rail-empty" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="spinner dark" /> Loading chats…
          </div>
        ) : error ? (
          <div className="rail-empty">{error}</div>
        ) : rows.length === 0 ? (
          <div className="rail-empty">No conversations yet. Search for a person above.</div>
        ) : (
          rows.map(({ chat, other, preview, time }) => (
            <button
              key={chat.id}
              type="button"
              className={`rail-item${selectedChatId === chat.id ? ' active' : ''}`}
              onClick={() => {
                openChat(chat.id);
                router.push(`/chat/${chat.id}`);
              }}
            >
              <Avatar name={other?.name || 'Member'} size={34} src={other?.avatarUrl} />
              <span className="rail-item-body">
                <span className="rail-item-top">
                  <span className="rail-item-name">
                    {other?.username ? `@${other.username}` : other?.name || 'Member'}
                  </span>
                  <span className="rail-item-time">{time}{user?.showUnreadBadges !== false && chatIds.includes(chat.id) ? <UnreadDot /> : null}</span>
                </span>
                <span className="rail-item-preview">{preview}</span>
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
