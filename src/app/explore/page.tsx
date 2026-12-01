import { redirect } from 'next/navigation';
import ExploreGrid from '@/components/Post/ExploreGrid';
import { fetchExplorePosts } from '@/lib/postQueries';
import { getServerIdentity } from '@/lib/serverSession';

export default async function ExplorePage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');

  const posts = await fetchExplorePosts(client).catch(() => null);
  return <ExploreGrid key={uid} initialPosts={posts} />;
}
