'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { changeGroupPhoto, getChat, manageGroupChat, type GroupAction } from '@/lib/chatService';
import { GROUP_PHOTO_INPUT_LIMIT, GROUP_PHOTO_TYPES, groupPhotoUrl } from '@/lib/groupPhoto';
import { searchUsers } from '@/lib/userService';
import { toast } from '@/store/useToast';
import type { Chat, UserProfile } from '@/types';

export function GroupDetailsDialog({ chat, viewerId, profiles, onChange, onLeave, onClose }: {
  chat: Chat;
  viewerId: string;
  profiles: Record<string, UserProfile | null>;
  onChange: (chat: Chat | null) => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const adminIds = chat.groupAdminIds ?? [];
  const isAdmin = adminIds.includes(viewerId);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<UserProfile[]>([]);
  const [searchStatus, setSearchStatus] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<{ action: GroupAction; text: string; label: string } | null>(null);
  const query = term.trim();
  const draft = nameDraft ?? chat.title ?? '';
  const matches = results.filter((person) => !chat.participants.includes(person.uid));

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);

  useEffect(() => {
    if (!isAdmin || query.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      void searchUsers(query, viewerId).then((people) => {
        if (!active) return;
        setResults(people);
        setSearchStatus('');
      }).catch(() => { if (active) setSearchStatus('Could not search people. Try again.'); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [isAdmin, query, viewerId]);

  function close() {
    dialog.current?.close();
    onClose();
  }

  async function run(action: GroupAction) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      await manageGroupChat(chat.id, action);
      if (action.type === 'leave') {
        dialog.current?.close();
        onLeave();
        return;
      }
      onChange(await getChat(chat.id));
      if (action.type === 'rename') setNameDraft(null);
      if (action.type === 'add') {
        setTerm('');
        setResults([]);
      }
      setConfirmation(null);
      toast.success('Group updated.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not update the group. Try again.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim() && draft.trim() !== chat.title) void run({ type: 'rename', title: draft.trim() });
  }

  async function savePhoto(photo: File | null) {
    if (busy.current) return;
    setError('');
    if (photo && (!GROUP_PHOTO_TYPES.includes(photo.type) || photo.size > GROUP_PHOTO_INPUT_LIMIT)) {
      setError('Choose a JPEG, PNG, or WebP photo no larger than 2 MB.');
      return;
    }
    busy.current = true;
    setPending(true);
    try {
      await changeGroupPhoto(chat.id, photo);
      onChange(await getChat(chat.id));
      toast.success(photo ? 'Group photo updated.' : 'Group photo removed.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not update the group photo.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal chat-action-dialog group-details-dialog" aria-labelledby="group-details-title"
      onCancel={(event) => { event.preventDefault(); if (!busy.current) close(); }}>
      <div className="group-details-head">
        <h3 id="group-details-title">Group details</h3>
        <button type="button" className="btn btn-ghost" onClick={close} disabled={pending}>Close</button>
      </div>
      <div className="group-photo-controls">
        <Avatar name={chat.title ?? 'Group'} src={groupPhotoUrl(chat)} size={54} />
        {isAdmin ? <>
          <input type="file" ref={photoInput} hidden accept={GROUP_PHOTO_TYPES.join(',')} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void savePhoto(file);
          }} />
          <button type="button" className="btn btn-ghost" disabled={pending} onClick={() => photoInput.current?.click()}>
            {chat.groupPhotoVersion ? 'Change photo' : 'Add photo'}
          </button>
          {chat.groupPhotoVersion ? <button type="button" className="btn btn-ghost" disabled={pending}
            onClick={() => void savePhoto(null)}>Remove photo</button> : null}
        </> : null}
      </div>
      {isAdmin ? (
        <form className="group-rename" onSubmit={rename}>
          <label className="field-label" htmlFor="group-name">Group name</label>
          <div>
            <input id="group-name" className="input" maxLength={60} value={draft}
              onChange={(event) => setNameDraft(event.target.value)} disabled={pending} required />
            <button type="submit" className="btn btn-primary" disabled={pending || !draft.trim() || draft.trim() === chat.title}>Save</button>
          </div>
        </form>
      ) : <p>{chat.title}</p>}

      <h4>Members ({chat.participants.length})</h4>
      <ul className="group-details-members">
        {chat.participants.map((id) => {
          const profile = profiles[id];
          const name = id === viewerId ? 'You' : profile?.name || (profile?.username ? `@${profile.username}` : 'Group member');
          const admin = adminIds.includes(id);
          return (
            <li key={id}>
              <Avatar name={name} src={profile?.avatarUrl} size={30} />
              <span>{name}{admin ? <small>Admin</small> : null}</span>
              {isAdmin && id !== viewerId ? <div className="group-member-actions">
                <button type="button" className="btn btn-ghost" disabled={pending}
                  onClick={() => void run({ type: admin ? 'demote' : 'promote', memberId: id })}
                  aria-label={`${admin ? 'Remove admin role from' : 'Make admin'} ${name}`}>
                  {admin ? 'Remove admin' : 'Make admin'}
                </button>
                {!admin ? <button type="button" className="btn btn-ghost" disabled={pending}
                  aria-label={`Remove ${name} from group`} onClick={() => {
                    setError('');
                    setConfirmation({ action: { type: 'remove', memberId: id }, text: `Remove ${name} from the group?`, label: 'Remove member' });
                  }}>Remove</button> : null}
              </div> : null}
            </li>
          );
        })}
      </ul>

      {isAdmin && chat.participants.length < 32 ? <section className="group-add-people">
        <label className="field-label" htmlFor="group-add-person">Add people</label>
        <p>New members can see earlier messages and attachments in this group.</p>
        <input id="group-add-person" className="input" type="search" value={term} placeholder="Search by name or username"
          disabled={pending} onChange={(event) => {
            setTerm(event.target.value);
            setResults([]);
            setSearchStatus(event.target.value.trim().length >= 2 ? 'Searching…' : '');
          }} />
        {query.length >= 2 && !matches.length ? <p role="status">{searchStatus || 'No available people match.'}</p> : null}
        {matches.length ? <ul className="group-details-members">
          {matches.map((person) => <li key={person.uid}>
            <Avatar name={person.name} src={person.avatarUrl} size={30} />
            <span>{person.name}{person.username ? <small>@{person.username}</small> : null}</span>
            <button type="button" className="btn btn-ghost" disabled={pending} aria-label={`Add ${person.name} to group`}
              onClick={() => void run({ type: 'add', memberId: person.uid })}>Add</button>
          </li>)}
        </ul> : null}
      </section> : null}

      {confirmation ? <div className="group-confirm">
        <p>{confirmation.text}</p>
        <button type="button" className="btn btn-ghost" onClick={() => setConfirmation(null)} disabled={pending}>Cancel</button>
        <button type="button" className="btn btn-danger" onClick={() => void run(confirmation.action)} disabled={pending}>{confirmation.label}</button>
      </div> : <button type="button" className="btn btn-danger" disabled={pending} onClick={() => {
        setError('');
        setConfirmation({ action: { type: 'leave' }, text: 'Leave this group? A group admin can add you again.', label: 'Leave group' });
      }}>Leave group</button>}
      {error ? <p role="alert">{error}</p> : null}
    </dialog>
  );
}
