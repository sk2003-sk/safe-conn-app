import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url?.trim() || !key?.trim()) {
  throw new Error(
    'Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local (and your hosting provider).',
  );
}

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type AuthUser = { uid: string; email: string | null };

let channelSeq = 0;

export function uniqueChannel(prefix: string) {
  channelSeq += 1;
  return supabase.channel(`${prefix}:${channelSeq}:${Math.random().toString(36).slice(2, 8)}`);
}

