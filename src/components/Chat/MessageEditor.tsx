'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { editMessage } from '@/lib/chatService';

export function MessageEditor({ chatId, id, initialText, initialEditedAt, onSave, onClose }: {
  chatId: string;
  id: string;
  initialText: string;
  initialEditedAt: string | null;
  onSave: (text: string, editedAt: string, expectedEdit: string | null) => void;
  onClose: () => void;
}) {
  const [base] = useState({ text: initialText, editedAt: initialEditedAt });
  const [text, setText] = useState(initialText);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { input.current?.focus(); }, []);

  const nextText = text.trim();
  const canSave = !saving && Boolean(nextText) && nextText !== base.text.trim() && nextText.length <= 4000;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError('');
    try {
      const edit = await editMessage(chatId, id, base.editedAt, nextText);
      onSave(edit.text, edit.editedAt, base.editedAt);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the edit. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="message-editor" onSubmit={submit}
      onKeyDown={(event) => { if (event.key === 'Escape' && !saving) onClose(); }}>
      <textarea ref={input} value={text} rows={3} maxLength={4000} aria-label="Edit message text"
        onChange={(event) => setText(event.target.value)} disabled={saving} />
      {error ? <p role="alert">{error}</p> : null}
      <div>
        <button type="button" className="btn btn-ghost" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={!canSave}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  );
}
