import { supabase, uniqueChannel } from './supabase';
import type { AppNotification } from '@/types';

export interface NotificationLink {
  postId?: string;
  chatId?: string;
  username?: string;
}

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

export async function createNotification(
  userId: string,
  type: string,
  content: string,
  link: NotificationLink = {},
) {
  try {
    const { error } = await supabase.from('notifications').insert({
      user_id: userId,
      type,
      content,
      post_id: link.postId ?? null,
      chat_id: link.chatId ?? null,
      username: link.username ?? null,
    });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error('Could not create notification', error);
  }
}

export function listenToNotifications(
  userId: string,
  onData: (items: AppNotification[]) => void,
  onError?: (error: Error) => void,
) {
  let active = true;

  const load = () =>
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          onError?.(new Error(error.message));
          return;
        }
        onData(((data ?? []) as NotificationRow[]).map(mapNotification));
      });

  void load();

  const channel = uniqueChannel('notifications')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      load,
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}
