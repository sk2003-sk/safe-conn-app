import { supabase, uniqueChannel } from './supabase';
import type { Post, UserProfile } from '@/types';

import { fetchPosts } from './postQueries';

export function listenToPosts(
  onData: (posts: Post[]) => void,
  onError?: (error: Error) => void,
  hasServerPosts = false,
) {
  let active = true;
  let catchUp: ReturnType<typeof setTimeout> | undefined;
  const load = () => {
    clearTimeout(catchUp);
    return fetchPosts(supabase)
      .then((posts) => {
        if (active) onData(posts);
      })
      .catch((error) => {
        if (active) onError?.(error instanceof Error ? error : new Error('Could not load posts.'));
      });
  };

  // Reconcile with writes between the SSR snapshot and the Realtime subscription.
  // When the server has rendered posts, let the first paint finish before refetching the feed.
  if (hasServerPosts) catchUp = setTimeout(load, 1500);
  else void load();

  const channel = uniqueChannel('posts')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments' }, load)
    .subscribe();

  return () => {
    active = false;
    clearTimeout(catchUp);
    void supabase.removeChannel(channel);
  };
}

export function listenToUserPosts(
  userId: string,
  onData: (posts: Post[]) => void,
  onError?: (error: Error) => void,
) {
  let active = true;
  const load = () =>
    fetchPosts(supabase, userId)
      .then((posts) => {
        if (active) onData(posts);
      })
      .catch((error) => {
        if (active) onError?.(error instanceof Error ? error : new Error('Could not load posts.'));
      });

  void load();

  const channel = uniqueChannel('user-posts')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'posts', filter: `user_id=eq.${userId}` },
      load,
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments' }, load)
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function deletePost(postId: string) {
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) throw new Error(error.message);
}

export async function createPost(payload: {
  caption: string;
  fileUrl?: string | null;
  fileType?: string | null;
  moderationImages: string[];
}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in again to publish.');
  const response = await fetch('/api/publish', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ kind: 'post', caption: payload.caption, fileUrl: payload.fileUrl ?? null,
      fileType: payload.fileType ?? null, moderationImages: payload.moderationImages }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message || 'Could not publish that post.') as Error & { flagged?: boolean; reasons?: string[] };
    error.flagged = Boolean(data?.flagged);
    error.reasons = Array.isArray(data?.reasons) ? data.reasons : [];
    throw error;
  }
}

export async function toggleLike(post: Post, user: UserProfile, liked: boolean) {

  if (liked) {
    const { error } = await supabase
      .from('post_likes')
      .delete()
      .eq('post_id', post.id)
      .eq('user_id', user.uid);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase
    .from('post_likes')
    .insert({ post_id: post.id, user_id: user.uid });
  if (error) throw new Error(error.message);
}

export async function addComment(post: Post, user: UserProfile, comment: string) {
  const text = comment.trim();
  const { data, error } = await supabase.from('post_comments').insert({
    post_id: post.id,
    user_id: user.uid,
    body: text,
  }).select('id,created_at').single();
  if (error) throw new Error(error.message);
  return { id: data.id, createdAt: data.created_at };
}
