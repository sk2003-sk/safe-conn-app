import type { SupabaseClient } from '@supabase/supabase-js';
import type { BroadcastChannel, BroadcastMessage } from '@/types';

interface ChannelRow {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  created_at: string;
  owner: { name: string; username: string | null } | null;
}

export async function fetchBroadcastChannels(client: SupabaseClient, viewerId: string): Promise<BroadcastChannel[]> {
  const [{ data: channels, error }, { data: memberships, error: membershipError }] = await Promise.all([
    client.from('broadcast_channels')
      .select('id,owner_id,name,description,created_at,owner:profiles!broadcast_channels_owner_id_fkey(name,username)')
      .order('created_at', { ascending: false }).limit(100),
    client.from('broadcast_channel_members').select('channel_id,role').eq('user_id', viewerId),
  ]);
  if (error) throw new Error(error.message);
  if (membershipError) throw new Error(membershipError.message);
  const memberRows = new Map((memberships ?? []).map((row) => [row.channel_id, row.role]));
  return ((channels ?? []) as unknown as ChannelRow[]).map((row) => {
    const role = memberRows.get(row.id);
    return {
      id: row.id,
      ownerId: row.owner_id,
      ownerName: row.owner?.name ?? 'Member',
      ownerUsername: row.owner?.username ?? undefined,
      name: row.name,
      description: row.description,
      createdAt: row.created_at,
      isOwner: role === 'owner',
      isJoined: Boolean(role),
    };
  });
}

export async function fetchBroadcastMessages(client: SupabaseClient, channelId: string): Promise<BroadcastMessage[]> {
  const { data, error } = await client.from('broadcast_messages')
    .select('id,sender_id,body,created_at,sender:profiles!broadcast_messages_sender_id_fkey(name)')
    .eq('channel_id', channelId)
    .order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return [...(data ?? [])].reverse().map((row) => ({
    id: row.id,
    senderId: row.sender_id,
    senderName: row.sender?.[0]?.name ?? 'Channel owner',
    body: row.body,
    createdAt: row.created_at,
  }));
}
