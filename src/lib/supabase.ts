import { createBrowserClient } from '@supabase/ssr';
import { key, url } from './supabaseConfig';

export const supabase = createBrowserClient(url, key);

export type AuthUser = { uid: string; email: string | null };

let channelSeq = 0;

export function uniqueChannel(prefix: string) {
  channelSeq += 1;
  return supabase.channel(`${prefix}:${channelSeq}:${Math.random().toString(36).slice(2, 8)}`);
}

