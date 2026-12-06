import { redirect } from 'next/navigation';
import BroadcastChannels from '@/components/Chat/BroadcastChannels';
import { fetchBroadcastChannels } from '@/lib/broadcastQueries';
import { getServerSession } from '@/lib/serverSession';

export default async function ChannelsPage() {
  const { client, user } = await getServerSession();
  if (!user) redirect('/auth/login');
  const channels = await fetchBroadcastChannels(client, user.uid).catch(() => []);
  return <BroadcastChannels initialChannels={channels} user={user} />;
}
