'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSavedPosts } from '@/contexts/SavedPostsContext';
import PostCard from '@/components/Post/PostCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { fetchPostsByIds } from '@/lib/postQueries';
import { supabase } from '@/lib/supabase';
import type { Post } from '@/types';

const PAGE_SIZE = 24;

export default function SavedPage() {
  const { ids, ready, toggle } = useSavedPosts();
  const [requestedPage, setPage] = useState(0);
  const page = Math.min(requestedPage, Math.max(0, Math.ceil(ids.length / PAGE_SIZE) - 1));
  const pageKey = ids.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).join(',');
  const [result, setResult] = useState<{ key: string; posts: Post[] | null }>();
  const [attempt, retry] = useState(0);

  useEffect(() => {
    if (!pageKey) return;
    let active = true;
    const load = () => {
      void fetchPostsByIds(supabase, pageKey.split(','))
        .then((posts) => { if (active) setResult({ key: pageKey, posts }); })
        .catch(() => { if (active) setResult({ key: pageKey, posts: null }); });
    };
    load();
    window.addEventListener('focus', load);
    return () => { active = false; window.removeEventListener('focus', load); };
  }, [pageKey, attempt]);

  const current = result?.key === pageKey ? result : undefined;
  const posts = new Map(current?.posts?.map((post) => [post.id, post]));
  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Saved posts</h1>
          <p>Private to your account and synced across your devices.</p>
        </header>
        {!ready || (pageKey && !current) ? <p className="rail-empty" role="status">Loading saved posts…</p>
          : !pageKey ? <div className="feed-card">
            <EmptyState icon="bookmark" title="Nothing saved yet"
              hint="Use the bookmark button on any post to find it here later."
              action={<Link href="/explore" className="btn btn-ghost">Explore posts</Link>} />
          </div>
          : current?.posts === null ? <div className="feed-card">
            <p className="rail-empty" role="alert">Could not load saved posts.</p>
            <button type="button" className="btn btn-ghost" onClick={() => { setResult(undefined); retry(attempt + 1); }}>
              Try again
            </button>
          </div>
          : pageKey.split(',').map((id) => {
            const post = posts.get(id);
            return post ? <PostCard key={id} post={post} /> : (
              <div className="feed-card saved-unavailable" key={id}>
                <span>This post is unavailable.</span>
                <button type="button" className="link-btn" onClick={() => toggle(id)}>Remove bookmark</button>
              </div>
            );
          })}
        {ids.length > PAGE_SIZE ? (
          <nav className="people-pagination" aria-label="Saved post pages">
            {page > 0 ? <button type="button" className="btn btn-ghost" onClick={() => setPage(page - 1)}>Previous</button> : null}
            <span>Page {page + 1}</span>
            {(page + 1) * PAGE_SIZE < ids.length ? <button type="button" className="btn btn-ghost" onClick={() => setPage(page + 1)}>Next</button> : null}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
