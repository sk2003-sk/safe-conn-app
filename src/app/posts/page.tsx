import { redirect } from 'next/navigation';
import PostsFeed from '@/components/Post/PostsFeed';
import { fetchPosts } from '@/lib/postQueries';
import { fetchStories } from '@/lib/storyQueries';
import { fetchNotes } from '@/lib/noteQueries';
import { getServerSession } from '@/lib/serverSession';

export default async function PostsPage() {
  const { client, user } = await getServerSession();
  if (!user) redirect('/auth/login');

  const [posts, following, stories, notes] = await Promise.all([
    fetchPosts(client).catch(() => null),
    client.from('follows').select('following_id').eq('follower_id', user.uid),
    fetchStories(client).catch(() => null),
    fetchNotes(client).catch(() => null),
  ]);
  const followingIds = following.data?.map(({ following_id }) => following_id) ?? null;
  const visibleAuthors = new Set([user.uid, ...(followingIds ?? [])]);
  const initialPosts = followingIds ? posts?.filter((post) => visibleAuthors.has(post.userId)) ?? null : null;

  return <PostsFeed key={user.uid} initialUser={user} initialPosts={initialPosts} initialFollowingIds={followingIds} initialStories={stories} initialNotes={notes} initialNow={Date.now()} />;
}
