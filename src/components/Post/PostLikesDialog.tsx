'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/ui/Avatar';
import { Dialog } from '@/components/ui/Dialog';

const PAGE_SIZE = 30;

type LikeRow = {
  user_id: string;
  profile: { name: string; username: string | null; avatar_url: string | null } | null;
};

export function PostLikesDialog({ postId, onClose }: { postId: string; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<LikeRow[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const start = page * PAGE_SIZE;
    void supabase.from('post_likes')
      .select('user_id,profile:profiles!post_likes_user_id_fkey(name,username,avatar_url)')
      .eq('post_id', postId)
      .order('created_at', { ascending: false })
      .order('user_id')
      .range(start, start + PAGE_SIZE)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setError(Boolean(queryError));
        setRows((data ?? []) as unknown as LikeRow[]);
      });
    return () => { active = false; };
  }, [page, postId]);

  function goTo(next: number) {
    setRows(null);
    setError(false);
    setPage(next);
  }

  return (
    <Dialog title="Liked by" onClose={onClose} showAlertIcon={false}>
      <div className="post-sheet-list">
        {error ? <p role="alert">Could not load likes. Close and reopen the list to try again.</p>
          : !rows ? <LoadingSkeleton kind="people" label="Loading likes" />
          : rows.length === 0 ? <p>No likes here yet.</p>
          : rows.slice(0, PAGE_SIZE).map(({ user_id: uid, profile }) => {
            const name = profile?.name && !/^[^\s@]+@[^\s@]+$/.test(profile.name)
              ? profile.name : profile?.username || 'Member';
            return (
              <div className="follow-row" key={uid}>
                <Link href={`/profile/${profile?.username || uid}`} className="follow-person">
                  <Avatar name={name} src={profile?.avatar_url} size={34} />
                  <span>{profile?.username ? `@${profile.username}` : name}</span>
                </Link>
              </div>
            );
          })}
      </div>
      <div className="dialog-actions">
        {page > 0 ? <button type="button" className="btn btn-ghost" onClick={() => goTo(page - 1)}>Previous</button> : null}
        {rows && rows.length > PAGE_SIZE ? <button type="button" className="btn btn-ghost" onClick={() => goTo(page + 1)}>Next</button> : null}
        <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
      </div>
    </Dialog>
  );
}
