import { redirect } from 'next/navigation';
import ExploreGrid from '@/components/Post/ExploreGrid';
import { fetchExplorePosts, fetchLikedPostTopics } from '@/lib/postQueries';
import { getServerIdentity } from '@/lib/serverSession';

export default async function ExplorePage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');

  const [posts, preferredTopics] = await Promise.all([
    fetchExplorePosts(client).catch(() => null),
    fetchLikedPostTopics(client, uid).catch(() => []),
  ]);
  return <ExploreGrid key={uid} initialPosts={posts} preferredTopics={preferredTopics} />;
}
