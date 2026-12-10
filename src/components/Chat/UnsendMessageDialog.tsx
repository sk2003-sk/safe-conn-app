'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { unsendMessage } from '@/lib/chatService';
import { toast } from '@/store/useToast';

export function UnsendMessageDialog({ chatId, messageId, onUnsent, onClose }: {
  chatId: string;
  messageId: string;
  onUnsent: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [sending, setSending] = useState(false);
  const [cleanupPending, setCleanupPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);

  function close() {
    dialog.current?.close();
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setSending(true);
    setError('');
    try {
      const pending = await unsendMessage(chatId, messageId);
      onUnsent(messageId);
      if (pending) {
        setCleanupPending(true);
        setError('Message unsent. Retry to finish removing the private attachment.');
        return;
      }
      toast.success('Message unsent.');
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not unsend the message. Try again.');
    } finally {
      submitting.current = false;
      setSending(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal chat-action-dialog" aria-labelledby="unsend-message-title"
      onCancel={(event) => { event.preventDefault(); if (!submitting.current) close(); }}>
      <form onSubmit={submit}>
        <h3 id="unsend-message-title">Unsend message?</h3>
        {!cleanupPending ? <p>Remove this message for everyone in the conversation.</p> : null}
        {error ? <p role="alert">{error}</p> : null}
        <div className="dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={close} disabled={sending}>{cleanupPending ? 'Close' : 'Cancel'}</button>
          <button type="submit" className="btn btn-danger" disabled={sending}>
            {sending ? 'Removing…' : cleanupPending ? 'Retry attachment removal' : 'Unsend'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
