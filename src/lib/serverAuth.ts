import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { key, url } from './supabaseConfig';

// The database checks the verified factor state for the caller. Keep the Auth
// fallback so the app can be deployed before the database migration is applied.
export async function cookieAccess(client: SupabaseClient, assuranceLevel: string | undefined) {
  if (assuranceLevel === 'aal2') return 'allowed';
  const { data, error } = await client.rpc('session_meets_mfa');
  if (!error && typeof data === 'boolean') return data ? 'allowed' : 'challenge';

  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError?.status === 401 || authError?.status === 403) return 'unauthenticated';
  if (authError || !auth.user) return 'unavailable';
  return auth.user.factors?.some((factor) => factor.status === 'verified') ? 'challenge' : 'allowed';
}

export async function bearerAccess(token: string | null) {
  if (!token) return { status: 'unauthenticated' } as const;

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return { status: 'unauthenticated' } as const;
  if (data.user.factors?.some((factor) => factor.status === 'verified')) {
    const { data: session, error: claimsError } = await client.auth.getClaims(token);
    if (claimsError || session?.claims.sub !== data.user.id) return { status: 'unauthenticated' } as const;
    if (session.claims.aal !== 'aal2') return { status: 'challenge' } as const;
  }
  return { status: 'allowed', user: data.user, client } as const;
}
