import { supabase } from './supabase';

export async function isBlocked(blockerId: string, blockedId: string) {
  const { data, error } = await supabase.from('user_blocks')
    .select('blocker_id').eq('blocker_id', blockerId).eq('blocked_id', blockedId).maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

export async function setBlocked(targetId: string, blocked: boolean) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to manage blocks.');
  const query = blocked
    ? supabase.from('user_blocks').insert({ blocker_id: user.id, blocked_id: targetId })
    : supabase.from('user_blocks').delete().eq('blocked_id', targetId);
  const { error } = await query;
  if (error) throw new Error(error.message);
}

export async function reportUser(targetId: string, reason: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to report an account.');
  const { error } = await supabase.from('reports').insert({ reporter_id: user.id, reported_user_id: targetId, reason });
  if (error) throw new Error(error.message);
}
