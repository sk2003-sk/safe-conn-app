import { supabase, type AuthUser } from './supabase';
import type { UserProfile } from '@/types';

const profileCache = new Map<string, UserProfile | null>();
const ownProfileCache = new Map<string, UserProfile | null>();

const PUBLIC_PROFILE_COLUMNS = 'id, name, username, bio, avatar_url, created_at, updated_at';

const defaultName = (uid: string) => `User_${uid.slice(-4)}`;

export type ProfileUpdates = Partial<
  Pick<UserProfile, 'name' | 'username' | 'bio' | 'avatarUrl' | 'birthday' | 'defaultStoryVisibility' | 'showUnreadBadges' | 'reduceMotion'>
>;

export interface PendingSignupProfile {
  name: string;
  birthday?: string;
}

// The auth listener can run before the signup form finishes writing the
// profile. This carries the chosen details across that race.
let pendingSignupProfile: PendingSignupProfile | null = null;

export function queueSignupProfile(profile: PendingSignupProfile) {
  pendingSignupProfile = profile;
}

function takePendingSignupProfile() {
  const pending = pendingSignupProfile;
  pendingSignupProfile = null;
  return pending;
}

interface ProfileRow {
  id: string;
  email?: string | null;
  name: string;
  username: string | null;
  bio: string | null;
  avatar_url: string | null;
  birthday?: string | null;
  default_story_visibility?: UserProfile['defaultStoryVisibility'];
  show_unread_badges?: boolean;
  reduce_motion?: boolean;
  created_at: string;
  updated_at: string;
}

function mapProfile(row: ProfileRow): UserProfile {
  return {
    uid: row.id,
    name: row.name,
    username: row.username ?? undefined,
    bio: row.bio ?? undefined,
    avatarUrl: row.avatar_url,
    birthday: row.birthday ?? undefined,
    defaultStoryVisibility: row.default_story_visibility,
    showUnreadBadges: row.show_unread_badges,
    reduceMotion: row.reduce_motion,
    email: row.email ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function columnsFromUpdates(updates: ProfileUpdates & { email?: string }) {
  const patch: Record<string, string | boolean | null> = {};
  if (updates.email !== undefined) patch.email = updates.email;
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.username !== undefined) patch.username = updates.username ?? null;
  if (updates.bio !== undefined) patch.bio = updates.bio ?? null;
  if (updates.avatarUrl !== undefined) patch.avatar_url = updates.avatarUrl ?? null;
  if (updates.birthday !== undefined) patch.birthday = updates.birthday ?? null;
  if (updates.defaultStoryVisibility !== undefined) patch.default_story_visibility = updates.defaultStoryVisibility;
  if (updates.showUnreadBadges !== undefined) patch.show_unread_badges = updates.showUnreadBadges;
  if (updates.reduceMotion !== undefined) patch.reduce_motion = updates.reduceMotion;
  return patch;
}

export async function createUser(uid: string, name: string, email: string, extras: ProfileUpdates = {}) {
  const now = new Date().toISOString();
  const row = {
    id: uid,
    name,
    email,
    ...columnsFromUpdates(extras),
    created_at: now,
    updated_at: now,
  };
  const { error } = await supabase.from('profiles').insert(row).select('id');
  if (error) {
    if (error.code === '23505') {
      const existing = await getOwnUser(uid);
      if (existing) return existing;
    }
    throw new Error(error.message);
  }
  const profile: UserProfile = {
    uid,
    name,
    email,
    createdAt: now,
    updatedAt: now,
    ...extras,
  };
  profileCache.set(uid, profile);
  ownProfileCache.set(uid, profile);
  return profile;
}

export async function getUser(uid: string): Promise<UserProfile | null> {
  if (profileCache.has(uid)) return profileCache.get(uid) ?? null;
  const { data, error } = await supabase
    .from('profiles')
    .select(PUBLIC_PROFILE_COLUMNS)
    .eq('id', uid)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const profile = data ? mapProfile(data as ProfileRow) : null;
  profileCache.set(uid, profile);
  return profile;
}

export async function getOwnUser(uid: string): Promise<UserProfile | null> {
  if (ownProfileCache.has(uid)) return ownProfileCache.get(uid) ?? null;
  const { data, error } = await supabase.rpc('get_my_profile');
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as ProfileRow | null;
  if (!row || row.id !== uid) return null;
  const profile = mapProfile(row);
  profileCache.set(uid, profile);
  ownProfileCache.set(uid, profile);
  return profile;
}

export async function getUserByUsername(username: string): Promise<UserProfile | null> {
  const name = username.trim().toLowerCase().replace(/^@+/, '');
  if (!name) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select(PUBLIC_PROFILE_COLUMNS)
    .ilike('username', name)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const profile = mapProfile(data as ProfileRow);
  profileCache.set(profile.uid, profile);
  return profile;
}

export async function ensureUser(authUser: AuthUser) {
  const pending = takePendingSignupProfile();
  const existing = await getOwnUser(authUser.uid);
  const email = authUser.email || '';

  if (existing) {
    const patch: ProfileUpdates & { email?: string } = {};
    if (email && existing.email !== email) patch.email = email;
    if (pending) {
      patch.name = pending.name;
      if (pending.birthday) patch.birthday = pending.birthday;
    }
    if (Object.keys(patch).length === 0) return existing;

    const updated = await updateUser(authUser.uid, patch);
    return updated ?? existing;
  }

  return createUser(authUser.uid, pending?.name || defaultName(authUser.uid), email, {
    birthday: pending?.birthday,
  });
}

export async function updateUser(uid: string, updates: ProfileUpdates & { email?: string }) {
  const patch = { ...columnsFromUpdates(updates), updated_at: new Date().toISOString() };
  const { error } = await supabase.from('profiles').update(patch).eq('id', uid);
  if (error) {
    if (error.code === '23505') throw new Error('That username is taken. Try another one.');
    throw new Error(error.message);
  }
  profileCache.delete(uid);
  ownProfileCache.delete(uid);
  return getOwnUser(uid);
}

export async function listUsers(excludeUid: string, max = 50) {
  const { data, error } = await supabase
    .from('profiles')
    .select(PUBLIC_PROFILE_COLUMNS)
    .neq('id', excludeUid)
    .order('created_at', { ascending: false })
    .limit(max);
  if (error) throw new Error(error.message);
  return (data as ProfileRow[]).map(mapProfile);
}

export async function searchUsers(term: string, excludeUid: string) {
  const needle = term.trim().toLowerCase().replace(/^@+/, '');
  if (!needle) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select(PUBLIC_PROFILE_COLUMNS)
    .neq('id', excludeUid)
    .limit(500);
  if (error) throw new Error(error.message);

  return (data as ProfileRow[])
    .map(mapProfile)
    .filter((profile) => {
      const name = (profile.name || '').toLowerCase();
      const username = (profile.username || '').toLowerCase();
      return username.includes(needle) || name.includes(needle);
    })
    .sort((a, b) => {
      const score = (profile: UserProfile) => {
        const username = (profile.username || '').toLowerCase();
        const name = (profile.name || '').toLowerCase();
        if (username === needle || name === needle) return 0;
        if (username.startsWith(needle) || name.startsWith(needle)) return 1;
        return 2;
      };
      return score(a) - score(b);
    })
    .slice(0, 20);
}

export function primeProfile(profile: UserProfile | null) {
  if (profile) profileCache.set(profile.uid, profile);
}
