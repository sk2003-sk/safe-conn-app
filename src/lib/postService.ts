import { supabase, uniqueChannel } from './supabase';
import { createNotification } from './notificationService';
import type { Post, PostComment, UserProfile } from '@/types';

const POST_SELECT = `
  id, user_id, caption, file_url, file_type, created_at,
  author:profiles!posts_user_id_fkey(name, username, avatar_url),
  post_likes(user_id),
  post_comments(id, user_id, body, created_at, author:profiles!post_comments_user_id_fkey(name))
`;

interface PostRow {
  id: string;
  user_id: string;
  caption: string;
  file_url: string | null;
  file_type: string | null;
  created_at: string;
  author: { name: string; username: string | null; avatar_url: string | null } | null;
  post_likes: { user_id: string }[] | null;
  post_comments:
    | {
        id: string;
        user_id: string;
        body: string;
        created_at: string;
        author: { name: string } | null;
      }[]
    | null;
}

function mapPost(row: PostRow): Post {
  const comments: PostComment[] = [...(row.post_comments ?? [])]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((entry) => ({
      userId: entry.user_id,
      name: entry.author?.name,
      comment: entry.body,
      createdAt: entry.created_at,
    }));

  return {
    id: row.id,
    userId: row.user_id,
    userName: row.author?.name,
    username: row.author?.username ?? undefined,
    avatarUrl: row.author?.avatar_url ?? null,
    caption: row.caption,
    fileUrl: row.file_url,
    fileType: row.file_type,
    createdAt: row.created_at,
    likes: (row.post_likes ?? []).map((like) => like.user_id),
    comments,
  };
}

async function fetchPosts(userId?: string): Promise<Post[]> {
  let query = supabase
    .from('posts')
    .select(POST_SELECT)
    .order('created_at', { ascending: false })
    .limit(200);
  if (userId) query = query.eq('user_id', userId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as PostRow[]).map(mapPost);
}

export function listenToPosts(
  onData: (posts: Post[]) => void,
  onError?: (error: Error) => void,
) {
  let active = true;
  const load = () =>
    fetchPosts()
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
    fetchPosts(userId)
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

  if (post.userId !== user.uid) {
    const handle = user.username ? `@${user.username}` : user.name;
    createNotification(post.userId, 'like', `${handle} liked your post.`, { postId: post.id }).catch(
      (notifyError) => console.error('Could not create like notification', notifyError),
    );
  }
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

  if (post.userId !== user.uid) {
    const handle = user.username ? `@${user.username}` : user.name;
    createNotification(post.userId, 'comment', `${handle} commented on your post.`, {
      postId: post.id,
    }).catch((notifyError) => console.error('Could not create comment notification', notifyError));
  }
}
