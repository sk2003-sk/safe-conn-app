import { redirect } from 'next/navigation';
import ReelsFeed from '@/components/Post/ReelsFeed';
import { fetchReels } from '@/lib/postQueries';
import { getServerSession } from '@/lib/serverSession';

export default async function ReelsPage() {
  const { client, user } = await getServerSession();
  if (!user) redirect('/auth/login');

  const reels = await fetchReels(client).catch(() => []);
  return <ReelsFeed initialUser={user} initialPosts={reels} />;
}
