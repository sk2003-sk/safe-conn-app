'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/store/useToast';
import type { Story } from '@/types';

export function StoryHighlightManager({ stories }: { stories: Story[] }) {
  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    const name = title.trim();
    if (!name || !selected.length || busy) return;
    setBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in to create a highlight.');
      const { error } = await supabase.from('story_highlights').insert({ user_id: user.id, title: name, story_ids: selected });
      if (error) throw new Error(error.code === '23505' ? 'A highlight with that name already exists.' : error.message);
      setTitle(''); setSelected([]);
      toast.success('Story highlight created.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create highlight.');
    } finally { setBusy(false); }
  };

  if (!stories.length) return null;
  return (
    <section className="feed-card settings-options" aria-label="Create a story highlight">
      <h2 className="card-title">Create a Highlight</h2>
      <p className="hint">Choose archived Stories to feature on your profile.</p>
      <input className="input" aria-label="Highlight name" placeholder="Highlight name" maxLength={40} value={title} onChange={(event) => setTitle(event.target.value)} />
      <div className="highlight-story-picker">
        {stories.map((story) => <label key={story.id}>
          <input type="checkbox" checked={selected.includes(story.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, story.id] : current.filter((id) => id !== story.id))} />
          <span>{new Date(story.createdAt).toLocaleDateString()}</span>
        </label>)}
      </div>
      <button type="button" className="btn btn-primary" disabled={busy || !title.trim() || !selected.length} onClick={() => void create()}>{busy ? 'Saving…' : 'Save Highlight'}</button>
    </section>
  );
}
