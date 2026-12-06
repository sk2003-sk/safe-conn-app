'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { deleteNote, listenToNotes, publishNote, refreshNotes } from '@/lib/noteService';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/store/useToast';
import type { Note, UserProfile } from '@/types';

const MAX_NOTE_LENGTH = 60;

export default function NotesRail({ initialNotes, initialUser }: { initialNotes: Note[] | null; initialUser: UserProfile }) {
  const currentUser = useAuthStore((state) => state.user);
  const user = currentUser ?? initialUser;
  const [notes, setNotes] = useState<Note[]>(initialNotes ?? []);
  const [editorOpen, setEditorOpen] = useState(false);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => listenToNotes(setNotes, (error) => {
    console.error(error);
    toast.error('Could not refresh notes.');
  }), []);

  const myNote = notes.find((note) => note.userId === user.uid);

  function openEditor() {
    setText(myNote?.text ?? '');
    setEditorOpen(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextText = text.trim();
    if (!nextText || nextText.length > MAX_NOTE_LENGTH || saving) return;
    setSaving(true);
    try {
      await publishNote(nextText);
      setNotes(await refreshNotes());
      toast.success('Your note is up to date.');
      setEditorOpen(false);
    } catch (error) {
      const failure = error as Error & { flagged?: boolean; reasons?: string[] };
      toast.error(failure.flagged ? `This note may break the community rules${failure.reasons?.length ? `: ${failure.reasons.join(', ')}` : '.'}` : failure.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeNote() {
    if (!myNote || saving) return;
    setSaving(true);
    try {
      await deleteNote(myNote.id);
      setNotes(await refreshNotes());
      setEditorOpen(false);
      toast.success('Note removed.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not remove your note.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="notes-rail" aria-label="Notes">
        <button type="button" className="note-person" onClick={openEditor} aria-label={myNote ? `Edit your note: ${myNote.text}` : 'Add a note'}>
          <span className="note-avatar-wrap">
            <Avatar name={user.name || 'You'} size={50} src={user.avatarUrl} />
            <span className="note-bubble note-bubble-own">{myNote?.text ?? 'Add note'}</span>
            {!myNote ? <span className="note-plus"><Icon name="plus" size={10} /></span> : null}
          </span>
          <span className="note-name">Your note</span>
        </button>
        {notes.filter((note) => note.userId !== user.uid).map((note) => (
          <div className="note-person" key={note.id} title={`${note.userName || 'Member'}: ${note.text}`}>
            <span className="note-avatar-wrap">
              <Avatar name={note.userName || note.username || 'Member'} size={50} src={note.avatarUrl} />
              <span className="note-bubble">{note.text}</span>
            </span>
            <span className="note-name">{note.userName || note.username || 'Member'}</span>
          </div>
        ))}
      </section>

      {editorOpen ? (
        <div className="note-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorOpen(false); }}>
          <section className="note-dialog" role="dialog" aria-modal="true" aria-labelledby="note-dialog-title">
            <div className="note-dialog-heading">
              <div><h2 id="note-dialog-title">{myNote ? 'Update your note' : 'Add a note'}</h2><p>Only people you follow who follow you back can see it. Notes disappear after 24 hours.</p></div>
              <button type="button" className="icon-btn" onClick={() => setEditorOpen(false)} aria-label="Close"><Icon name="x" size={18} /></button>
            </div>
            <form onSubmit={submit}>
              <textarea autoFocus maxLength={MAX_NOTE_LENGTH} value={text} onChange={(event) => setText(event.target.value)} placeholder="Share a thought…" aria-label="Note text" />
              <div className="note-dialog-footer"><span>{text.length}/{MAX_NOTE_LENGTH}</span><div>
                {myNote ? <button type="button" className="btn btn-ghost" onClick={() => void removeNote()} disabled={saving}>Remove</button> : null}
                <button type="submit" className="btn btn-primary" disabled={saving || !text.trim() || text.trim().length > MAX_NOTE_LENGTH}>{saving ? 'Saving…' : 'Share'}</button>
              </div></div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
