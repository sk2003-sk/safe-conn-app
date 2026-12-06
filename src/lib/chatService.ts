import { supabase, uniqueChannel } from './supabase';
import { fetchChatMessages, mapMessage, type MessageRow } from './chatQueries';
import type { Chat, ChatMessage, SafetyCheck } from '@/types';

interface ChatRow {
  id: string;
  participants: string[];
  chat_type?: 'direct' | 'group';
  title?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatReadState {
  user_id: string;
  last_read_at: string | null;
  last_delivered_at: string | null;
}

function mapChat(row: ChatRow, messages?: ChatMessage[]): Chat {
  return {
    id: row.id,
    participants: row.participants,
    chatType: row.chat_type ?? 'direct',
    title: row.title ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages,
  };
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

  const load = async () => {
    const { data, error } = await supabase
      .from('chats')
      .select('*')
      .contains('participants', [uid])
      .order('updated_at', { ascending: false });
    if (!active) return;
    if (error) {
      onError?.(new Error(error.message));
      return;
    }
    const chats = await attachLastMessages((data ?? []) as ChatRow[]);
    if (active) onData(chats);
  };

  void load();

  const channel = uniqueChannel('chats')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chats' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, load)
    .subscribe();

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

  const load = () =>
    supabase
      .from('chats')
      .select('*')
      .eq('id', chatId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          onError?.(new Error(error.message));
          return;
        }
        onData(data ? mapChat(data as ChatRow) : null);
      });

  void load();

  const channel = uniqueChannel('chat')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'chats', filter: `id=eq.${chatId}` },
      load,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
      load,
    )
    .subscribe();

  return () => {
    active = false;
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

export async function sendMessage(
  chatId: string,
  senderId: string,
  payload: {
    text: string;
    fileUrl?: string | null;
    fileType?: string | null;
    aiResponse?: SafetyCheck | null;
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
    created_at: timestamp,
  });
  if (error) throw new Error(error.message);

  const { error: bumpError } = await supabase
    .from('chats')
    .update({ updated_at: timestamp })
    .eq('id', chatId);
  if (bumpError) console.error('Could not bump chat timestamp', bumpError);
}

export function listenToMessages(
  chatId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (error: Error) => void,
  hasInitialMessages = false,
) {
  let active = true;

  const load = () => fetchChatMessages(supabase, chatId, 500)
    .then((messages) => { if (active) onData(messages); })
    .catch((error) => { if (active) onError?.(error instanceof Error ? error : new Error('Could not load messages.')); });

  if (!hasInitialMessages) void load();

  const channel = uniqueChannel('messages')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
      load,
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
