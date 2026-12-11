import { supabase, uniqueChannel } from './supabase';
import { fetchChatMessages, mapChat, mapMessage, type ChatRow, type MessageRow } from './chatQueries';
import type { Chat, ChatMessage, SafetyCheck } from '@/types';

export interface ChatReadState {
  user_id: string;
  last_read_at: string | null;
  last_delivered_at: string | null;
}

async function attachLastMessages(rows: ChatRow[]): Promise<Chat[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .in('chat_id', ids)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) console.error('Could not load chat previews', error);

  const latest = new Map<string, ChatMessage>();
  for (const message of (data ?? []) as MessageRow[]) {
    if (!latest.has(message.chat_id)) latest.set(message.chat_id, mapMessage(message));
  }

  return rows.map((row) => {
    const last = latest.get(row.id);
    return mapChat(row, last ? [last] : []);
  });
}

export function listenToChats(
  uid: string,
  onData: (chats: Chat[]) => void,
  onError?: (error: Error) => void,
) {
  let active = true;
  let latestRequest = 0;

  const load = async () => {
    const request = ++latestRequest;
    const { data, error } = await supabase
      .from('chats')
      .select('*')
      .contains('participants', [uid])
      .order('updated_at', { ascending: false });
    if (!active || request !== latestRequest) return;
    if (error) {
      onError?.(new Error(error.message));
      return;
    }
    const chats = await attachLastMessages((data ?? []) as ChatRow[]);
    if (active && request === latestRequest) onData(chats);
  };

  void load();

  const channel = uniqueChannel('chats')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chats' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_membership_changes', filter: `user_id=eq.${uid}` }, load)
    .subscribe((status) => { if (status === 'SUBSCRIBED') void load(); });

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export function listenToChat(
  chatId: string,
  onData: (chat: Chat | null) => void,
  onError?: (error: Error) => void,
) {
  let active = true;
  let latestRequest = 0;

  const load = () => {
    const request = ++latestRequest;
    return supabase
      .from('chats')
      .select('*')
      .eq('id', chatId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active || request !== latestRequest) return;
        if (error) {
          onError?.(new Error(error.message));
          return;
        }
        onData(data ? mapChat(data as ChatRow) : null);
      });
  };

  void load();

  const channel = uniqueChannel('chat')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'chats', filter: `id=eq.${chatId}` },
      load,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'group_membership_changes', filter: `chat_id=eq.${chatId}` },
      (event) => {
        if (active && event.eventType !== 'DELETE' && event.new.active === false) onData(null);
        void load();
      },
    )
    .subscribe((status) => { if (status === 'SUBSCRIBED') void load(); });
  window.addEventListener('focus', load);

  return () => {
    active = false;
    window.removeEventListener('focus', load);
    void supabase.removeChannel(channel);
  };
}

export async function getChat(chatId: string) {
  const { data, error } = await supabase.from('chats').select('*').eq('id', chatId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapChat(data as ChatRow) : null;
}

export async function markChatRead(chatId: string, through: string) {
  const { error } = await supabase.rpc('mark_chat_read', {
    target_chat_id: chatId,
    read_through: through,
  });
  if (error) throw new Error(error.message);
}

export async function markChatDelivered(chatId: string, through: string) {
  const { error } = await supabase.rpc('mark_chat_delivered', {
    target_chat_id: chatId,
    delivered_through: through,
  });
  if (error) throw new Error(error.message);
}

export function listenToChatReadStates(
  chatId: string,
  onData: (states: ChatReadState[]) => void,
  onError?: (error: Error) => void,
) {
  let active = true;
  const load = async () => {
    const { data, error } = await supabase
      .from('chat_read_states')
      .select('user_id,last_read_at,last_delivered_at')
      .eq('chat_id', chatId);
    if (!active) return;
    if (error) {
      onError?.(new Error(error.message));
      return;
    }
    onData((data ?? []) as ChatReadState[]);
  };

  void load();
  const channel = uniqueChannel('chat-read')
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'chat_read_states', filter: `chat_id=eq.${chatId}`,
    }, load)
    .subscribe((status) => { if (status === 'SUBSCRIBED') void load(); });

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function createChat(userA: string, userB: string) {
  if (!userA || !userB) throw new Error('Both participants are required.');
  if (userA === userB) throw new Error('You cannot start a chat with yourself.');

  const { data: chatId, error } = await supabase.rpc('get_or_create_direct_chat', {
    other_id: userB,
  });
  if (error) throw new Error(error.message);
  return chatId as string;
}

export async function createGroupChat(title: string, memberIds: string[]) {
  const normalizedTitle = title.trim();
  const uniqueMembers = [...new Set(memberIds)];
  if (normalizedTitle.length < 1 || normalizedTitle.length > 60) {
    throw new Error('Group names must be between 1 and 60 characters.');
  }
  if (uniqueMembers.length < 2 || uniqueMembers.length > 31) {
    throw new Error('Choose between 2 and 31 other members.');
  }
  const { data, error } = await supabase.rpc('create_group_chat', {
    group_title: normalizedTitle,
    member_ids: uniqueMembers,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export type GroupAction =
  | { type: 'rename'; title: string }
  | { type: 'add' | 'remove' | 'promote' | 'demote'; memberId: string }
  | { type: 'leave' };

export async function manageGroupChat(chatId: string, action: GroupAction) {
  const { error } = await supabase.rpc('manage_group_chat', {
    target_chat: chatId,
    action: action.type,
    target_member: 'memberId' in action ? action.memberId : null,
    new_title: action.type === 'rename' ? action.title : null,
  });
  if (error) throw new Error(error.message);
}

export async function changeGroupPhoto(chatId: string, photo: File | null) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to change the group photo.');
  const response = await fetch(`/api/chat/groups/${chatId}/photo`, {
    method: photo ? 'POST' : 'DELETE',
    headers: { Authorization: `Bearer ${session.access_token}`, ...(photo ? { 'Content-Type': photo.type } : {}) },
    body: photo,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message || 'Could not save the group photo. Try again.');
  }
}

export async function sendMessage(
  chatId: string,
  senderId: string,
  payload: {
    text: string;
    fileUrl?: string | null;
    fileType?: string | null;
    aiResponse?: SafetyCheck | null;
    replyToId?: string | null;
  },
) {
  const timestamp = new Date().toISOString();
  const { error } = await supabase.from('messages').insert({
    chat_id: chatId,
    sender_id: senderId,
    content: payload.text,
    file_url: payload.fileUrl ?? null,
    file_type: payload.fileType ?? null,
    ai_response: payload.aiResponse ?? null,
    ...(payload.replyToId ? { reply_to_id: payload.replyToId } : {}),
    created_at: timestamp,
  });
  if (error) {
    if (error.code === '23503' && error.message.includes('messages_reply_same_chat')) {
      throw new Error('The original message is unavailable. Remove the quote and try again.');
    }
    throw new Error(error.message);
  }

  const { error: bumpError } = await supabase
    .from('chats')
    .update({ updated_at: timestamp })
    .eq('id', chatId);
  if (bumpError) console.error('Could not bump chat timestamp', bumpError);
}

export async function editMessage(chatId: string, messageId: string, expectedEdit: string | null, text: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to edit a message.');
  const response = await fetch('/api/chat/messages', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId, messageId, expectedEdit, text }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.editedAt !== 'string' || typeof result?.text !== 'string') {
    throw new Error(result?.message || 'Could not save the edit. Try again.');
  }
  return { editedAt: result.editedAt as string, text: result.text as string };
}

export async function forwardMessage(sourceChat: string, sourceMessage: string, destinationChat: string, requestId: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to forward a message.');
  const response = await fetch('/api/chat/messages/forward', {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sourceChat, sourceMessage, destinationChat, requestId }),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message || 'Could not forward the message. Try again.');
  }
}

export async function unsendMessage(chatId: string, messageId: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to unsend a message.');
  const response = await fetch('/api/chat/messages', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId, messageId }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.attachmentCleanupPending !== 'boolean') {
    throw new Error(result?.message || 'Could not unsend the message. Try again.');
  }
  return result.attachmentCleanupPending as boolean;
}

export function listenToMessages(
  chatId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (error: Error) => void,
  hasInitialMessages = false,
  onUnsent?: (messageId: string) => void,
) {
  let active = true;
  let latestRequest = 0;
  const reportedUnsent = new Set<string>();

  function reportUnsent(id: string) {
    if (reportedUnsent.has(id)) return;
    reportedUnsent.add(id);
    onUnsent?.(id);
  }

  const load = () => {
    const request = ++latestRequest;
    return fetchChatMessages(supabase, chatId, 500)
      .then((messages) => {
        if (!active || request !== latestRequest) return;
        onData(messages);
        for (const message of messages) if (message.unsentAt) reportUnsent(message.id);
      })
      .catch((error) => {
        if (active && request === latestRequest) onError?.(error instanceof Error ? error : new Error('Could not load messages.'));
      });
  };

  if (!hasInitialMessages) void load();

  const channel = uniqueChannel('messages')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
      (payload) => {
        if (active && payload.eventType === 'UPDATE' && typeof payload.new.id === 'string' && payload.new.unsent_at) {
          reportUnsent(payload.new.id);
        }
        void load();
      },
    )
    .subscribe((status) => { if (status === 'SUBSCRIBED') void load(); });

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

// Messages written by the old app were base64 encoded; new ones are plain.
export function messageText(message: ChatMessage) {
  if (message.encoding === 'plain') return message.content;
  try {
    return decodeURIComponent(escape(atob(message.content)));
  } catch {
    try {
      return atob(message.content);
    } catch {
      return message.content;
    }
  }
}
