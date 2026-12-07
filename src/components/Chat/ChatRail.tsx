'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { useChatUI } from '@/contexts/ChatContext';
import { useChats } from '@/hooks/useChats';
import { createChat, createGroupChat } from '@/lib/chatService';
import { searchUsers } from '@/lib/userService';
import { toast } from '@/store/useToast';
import type { UserProfile } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import { UnreadDot } from '@/components/ui/UnreadDot';
import { Icon } from '@/components/ui/Icon';

export function ChatRail() {
  const { unreadChatIds } = useUnreadActivity();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const { selectedChatId, openChat } = useChatUI();
  const { rows, loading, error } = useChats(user?.uid);

  const [term, setTerm] = useState('');
  const [conversationTerm, setConversationTerm] = useState('');
  const [results, setResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [groupMode, setGroupMode] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<UserProfile[]>([]);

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

  const toggleMember = (profile: UserProfile) => {
    setSelectedMembers((current) => current.some((member) => member.uid === profile.uid)
      ? current.filter((member) => member.uid !== profile.uid)
      : [...current, profile]);
  };

  const startGroup = async () => {
    if (!user || creating) return;
    setCreating(true);
    try {
      const chatId = await createGroupChat(groupTitle, selectedMembers.map((member) => member.uid));
      openChat(chatId);
      setTerm('');
      setResults([]);
      setGroupMode(false);
      setGroupTitle('');
      setSelectedMembers([]);
      router.push(`/chat/${chatId}`);
    } catch (chatError) {
      toast.error(chatError instanceof Error ? chatError.message : 'Could not create that group.');
    } finally {
      setCreating(false);
    }
  };

  const conversationQuery = conversationTerm.trim().toLocaleLowerCase();
  const matchingRows = conversationQuery ? rows.filter(({ displayName, members }) => (
    displayName.toLocaleLowerCase().includes(conversationQuery) || members.some(({ name, username }) => (
      name.toLocaleLowerCase().includes(conversationQuery) ||
      Boolean(username && `@${username.toLocaleLowerCase()}`.includes(conversationQuery))
    ))
  )) : rows;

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

      <button className="rail-group-toggle" type="button" onClick={() => {
        setGroupMode((value) => !value);
        setSelectedMembers([]);
        setGroupTitle('');
      }}>
        {groupMode ? 'Cancel group' : '＋ New group chat'}
      </button>

      {groupMode ? (
        <div className="rail-group-create">
          <input aria-label="Group name" maxLength={60} placeholder="Group name" value={groupTitle}
            onChange={(event) => setGroupTitle(event.target.value)} />
          <p>Select at least 2 people. You will be included automatically.</p>
          {selectedMembers.length ? <div className="rail-group-selected">{selectedMembers.map((member) => (
            <button type="button" key={member.uid} onClick={() => toggleMember(member)} aria-label={`Remove ${member.name}`}>
              {member.name} ×
            </button>
          ))}</div> : null}
          <button type="button" className="rail-group-submit" onClick={startGroup}
            disabled={creating || !groupTitle.trim() || selectedMembers.length < 2}>
            {creating ? 'Creating…' : `Create group${selectedMembers.length ? ` (${selectedMembers.length + 1})` : ''}`}
          </button>
        </div>
      ) : null}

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
              onClick={() => groupMode ? toggleMember(profile) : startChat(profile)}
              disabled={creating}
            >
              <Avatar name={profile.name} size={28} src={profile.avatarUrl} />
              <span style={{ minWidth: 0 }}>
                <span className="rail-result-name" style={{ display: 'block' }}>
                  {groupMode && selectedMembers.some((member) => member.uid === profile.uid) ? '✓ ' : ''}{profile.username ? `@${profile.username}` : profile.name}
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
      <div className="rail-search">
        <Icon name="search" size={15} />
        <input
          type="search"
          value={conversationTerm}
          onChange={(event) => setConversationTerm(event.target.value)}
          placeholder="Search conversations"
          aria-label="Search conversations"
          autoComplete="off"
        />
      </div>

      <div className="rail-list">
        {loading ? (
          <div className="rail-empty" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="spinner dark" /> Loading chats…
          </div>
        ) : error ? (
          <div className="rail-empty">{error}</div>
        ) : rows.length === 0 ? (
          <div className="rail-empty">No conversations yet. Search for a person above.</div>
        ) : matchingRows.length === 0 ? (
          <div className="rail-empty" role="status">No conversations match your search.</div>
        ) : (
          matchingRows.map(({ chat, other, displayName, preview, time }) => (
            <button
              key={chat.id}
              type="button"
              className={`rail-item${selectedChatId === chat.id ? ' active' : ''}`}
              onClick={() => {
                openChat(chat.id);
                router.push(`/chat/${chat.id}`);
              }}
            >
              <Avatar name={chat.chatType === 'group' ? chat.title || 'Group' : other?.name || 'Member'} size={34} src={chat.chatType === 'group' ? null : other?.avatarUrl} />
              <span className="rail-item-body">
                <span className="rail-item-top">
                  <span className="rail-item-name">
                    {displayName}
                  </span>
                  <span className="rail-item-time">{time}{unreadChatIds.has(chat.id) ? <UnreadDot /> : null}</span>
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
