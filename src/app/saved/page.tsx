'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSavedPosts } from '@/contexts/SavedPostsContext';
import PostCard from '@/components/Post/PostCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { fetchPostsByIds } from '@/lib/postQueries';
import { supabase } from '@/lib/supabase';
import { toast } from '@/store/useToast';
import type { Post } from '@/types';

const PAGE_SIZE = 24;

export default function SavedPage() {
  const { ids, ready, toggle, collections, collectionFor, createCollection, moveToCollection } = useSavedPosts();
  const [selectedCollection, setSelectedCollection] = useState('All saved');
  const [newCollection, setNewCollection] = useState('');
  const [collectionBusy, setCollectionBusy] = useState(false);
  const visibleIds = selectedCollection === 'All saved' ? ids : ids.filter((id) => collectionFor(id) === selectedCollection);
  const [requestedPage, setPage] = useState(0);
  const page = Math.min(requestedPage, Math.max(0, Math.ceil(visibleIds.length / PAGE_SIZE) - 1));
  const pageKey = visibleIds.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).join(',');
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
  const addCollection = async () => {
    if (collectionBusy) return;
    setCollectionBusy(true);
    try {
      await createCollection(newCollection);
      setSelectedCollection(newCollection.trim());
      setNewCollection('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create collection.');
    } finally { setCollectionBusy(false); }
  };
  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Saved posts</h1>
          <p>Private to your account and synced across your devices.</p>
        </header>
        <section className="feed-card settings-options" aria-label="Bookmark collections">
          <label className="field-label" htmlFor="saved-collection">Collection</label>
          <select id="saved-collection" className="input" value={selectedCollection} onChange={(event) => { setSelectedCollection(event.target.value); setPage(0); }}>
            <option>All saved</option>
            {collections.map((collection) => <option key={collection}>{collection}</option>)}
          </select>
          <div className="comment-form" style={{ marginTop: 10 }}>
            <input className="comment-input" aria-label="New collection name" placeholder="Create a collection" maxLength={40} value={newCollection} onChange={(event) => setNewCollection(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void addCollection(); }} />
            <button type="button" className="btn btn-ghost" disabled={collectionBusy || !newCollection.trim()} onClick={() => void addCollection()}>{collectionBusy ? 'Creating…' : 'Create'}</button>
          </div>
        </section>
        {!ready || (pageKey && !current) ? <LoadingSkeleton kind="posts" label="Loading saved posts" />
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
            return post ? <div key={id}>
              <label className="settings-option" style={{ padding: '8px 12px' }}>
                <span>Collection</span>
                <select className="input" aria-label={`Collection for saved post ${id}`} value={collectionFor(id)} onChange={(event) => void moveToCollection(id, event.target.value)}>
                  {collections.map((collection) => <option key={collection}>{collection}</option>)}
                </select>
              </label>
              <PostCard post={post} />
            </div> : (
              <div className="feed-card saved-unavailable" key={id}>
                <span>This post is unavailable.</span>
                <button type="button" className="link-btn" onClick={() => toggle(id)}>Remove bookmark</button>
              </div>
            );
          })}
        {visibleIds.length > PAGE_SIZE ? (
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
