'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { listenToChats, messageText } from '@/lib/chatService';
import { getUser } from '@/lib/userService';
import type { Chat, UserProfile } from '@/types';

export interface ChatRow {
  chat: Chat;
  other: UserProfile | null;
  members: UserProfile[];
  displayName: string;
  preview: string;
  time: string;
}

export function matchesConversation({ displayName, members }: ChatRow, query: string) {
  return displayName.toLocaleLowerCase().includes(query) || members.some(({ name, username }) => (
    name.toLocaleLowerCase().includes(query) || Boolean(username && `@${username.toLocaleLowerCase()}`.includes(query))
  ));
}

function relative(iso?: string) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 60) return 'now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function useChats(uid: string | undefined) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [profiles, setProfiles] = useState<Record<string, UserProfile | null>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const cacheRef = useRef<Record<string, UserProfile | null>>({});

  useEffect(() => {
    if (!uid) {
      setChats([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = listenToChats(
      uid,
      (items) => {
        setChats(items);
        setError(null);
        setLoading(false);

        const missing = new Set<string>();
        items.forEach((chat) => {
          (chat.participants || []).forEach((participant) => {
            if (participant !== uid && !(participant in cacheRef.current)) missing.add(participant);
          });
        });

        if (!missing.size) {
          setProfiles({ ...cacheRef.current });
          return;
        }

        Promise.all(
          [...missing].map(async (participant) => {
            cacheRef.current[participant] = await getUser(participant);
          }),
        )
          .then(() => setProfiles({ ...cacheRef.current }))
          .catch((profileError) => console.error('Could not load profiles', profileError));
      },
      (snapshotError) => {
        setError(snapshotError.message);
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [uid]);

  const rows = useMemo<ChatRow[]>(
    () =>
      chats.map((chat) => {
        const otherId = (chat.participants || []).find((participant) => participant !== uid) || '';
        const other = profiles[otherId] ?? null;
        const members = (chat.participants || [])
          .filter((participant) => participant !== uid)
          .map((participant) => profiles[participant])
          .filter((profile): profile is UserProfile => Boolean(profile));
        const displayName = chat.chatType === 'group'
          ? chat.title || members.map((member) => member.name).join(', ') || 'Group chat'
          : other?.username ? `@${other.username}` : other?.name || 'Member';
        const messages = chat.messages || [];
        const last = messages[messages.length - 1];
        let preview = 'No messages yet';

        if (last?.unsentAt) {
          preview = 'Message unsent';
        } else if (last) {
          const text = messageText(last).trim();
          if (text) {
            preview = `${last.senderId === uid ? 'You: ' : ''}${text}`.slice(0, 90);
          } else if (last.fileUrl) {
            preview = last.fileType === 'image' ? 'Photo' : last.fileType === 'video' ? 'Video' : 'Attachment';
          }
        }

        return {
          chat,
          other,
          members,
          displayName,
          preview,
          time: relative(last?.timestamp || chat.updatedAt || chat.createdAt),
        };
      }),
    [chats, profiles, uid],
  );

  return { rows, loading, error };
}
