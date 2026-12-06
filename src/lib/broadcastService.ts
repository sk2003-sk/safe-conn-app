import { supabase, uniqueChannel } from './supabase';
import { fetchBroadcastChannels, fetchBroadcastMessages } from './broadcastQueries';
import type { BroadcastChannel, BroadcastMessage } from '@/types';

export function listenToBroadcastChannels(userId: string, onData: (channels: BroadcastChannel[]) => void, onError?: (error: Error) => void) {
  let active = true;
  const load = () => void fetchBroadcastChannels(supabase, userId).then((channels) => {
    if (active) onData(channels);
  }).catch((error) => {
    if (active) onError?.(error instanceof Error ? error : new Error('Could not load channels.'));
  });
  void load();
  const channel = uniqueChannel('broadcast-channels')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'broadcast_channels' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'broadcast_channel_members', filter: `user_id=eq.${userId}` }, load)
    .subscribe();
  return () => { active = false; void supabase.removeChannel(channel); };
}

export function listenToBroadcastMessages(channelId: string, onData: (messages: BroadcastMessage[]) => void, onError?: (error: Error) => void) {
  let active = true;
  const load = () => void fetchBroadcastMessages(supabase, channelId).then((messages) => {
    if (active) onData(messages);
  }).catch((error) => {
    if (active) onError?.(error instanceof Error ? error : new Error('Could not load channel messages.'));
  });
  void load();
  const channel = uniqueChannel(`broadcast:${channelId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'broadcast_messages', filter: `channel_id=eq.${channelId}` }, load)
    .subscribe();
  return () => { active = false; void supabase.removeChannel(channel); };
}

async function callChannelRpc<T>(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export function createBroadcastChannel(name: string, description: string) {
  return callChannelRpc<string>('create_broadcast_channel', { channel_name: name, channel_description: description });
}

export function refreshBroadcastChannels(userId: string) {
  return fetchBroadcastChannels(supabase, userId);
}

export function joinBroadcastChannel(channelId: string) {
  return callChannelRpc<boolean>('join_broadcast_channel', { channel_input: channelId });
}

export function leaveBroadcastChannel(channelId: string) {
  return callChannelRpc<boolean>('leave_broadcast_channel', { channel_input: channelId });
}

export function sendBroadcastMessage(channelId: string, body: string) {
  return publishBroadcast(channelId, body);
}

async function publishBroadcast(channelId: string, text: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in again to publish.');
  const response = await fetch('/api/publish', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ kind: 'broadcast', channelId, text }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Could not publish the channel update.');
  return data.id as string;
}

export function refreshBroadcastMessages(channelId: string) {
  return fetchBroadcastMessages(supabase, channelId);
}
