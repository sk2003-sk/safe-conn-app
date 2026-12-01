import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppNotification } from '@/types';

interface NotificationRow {
  id: string;
  user_id: string;
  type: string;
  content: string;
  post_id: string | null;
  chat_id: string | null;
  username: string | null;
  created_at: string;
}

function mapNotification(row: NotificationRow): AppNotification {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    content: row.content,
    postId: row.post_id,
    chatId: row.chat_id,
    username: row.username,
    createdAt: row.created_at,
  };
}

export async function fetchNotificationRows(supabase: SupabaseClient, userId: string): Promise<AppNotification[]> {
  const { data, error } = await supabase.from('notifications').select('*')
    .eq('user_id', userId).order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return ((data ?? []) as NotificationRow[]).map(mapNotification);
}
