import { redirect } from 'next/navigation';
import ExploreGrid from '@/components/Post/ExploreGrid';
import { fetchExplorePosts } from '@/lib/postQueries';
import { getServerSession } from '@/lib/serverSession';

export default async function ExplorePage() {
  const { client, user } = await getServerSession();
  if (!user) redirect('/auth/login');

  const posts = await fetchExplorePosts(client).catch(() => null);
  return <ExploreGrid key={user.uid} initialPosts={posts} />;
}
