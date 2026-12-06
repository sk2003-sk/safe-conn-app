import type { SupabaseClient } from '@supabase/supabase-js';
import type { Post, PostComment } from '@/types';
import { rankHashtags } from './trendingHashtags.mjs';

export const POST_SELECT = `
  id, user_id, caption, file_url, file_type, created_at,
  author:profiles!posts_user_id_fkey(name, username, avatar_url),
  post_likes(user_id),
  post_comments(id, user_id, body, created_at, author:profiles!post_comments_user_id_fkey(name, username, avatar_url))
`;

export interface PostRow {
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
        author: { name: string; username: string | null; avatar_url: string | null } | null;
      }[]
    | null;
}

export function mapPost(row: PostRow): Post {
  const comments: PostComment[] = [...(row.post_comments ?? [])]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((entry) => ({
      id: entry.id,
      userId: entry.user_id,
      name: entry.author?.name,
      username: entry.author?.username ?? undefined,
      avatarUrl: entry.author?.avatar_url,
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

export async function fetchPosts(client: SupabaseClient, userId?: string): Promise<Post[]> {
  let query = client
    .from('posts')
    .select(POST_SELECT)
    .order('created_at', { ascending: false })
    .limit(200);
  if (userId) query = query.eq('user_id', userId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as PostRow[]).map(mapPost);
}

export async function fetchReels(client: SupabaseClient): Promise<Post[]> {
  const { data, error } = await client.from('posts')
    .select(POST_SELECT)
    .eq('file_type', 'video')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as PostRow[]).map(mapPost);
}

export async function fetchPost(client: SupabaseClient, postId: string): Promise<Post | null> {
  const { data, error } = await client.from('posts')
    .select(POST_SELECT)
    .eq('id', postId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ? mapPost(data as unknown as PostRow) : null;
}

export async function fetchPostsByIds(client: SupabaseClient, ids: string[]): Promise<Post[]> {
  const { data, error } = await client.from('posts').select(POST_SELECT).in('id', ids);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as PostRow[]).map(mapPost);
}

export interface ExplorePost {
  id: string;
  caption: string;
  fileUrl: string | null;
  fileType: string | null;
  createdAt: string;
  likesCount: number;
  commentsCount: number;
}

export async function fetchExplorePosts(client: SupabaseClient): Promise<ExplorePost[]> {
  const { data, error } = await client.from('posts')
    .select('id,caption,file_url,file_type,created_at,likes:post_likes(count),comments:post_comments(count)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []).map(({ id, caption, file_url, file_type, created_at, likes, comments }) => ({
    id, caption, fileUrl: file_url, fileType: file_type, createdAt: created_at,
    likesCount: likes?.[0]?.count ?? 0, commentsCount: comments?.[0]?.count ?? 0,
  }));
}

export async function fetchLikedPostTopics(client: SupabaseClient, userId: string): Promise<string[]> {
  const { data: likes, error: likeError } = await client.from('post_likes').select('post_id')
    .eq('user_id', userId).order('created_at', { ascending: false }).limit(100);
  if (likeError) throw new Error(likeError.message);
  const ids = [...new Set((likes ?? []).map(({ post_id }) => post_id))];
  if (!ids.length) return [];
  const { data: posts, error: postError } = await client.from('posts').select('caption').in('id', ids);
  if (postError) throw new Error(postError.message);
  return rankHashtags((posts ?? []).map(({ caption }) => caption)).slice(0, 5).map(({ tag }) => tag);
}
