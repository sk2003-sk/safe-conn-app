import { supabase, uniqueChannel } from './supabase';
import type { Post, UserProfile } from '@/types';

import { fetchPosts, mapPost, POST_SELECT, type PostRow } from './postQueries';

export function listenToPosts(
  onData: (posts: Post[]) => void,
  onError?: (error: Error) => void,
) {
  let active = true;
  const load = () =>
    fetchPosts(supabase)
      .then((posts) => {
        if (active) onData(posts);
      })
      .catch((error) => {
        if (active) onError?.(error instanceof Error ? error : new Error('Could not load posts.'));
      });

  void load();

  const channel = uniqueChannel('posts')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments' }, load)
    .subscribe();

  return () => {
    active = false;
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

export async function getPost(postId: string) {
  const { data, error } = await supabase
    .from('posts')
    .select(POST_SELECT)
    .eq('id', postId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapPost(data as unknown as PostRow) : null;
}

export async function createPost(payload: {
  user: UserProfile;
  caption: string;
  fileUrl?: string | null;
  fileType?: string | null;
}) {
  const { error } = await supabase.from('posts').insert({
    user_id: payload.user.uid,
    caption: payload.caption,
    file_url: payload.fileUrl ?? null,
    file_type: payload.fileType ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function toggleLike(post: Post, user: UserProfile) {
  const liked = post.likes?.includes(user.uid);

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
  if (!text) return;

  const { error } = await supabase.from('post_comments').insert({
    post_id: post.id,
    user_id: user.uid,
    body: text,
  });
  if (error) throw new Error(error.message);
}
