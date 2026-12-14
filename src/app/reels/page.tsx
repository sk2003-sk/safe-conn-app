import { redirect } from 'next/navigation';
import ReelsFeed from '@/components/Post/ReelsFeed';
import { fetchReels } from '@/lib/postQueries';
import { getServerIdentity, getServerSession } from '@/lib/serverSession';

export default async function ReelsPage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');
  const [{ user }, reels] = await Promise.all([getServerSession(), fetchReels(client).catch(() => [])]);
  if (!user) redirect('/auth/login');
  return <ReelsFeed initialUser={user} initialPosts={reels} />;
}
