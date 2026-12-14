import { redirect } from 'next/navigation';
import PostsFeed from '@/components/Post/PostsFeed';
import { fetchPosts } from '@/lib/postQueries';
import { fetchStories } from '@/lib/storyQueries';
import { getServerIdentity, getServerSession } from '@/lib/serverSession';

export default async function PostsPage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');

  const [{ user }, posts, following, stories] = await Promise.all([
    getServerSession(),
    fetchPosts(client).catch(() => null),
    client.from('follows').select('following_id').eq('follower_id', uid),
    fetchStories(client).catch(() => null),
  ]);
  if (!user) redirect('/auth/login');
  const followingIds = following.data?.map(({ following_id }) => following_id) ?? null;
  const visibleAuthors = new Set([user.uid, ...(followingIds ?? [])]);
  const initialPosts = followingIds ? posts?.filter((post) => visibleAuthors.has(post.userId)) ?? null : null;

  return <PostsFeed key={user.uid} initialUser={user} initialPosts={initialPosts} initialFollowingIds={followingIds} initialStories={stories} initialNow={Date.now()} />;
}
