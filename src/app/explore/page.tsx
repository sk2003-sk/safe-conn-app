import { redirect } from 'next/navigation';
import ExploreGrid from '@/components/Post/ExploreGrid';
import { fetchPosts } from '@/lib/postQueries';
import { getServerSession } from '@/lib/serverSession';

export default async function ExplorePage() {
  const { client, user } = await getServerSession();
  if (!user) redirect('/auth/login');

  const posts = await fetchPosts(client).catch(() => null);
  return <ExploreGrid key={user.uid} initialPosts={posts} />;
}
