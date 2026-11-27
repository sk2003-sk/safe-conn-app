import { supabase, uniqueChannel } from './supabase';
import { createNotification } from './notificationService';
import type { Follow, UserProfile } from '@/types';

interface FollowRow {
  follower_id: string;
  following_id: string;
  created_at: string;
}

function mapFollow(row: FollowRow): Follow {
  return {
    id: `${row.follower_id}_${row.following_id}`,
    followerId: row.follower_id,
    followingId: row.following_id,
    createdAt: row.created_at,
  };
}

export async function followUser(actor: UserProfile, targetUid: string) {
  if (!actor.uid || actor.uid === targetUid) return;
  const { error } = await supabase
    .from('follows')
    .upsert(
      { follower_id: actor.uid, following_id: targetUid },
      { onConflict: 'follower_id,following_id', ignoreDuplicates: true },
    );
  if (error) throw new Error(error.message);

  const handle = actor.username ? `@${actor.username}` : actor.name;
  createNotification(targetUid, 'follow', `${handle} started following you.`, {
    username: actor.username,
  }).catch((notifyError) => console.error('Could not create follow notification', notifyError));
}

export async function unfollowUser(followerId: string, followingId: string) {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('following_id', followingId);
  if (error) throw new Error(error.message);
}

function listenByColumn(column: 'follower_id' | 'following_id', uid: string, onData: (items: Follow[]) => void, onError?: (error: Error) => void) {
  let active = true;

  const load = () =>
    supabase
      .from('follows')
      .select('*')
      .eq(column, uid)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          onError?.(new Error(error.message));
          return;
        }
        onData(((data ?? []) as FollowRow[]).map(mapFollow));
      });

  void load();

  const channel = uniqueChannel(`follows-${column}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'follows', filter: `${column}=eq.${uid}` },
      load,
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export function listenToFollowing(
  uid: string,
  onData: (items: Follow[]) => void,
  onError?: (error: Error) => void,
) {
  return listenByColumn('follower_id', uid, onData, onError);
}

export function listenToFollowers(
  uid: string,
  onData: (items: Follow[]) => void,
  onError?: (error: Error) => void,
) {
  return listenByColumn('following_id', uid, onData, onError);
}

export function listenIsFollowing(
  followerId: string,
  followingId: string,
  onData: (following: boolean) => void,
  onError?: (error: Error) => void,
) {
  let active = true;

  const load = () =>
    supabase
      .from('follows')
      .select('follower_id')
      .eq('follower_id', followerId)
      .eq('following_id', followingId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          onError?.(new Error(error.message));
          return;
        }
        onData(Boolean(data));
      });

  void load();

  const channel = uniqueChannel('is-following')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'follows', filter: `follower_id=eq.${followerId}` },
      load,
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}
