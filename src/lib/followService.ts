import { supabase, uniqueChannel } from './supabase';
import type { Follow } from '@/types';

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

export type FollowState = 'following' | 'requested' | 'none';

export async function requestFollow(targetUid: string): Promise<FollowState> {
  const { data, error } = await supabase.rpc('request_follow', { target_id_input: targetUid });
  if (error) throw new Error(error.message);
  return data === 'following' || data === 'requested' ? data : 'none';
}

export async function getFollowState(followerId: string, targetUid: string): Promise<FollowState> {
  const { data: following, error: followError } = await supabase.from('follows')
    .select('follower_id').eq('follower_id', followerId).eq('following_id', targetUid).maybeSingle();
  if (followError) throw new Error(followError.message);
  if (following) return 'following';
  const { data: request, error: requestError } = await supabase.from('follow_requests')
    .select('requester_id').eq('requester_id', followerId).eq('target_id', targetUid).maybeSingle();
  if (requestError) throw new Error(requestError.message);
  return request ? 'requested' : 'none';
}

export async function unfollowUser(followerId: string, followingId: string) {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('following_id', followingId);
  if (error) throw new Error(error.message);
}

export async function cancelFollowRequest(targetUid: string) {
  const { error } = await supabase.rpc('cancel_follow_request', { target_id_input: targetUid });
  if (error) throw new Error(error.message);
}

export async function acceptFollowRequest(requesterUid: string) {
  const { error } = await supabase.rpc('accept_follow_request', { requester_id_input: requesterUid });
  if (error) throw new Error(error.message);
}

export async function declineFollowRequest(requesterUid: string) {
  const { error } = await supabase.rpc('decline_follow_request', { requester_id_input: requesterUid });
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
