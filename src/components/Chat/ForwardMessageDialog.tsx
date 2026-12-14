'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { matchesConversation, type useChats } from '@/hooks/useChats';
import { forwardMessage, messageText } from '@/lib/chatService';
import { messageReplyExcerpt } from '@/lib/messageReply.mjs';
import { storyReplyBody } from '@/lib/storyTimeline.mjs';
import { toast } from '@/store/useToast';
import type { ChatMessage } from '@/types';

export function ForwardMessageDialog({ message, sourceChat, conversations, onClose }: {
  message: ChatMessage;
  sourceChat: string;
  conversations: ReturnType<typeof useChats>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const requests = useRef(new Map<string, string>());
  const submitting = useRef(false);
  const [term, setTerm] = useState('');
  const [selected, setSelected] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const { rows, loading, error: loadError } = conversations;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    field.current?.focus();
    return () => { element?.close(); };
  }, []);

  const query = term.trim().toLocaleLowerCase();
  const destinations = rows.filter(({ chat }) => chat.id !== sourceChat);
  const matches = query ? destinations.filter((row) => matchesConversation(row, query)) : destinations;
  const destination = matches.find(({ chat }) => chat.id === selected);
  const { text, isStoryReply } = storyReplyBody(messageText(message), message.aiResponse?.storyId, message.forwarded);

  function close() {
    dialog.current?.close();
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!destination || submitting.current) return;
    submitting.current = true;
    setSending(true);
    setError('');
    const request = requests.current.get(selected) ?? crypto.randomUUID();
    requests.current.set(selected, request);
    try {
      await forwardMessage(sourceChat, message.id, selected, request);
      toast.success('Message forwarded.');
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not forward the message. Try again.');
    } finally {
      submitting.current = false;
      setSending(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal chat-action-dialog forward-dialog" aria-labelledby="forward-message-title"
      onCancel={(event) => { event.preventDefault(); if (!submitting.current) close(); }}>
      <form onSubmit={submit}>
        <h3 id="forward-message-title">Forward message</h3>
        <p className="forward-message-preview">{messageReplyExcerpt(text, message.fileType, isStoryReply)}</p>
        <input ref={field} className="input" type="search" aria-label="Find a conversation"
          placeholder="Find a conversation" value={term} onChange={(event) => setTerm(event.target.value)} disabled={sending} />
        {matches.length ? (
          <fieldset className="forward-destinations">
            <legend>Send to</legend>
            {matches.map(({ chat, displayName }) => (
              <label key={chat.id}>
                <input type="radio" name="destination" checked={selected === chat.id} disabled={sending}
                  onChange={() => { setSelected(chat.id); setError(''); }} />
                {displayName}
              </label>
            ))}
          </fieldset>
        ) : loading ? <LoadingSkeleton kind="rows" label="Loading conversations" /> : <p role="status">{loadError ? 'Could not load conversations.'
          : destinations.length ? 'No conversations match your search.' : 'Start another conversation to forward this message.'}</p>}
        {error ? <p role="alert">{error}</p> : null}
        <div className="dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={close} disabled={sending}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={sending || !destination}>{sending ? 'Forwarding…' : 'Forward'}</button>
        </div>
      </form>
    </dialog>
  );
}
