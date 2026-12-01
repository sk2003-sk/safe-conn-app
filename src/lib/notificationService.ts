import { supabase } from './supabase';
import { fetchNotificationRows } from './notificationQueries';

export function fetchNotifications(userId: string) {
  return fetchNotificationRows(supabase, userId);
}
