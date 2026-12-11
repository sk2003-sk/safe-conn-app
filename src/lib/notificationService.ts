import { supabase } from './supabase';
import { fetchNotificationRows, type AlertType } from './notificationQueries';

export function fetchNotifications(userId: string) {
  return fetchNotificationRows(supabase, userId);
}

export async function setAlertEnabled(userId: string, type: AlertType, enabled: boolean) {
  const table = supabase.from('muted_notification_types');
  const { error } = await (enabled
    ? table.delete().eq('user_id', userId).eq('event_type', type)
    : table.upsert({ user_id: userId, event_type: type }, { onConflict: 'user_id,event_type', ignoreDuplicates: true }));
  if (error) throw new Error(error.message);
}
