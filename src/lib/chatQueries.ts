import type { SupabaseClient } from '@supabase/supabase-js';
import type { Chat, ChatMessage, ChatReplyQuote, SafetyCheck } from '@/types';
import { messageReplyExcerpt } from './messageReply.mjs';
import { storyReplyBody } from './storyTimeline.mjs';

export interface ChatRow {
  id: string;
  participants: string[];
  group_admin_ids?: string[];
  group_photo_version?: string | null;
  chat_type?: 'direct' | 'group';
  title?: string | null;
  created_at: string;
  updated_at: string;
}

export function mapChat(row: ChatRow, messages?: ChatMessage[]): Chat {
  return {
    id: row.id,
    participants: row.participants,
    groupAdminIds: row.group_admin_ids ?? [],
    groupPhotoVersion: row.group_photo_version ?? null,
    chatType: row.chat_type ?? 'direct',
    title: row.title ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages,
  };
}

export interface MessageRow {
  id: string;
  chat_id: string;
  sender_id: string;
  content: string;
  file_url: string | null;
  file_type: string | null;
  ai_response: SafetyCheck | null;
  created_at: string;
  reply_to_id?: string | null;
  edited_at?: string | null;
  forwarded?: boolean;
  unsent_at?: string | null;
  reply_target?: Pick<MessageRow, 'id' | 'sender_id' | 'content' | 'file_type' | 'ai_response' | 'forwarded'> | null;
}

function mapReply(row: NonNullable<MessageRow['reply_target']>): ChatReplyQuote {
  const { text, isStoryReply } = storyReplyBody(row.content, row.ai_response?.storyId, row.forwarded);
  return { id: row.id, senderId: row.sender_id, excerpt: messageReplyExcerpt(text, row.file_type, isStoryReply) };
}

export function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    senderId: row.sender_id,
    content: row.content,
    encoding: 'plain',
    fileUrl: row.file_url,
    fileType: row.file_type,
    aiResponse: row.ai_response,
    replyToId: row.reply_to_id ?? null,
    replyTarget: row.reply_target ? mapReply(row.reply_target) : null,
    editedAt: row.edited_at ?? null,
    forwarded: row.forwarded ?? false,
    unsentAt: row.unsent_at ?? null,
    timestamp: row.created_at,
  };
}

export async function fetchChatMessages(client: SupabaseClient, chatId: string, limit: number): Promise<ChatMessage[]> {
  const { data, error } = await client.from('messages')
    .select('id,chat_id,sender_id,content,file_url,file_type,ai_response,created_at,edited_at,forwarded,unsent_at,reply_to_id,reply_target:message_reply_target(id,sender_id,content,file_type,ai_response,forwarded)')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit)
    .overrideTypes<MessageRow[], { merge: false }>();
  if (error) throw new Error(error.message);
  return (data ?? []).reverse().map(mapMessage);
}
