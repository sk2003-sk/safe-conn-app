import { supabase } from './supabase';

export const USERNAME_PATTERN = /^[a-z0-9._]{3,24}$/;

export function normalizeUsername(input: string) {
  return input.trim().toLowerCase().replace(/^@+/, '');
}

export function isValidUsername(input: string) {
  const username = normalizeUsername(input);
  if (!USERNAME_PATTERN.test(username)) return false;
  if (username.startsWith('.') || username.endsWith('.')) return false;
  return !username.includes('..');
}

export async function isUsernameAvailable(username: string, ownUid?: string) {
  const name = normalizeUsername(username);
  if (!name) return true;

  if (ownUid) {
    const { data } = await supabase.from('profiles').select('username').eq('id', ownUid).maybeSingle();
    if (data?.username && data.username.toLowerCase() === name) return true;
  }

  const { data, error } = await supabase.rpc('username_taken', { candidate: name });
  if (error) throw new Error(error.message);
  return !data;
}

export async function reserveUsername(username: string, _uid?: string) {
  const name = normalizeUsername(username);
  const { data, error } = await supabase.rpc('reserve_username', { candidate: name });
  if (error) {
    if (/taken/i.test(error.message)) throw new Error('That username is taken. Try another one.');
    throw new Error(error.message);
  }
  return (data as string) || name;
}

export async function releaseUsername(username: string, uid: string) {
  const name = normalizeUsername(username);
  if (!name) return;
  const { error } = await supabase
    .from('profiles')
    .update({ username: null })
    .eq('id', uid)
    .eq('username', name);
  if (error) throw new Error(error.message);
}
