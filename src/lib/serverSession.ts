import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { key, url } from './supabaseConfig';
import type { UserProfile } from '@/types';

export const getServerIdentity = cache(async () => {
  const cookieStore = await cookies();
  const client = createServerClient(url, key, {
    cookies: { getAll: () => cookieStore.getAll() },
  });
  const { data, error } = await client.auth.getClaims();
  return { client, uid: error ? null : data?.claims.sub ?? null };
});

export const getServerSession = cache(async () => {
  const { client, uid } = await getServerIdentity();
  if (!uid) return { client, user: null };

  const { data: profile } = await client.from('profiles')
    .select('name,username,avatar_url')
    .eq('id', uid)
    .maybeSingle();
  const user: UserProfile = {
    uid,
    name: profile?.name ?? `User_${uid.slice(-4)}`,
    username: profile?.username ?? undefined,
    avatarUrl: profile?.avatar_url ?? null,
  };
  return { client, user };
});
