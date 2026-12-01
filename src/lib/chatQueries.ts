import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatMessage, SafetyCheck } from '@/types';

export interface MessageRow {
  id: string;
  chat_id: string;
  sender_id: string;
  content: string;
  file_url: string | null;
  file_type: string | null;
  ai_response: SafetyCheck | null;
  created_at: string;
}

export function mapMessage(row: MessageRow): ChatMessage {
  return {
    senderId: row.sender_id,
    content: row.content,
    encoding: 'plain',
    fileUrl: row.file_url,
    fileType: row.file_type,
    aiResponse: row.ai_response,
    timestamp: row.created_at,
  };
}

export async function fetchChatMessages(client: SupabaseClient, chatId: string, limit: number): Promise<ChatMessage[]> {
  const { data, error } = await client.from('messages')
    .select('id,sender_id,content,file_url,file_type,ai_response,created_at')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as MessageRow[]).reverse().map(mapMessage);
}
