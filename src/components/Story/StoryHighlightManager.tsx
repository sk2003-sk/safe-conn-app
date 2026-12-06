'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/store/useToast';
import type { Story, StoryHighlight } from '@/types';

export function StoryHighlightManager({ stories, highlights }: { stories: Story[]; highlights: StoryHighlight[] }) {
  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSelected, setEditSelected] = useState<string[]>([]);
  const [items, setItems] = useState(highlights);
  const pickerStories = Array.from(new Map(
    [...stories, ...items.flatMap((highlight) => highlight.stories)].map((story) => [story.id, story]),
  ).values());

  const getOwnerId = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Sign in to manage Highlights.');
    return user.id;
  };

  const create = async () => {
    const name = title.trim();
    if (!name || !selected.length || busy) return;
    setBusy(true);
    try {
      const userId = await getOwnerId();
      const { data, error } = await supabase.from('story_highlights').insert({ user_id: userId, title: name, story_ids: selected }).select('id').single();
      if (error) throw new Error(error.code === '23505' ? 'A highlight with that name already exists.' : error.message);
      setItems((current) => [...current, { id: data.id, title: name, stories: pickerStories.filter(({ id }) => selected.includes(id)) }]);
      setTitle(''); setSelected([]);
      toast.success('Story highlight created.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create highlight.');
    } finally { setBusy(false); }
  };

  const saveEdit = async () => {
    const name = editTitle.trim();
    if (!editingId || !name || !editSelected.length || busy) return;
    setBusy(true);
    try {
      await getOwnerId();
      const { error } = await supabase.from('story_highlights').update({ title: name, story_ids: editSelected }).eq('id', editingId);
      if (error) throw new Error(error.code === '23505' ? 'A highlight with that name already exists.' : error.message);
      const storiesToSave = pickerStories.filter(({ id }) => editSelected.includes(id));
      setItems((current) => current.map((item) => item.id === editingId ? { ...item, title: name, stories: storiesToSave } : item));
      if (items.find(({ id }) => id === editingId)?.title === name) {
        toast.success('Highlight updated.');
      } else {
        toast.success('Highlight renamed and updated.');
      }
      setEditingId(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update highlight.');
    } finally { setBusy(false); }
  };

  const remove = async (highlight: StoryHighlight) => {
    if (busy || !window.confirm(`Remove “${highlight.title}” from your profile?`)) return;
    setBusy(true);
    try {
      await getOwnerId();
      const { error } = await supabase.from('story_highlights').delete().eq('id', highlight.id);
      if (error) throw new Error(error.message);
      setItems((current) => current.filter(({ id }) => id !== highlight.id));
      if (editingId === highlight.id) setEditingId(null);
      toast.success('Highlight removed.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not remove highlight.');
    } finally { setBusy(false); }
  };

  return (
    <section className="feed-card settings-options" aria-label="Manage story highlights">
      <h2 className="card-title">Story Highlights</h2>
      <p className="hint">Feature archived Stories on your profile. Edit titles and Stories or remove a Highlight.</p>
      {items.map((highlight) => <div className="highlight-manager-item" key={highlight.id}>
        {editingId === highlight.id ? <>
          <input className="input" aria-label="Edit highlight name" maxLength={40} value={editTitle} onChange={(event) => setEditTitle(event.target.value)} />
          <div className="highlight-story-picker">
            {pickerStories.map((story) => <label key={story.id}>
              <input type="checkbox" checked={editSelected.includes(story.id)} onChange={(event) => setEditSelected((current) => event.target.checked ? [...current, story.id] : current.filter((id) => id !== story.id))} />
              <span>{new Date(story.createdAt).toLocaleDateString()}</span>
            </label>)}
          </div>
          <div className="highlight-manager-actions">
            <button type="button" className="btn btn-primary" disabled={busy || !editTitle.trim() || !editSelected.length} onClick={() => void saveEdit()}>{busy ? 'Saving…' : 'Save changes'}</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setEditingId(null)}>Cancel</button>
          </div>
        </> : <>
          <strong>{highlight.title}</strong>
          <span className="hint">{highlight.stories.length} {highlight.stories.length === 1 ? 'Story' : 'Stories'}</span>
          <div className="highlight-manager-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setEditingId(highlight.id); setEditTitle(highlight.title); setEditSelected(highlight.stories.map(({ id }) => id)); }}>Edit</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void remove(highlight)}>Remove</button>
          </div>
        </>}
      </div>)}
      {stories.length ? <div className="highlight-manager-create">
        <h3 className="card-title">Create a Highlight</h3>
        <input className="input" aria-label="Highlight name" placeholder="Highlight name" maxLength={40} value={title} onChange={(event) => setTitle(event.target.value)} />
        <div className="highlight-story-picker">
          {stories.map((story) => <label key={story.id}>
            <input type="checkbox" checked={selected.includes(story.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, story.id] : current.filter((id) => id !== story.id))} />
            <span>{new Date(story.createdAt).toLocaleDateString()}</span>
          </label>)}
        </div>
        <button type="button" className="btn btn-primary" disabled={busy || !title.trim() || !selected.length} onClick={() => void create()}>{busy ? 'Saving…' : 'Save Highlight'}</button>
      </div> : null}
    </section>
  );
}
