import { redirect } from 'next/navigation';
import BroadcastChannels from '@/components/Chat/BroadcastChannels';
import { fetchBroadcastChannels } from '@/lib/broadcastQueries';
import { getServerIdentity, getServerSession } from '@/lib/serverSession';

export default async function ChannelsPage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');
  const [{ user }, channels] = await Promise.all([getServerSession(), fetchBroadcastChannels(client, uid).catch(() => [])]);
  if (!user) redirect('/auth/login');
  return <BroadcastChannels initialChannels={channels} user={user} />;
}
