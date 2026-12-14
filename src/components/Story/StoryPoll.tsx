'use client';

import { useCallback, useEffect, useState } from 'react';
import type { StoryPollSticker } from '@/types';
import { supabase } from '@/lib/supabase';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface PollResults {
  counts: number[];
  myVote: number | null;
  total: number;
}

export default function StoryPoll({
  storyId, stickerIndex, sticker, isOwner, onInteract,
}: {
  storyId: string;
  stickerIndex: number;
  sticker: StoryPollSticker;
  isOwner: boolean;
  onInteract: () => void;
}) {
  const [results, setResults] = useState<PollResults | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    const { data, error } = await supabase.rpc('story_poll_results', {
      story_id_input: storyId,
      sticker_index_input: stickerIndex,
    });
    if (error) throw new Error(error.message);
    const value = data as PollResults | null;
    if (!value || !Array.isArray(value.counts)) throw new Error('Poll results are unavailable.');
    setResults(value);
    setMessage('');
  }, [storyId, stickerIndex]);

  useEffect(() => {
    let active = true;
    void refresh().catch(() => { if (active) setMessage('Poll results are unavailable.'); });
    return () => { active = false; };
  }, [refresh]);

  const vote = async (optionIndex: number) => {
    if (busy || isOwner) return;
    onInteract();
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('vote_story_poll', {
        story_id_input: storyId,
        sticker_index_input: stickerIndex,
        option_index_input: optionIndex,
      });
      if (error) throw new Error(error.message);
      await refresh();
    } catch {
      setMessage('Your vote could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="story-poll-sticker" style={{ left: `${sticker.x}%`, top: `${sticker.y}%` }}
      onClick={(event) => event.stopPropagation()}>
      <strong className="story-poll-question">{sticker.question}</strong>
      {sticker.options.map((option, index) => {
        const count = results?.counts[index] ?? 0;
        const percentage = results?.total ? Math.round(count * 100 / results.total) : 0;
        const selected = results?.myVote === index;
        return (
          <button key={index} type="button" className={`story-poll-option${selected ? ' selected' : ''}`}
            onClick={() => void vote(index)} disabled={busy || isOwner || !results}
            aria-label={`${option}, ${percentage}% of votes${selected ? ', your vote' : ''}`}>
            <span className="story-poll-option-fill" style={{ width: `${percentage}%` }} />
            <span className="story-poll-option-label">{option}</span>
            {results?.myVote != null || isOwner ? <span className="story-poll-option-percent">{percentage}%</span> : null}
          </button>
        );
      })}
      {!results && !message ? <LoadingSkeleton kind="button" label="Loading poll results" /> : <span className="story-poll-total" aria-live="polite">
        {message || `${results?.total ?? 0} vote${results?.total === 1 ? '' : 's'}`}
      </span>}
    </div>
  );
}
