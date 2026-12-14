'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { toast } from '@/store/useToast';
import type { BroadcastChannel, BroadcastMessage, UserProfile } from '@/types';
import {
  createBroadcastChannel, joinBroadcastChannel, leaveBroadcastChannel, listenToBroadcastChannels,
  listenToBroadcastMessages, refreshBroadcastChannels, refreshBroadcastMessages, sendBroadcastMessage,
} from '@/lib/broadcastService';

export default function BroadcastChannels({ initialChannels, user }: { initialChannels: BroadcastChannel[]; user: UserProfile }) {
  const [channels, setChannels] = useState(initialChannels);
  const [selectedId, setSelectedId] = useState(initialChannels[0]?.id ?? '');
  const [snapshot, setSnapshot] = useState<{ channelId: string; items: BroadcastMessage[] }>();
  const [message, setMessage] = useState('');
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => listenToBroadcastChannels(user.uid, setChannels, (failure) => {
    console.error(failure);
    setError('Could not refresh channels.');
  }), [user.uid]);

  const selected = useMemo(() => channels.find((channel) => channel.id === selectedId) ?? null, [channels, selectedId]);
  const messages = snapshot?.channelId === selected?.id ? snapshot?.items : undefined;

  useEffect(() => {
    if (!selected?.isJoined) { setSnapshot(undefined); return; }
    setError('');
    const channelId = selected.id;
    return listenToBroadcastMessages(channelId, (items) => setSnapshot({ channelId, items }), (failure) => {
      console.error(failure);
      setError('Could not load channel messages.');
    });
  }, [selected?.id, selected?.isJoined]);

  async function refreshChannels() {
    const updated = await refreshBroadcastChannels(user.uid);
    setChannels(updated);
    return updated;
  }

  async function submitChannel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !channelName.trim()) return;
    setBusy(true);
    try {
      const id = await createBroadcastChannel(channelName, description);
      const updated = await refreshChannels();
      setSelectedId(updated.find((channel) => channel.id === id)?.id ?? id);
      setCreateOpen(false);
      setChannelName('');
      setDescription('');
      toast.success('Your broadcast channel is ready.');
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not create the channel.');
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await joinBroadcastChannel(selected.id);
      await refreshChannels();
      toast.success(`Joined ${selected.name}.`);
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not join the channel.');
    } finally { setBusy(false); }
  }

  async function leave() {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await leaveBroadcastChannel(selected.id);
      await refreshChannels();
      setSnapshot(undefined);
      toast.success(`Left ${selected.name}.`);
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not leave the channel.');
    } finally { setBusy(false); }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = message.trim();
    if (!selected?.isOwner || !body || busy) return;
    setBusy(true);
    try {
      await sendBroadcastMessage(selected.id, body);
      setSnapshot({ channelId: selected.id, items: await refreshBroadcastMessages(selected.id) });
      setMessage('');
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not publish the update.');
    } finally { setBusy(false); }
  }

  return (
    <main className="channels-page">
      <aside className="channels-rail">
        <header className="channels-rail-head"><div><h1>Channels</h1><p>Updates from people you follow</p></div>
          <button type="button" className="icon-btn" aria-label="Create a channel" onClick={() => setCreateOpen(true)}><Icon name="plus" size={18} /></button>
        </header>
        {error ? <p className="channels-error" role="status">{error}</p> : null}
        <div className="channels-list">
          {channels.length ? channels.map((channel) => (
            <button type="button" key={channel.id} className={`channel-row${selectedId === channel.id ? ' active' : ''}`} onClick={() => setSelectedId(channel.id)}>
              <Avatar name={channel.name} size={42} />
              <span className="channel-row-copy"><strong>{channel.name}</strong><small>{channel.ownerId === user.uid ? 'Your channel' : channel.ownerUsername ? `@${channel.ownerUsername}` : channel.ownerName}</small></span>
              {channel.isJoined ? <span className="channel-member-check" aria-label="Joined"><Icon name="check" size={14} /></span> : null}
            </button>
          )) : <div className="channels-empty-list"><Icon name="users" size={20} /><p>No channels yet.</p><button type="button" className="btn btn-ghost" onClick={() => setCreateOpen(true)}>Create a channel</button></div>}
        </div>
      </aside>

      <section className="channels-pane" aria-label="Broadcast channel">
        {!selected ? <div className="channels-empty-state"><Icon name="users" size={32} /><h2>Broadcast channels</h2><p>Create a channel or open one from your community.</p><button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>Create channel</button></div> : (
          <>
            <header className="channel-head"><Avatar name={selected.name} size={42} /><div className="channel-head-copy"><h2>{selected.name}</h2><p>{selected.description || `Updates from ${selected.ownerName}`}</p></div>
              {selected.isJoined && !selected.isOwner ? <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void leave()}>Joined · Leave</button> : null}
              {!selected.isJoined ? <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void join()}>Join channel</button> : null}
            </header>
            {selected.isJoined ? <>
              <div className="channel-stream" aria-live="polite">
                {messages === undefined && !error ? <LoadingSkeleton kind="messages" label="Loading channel messages" />
                  : messages?.length ? messages.map((entry) => <article className="channel-message" key={entry.id}>
                  <div className="channel-message-byline"><Avatar name={entry.senderName} size={30} /><strong>{entry.senderName}</strong><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time></div>
                  <p>{entry.body}</p>
                </article>) : <div className="channel-stream-empty"><Icon name="mail" size={22} /><p>No updates yet. New posts from the channel owner will appear here.</p></div>}
              </div>
              {selected.isOwner ? <form className="channel-compose" onSubmit={send}><textarea maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Share an update with your members…" aria-label="Channel update" />
                <div><span>{message.length}/2000 · Only you can publish</span><button type="submit" className="btn btn-primary" disabled={busy || !message.trim()}>Publish</button></div>
              </form> : <div className="channel-member-note"><Icon name="shield" size={14} /> Only the channel owner can publish updates.</div>}
            </> : <div className="channel-join-prompt"><Icon name="mail" size={26} /><h3>Join to see channel updates</h3><p>Channel posts are visible to members. Join to follow along.</p></div>}
          </>
        )}
      </section>

      {createOpen ? <div className="note-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>
        <section className="note-dialog channel-create-dialog" role="dialog" aria-modal="true" aria-labelledby="channel-dialog-title">
          <div className="note-dialog-heading"><div><h2 id="channel-dialog-title">Create a broadcast channel</h2><p>Share updates with members. Only you can publish.</p></div>
            <button type="button" className="icon-btn" onClick={() => setCreateOpen(false)} aria-label="Close"><Icon name="x" size={18} /></button></div>
          <form onSubmit={submitChannel}><label>Channel name<input maxLength={60} value={channelName} onChange={(event) => setChannelName(event.target.value)} required /></label>
            <label>Description <span>(optional)</span><textarea maxLength={200} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
            <div className="note-dialog-footer"><span>{channelName.length}/60</span><button type="submit" className="btn btn-primary" disabled={busy || !channelName.trim()}>{busy ? 'Creating…' : 'Create channel'}</button></div>
          </form>
        </section>
      </div> : null}
    </main>
  );
}
