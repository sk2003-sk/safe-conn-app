'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fetchExplorePosts, type ExplorePost } from '@/lib/postQueries';
import { supabase, uniqueChannel } from '@/lib/supabase';
import { searchUsers } from '@/lib/userService';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/store/useToast';
import type { UserProfile } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { FollowButton } from '@/components/User/FollowButton';
import { filterExplorePosts, matchesHashtag, rankExplorePosts, rankHashtags } from '@/lib/trendingHashtags.mjs';

export default function ExploreGrid({ initialPosts, preferredTopics }: { initialPosts: ExplorePost[] | null; preferredTopics: string[] }) {
  const user = useAuthStore((state) => state.user);
  const [term, setTerm] = useState('');
  const [mediaType, setMediaType] = useState<'all' | 'image' | 'video' | 'text'>('all');
  const [sort, setSort] = useState<'newest' | 'popular' | 'for-you'>('newest');
  const [people, setPeople] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [posts, setPosts] = useState<ExplorePost[] | null>(initialPosts);

  useEffect(() => {
    let active = true;
    let latestRequest = 0;
    const load = async () => {
      const request = ++latestRequest;
      try {
        const updated = await fetchExplorePosts(supabase);
        if (active && request === latestRequest) setPosts(updated);
      } catch (error) {
        if (active && request === latestRequest) {
          console.error(error);
          setPosts((current) => current ?? []);
          toast.error('Could not load Explore.');
        }
      }
    };
    if (!initialPosts) void load();
    const channel = uniqueChannel('explore')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, load)
      .subscribe((status) => { if (status === 'SUBSCRIBED') void load(); });
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [initialPosts]);

  useEffect(() => {
    if (!user) return;
    const needle = term.trim();
    if (needle.length < 2 || needle.startsWith('#')) {
      setPeople([]);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const found = await searchUsers(needle, user.uid);
        if (active) setPeople(found);
      } catch (searchError) {
        console.error(searchError);
        if (active) toast.error('Could not search people right now.');
      } finally {
        if (active) setSearching(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, user]);

  const normalizedTerm = term.trim();
  const topicSearch = normalizedTerm.startsWith('#') ? normalizedTerm.toLocaleLowerCase() : '';
  const showPeople = normalizedTerm.length >= 2 && !topicSearch;
  const trends = rankHashtags(posts?.map(({ caption }) => caption) ?? []);
  const topicPosts = topicSearch ? posts?.filter(({ caption }) => matchesHashtag(caption, topicSearch)) ?? [] : posts ?? [];
  const visiblePosts = filterExplorePosts(topicPosts, mediaType);
  const displayedPosts = sort === 'newest' ? visiblePosts
    : rankExplorePosts(visiblePosts, Date.now(), sort === 'for-you' ? preferredTopics : []);

  return (
    <div className="page explore-page">
      <div className="explore-col">
        <header className="explore-head">
          <h1>Explore</h1>
          <div className="explore-search">
            <Icon name="search" size={16} />
            <input
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Search people or #topics"
              aria-label="Search people or topics"
              autoComplete="off"
            />
            {term ? (
              <button type="button" className="icon-btn" onClick={() => setTerm('')} aria-label="Clear search">
                <Icon name="x" size={15} />
              </button>
            ) : null}
          </div>
          <Link href="/explore/people" className="btn btn-ghost explore-people-link">
            <Icon name="users" size={16} />
            All people
          </Link>
        </header>

        {posts !== null && trends.length > 0 && !showPeople ? <section className="feed-card explore-trends" aria-label="Trending topics">
          <div className="explore-trends-head"><h2>Trending topics</h2><span className="hint">From recent visible posts</span></div>
          <div className="explore-trend-list">{trends.map(({ tag, count }) => <button key={tag} type="button"
            className={`explore-trend${topicSearch === tag ? ' active' : ''}`} onClick={() => setTerm(tag)}>
            <strong>{tag}</strong><span>{count} {count === 1 ? 'post' : 'posts'}</span>
          </button>)}</div>
        </section> : null}

        {!showPeople ? <div className="explore-filters" aria-label="Filter Explore posts">
          <label>Media
            <select value={mediaType} onChange={(event) => setMediaType(event.target.value as typeof mediaType)}>
              <option value="all">All media</option><option value="image">Photos</option>
              <option value="video">Videos</option><option value="text">Text posts</option>
            </select>
          </label>
          <label>Sort
            <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
              <option value="newest">Newest</option><option value="popular">Popular</option><option value="for-you">For you</option>
            </select>
          </label>
        </div> : null}

        {showPeople ? (
          <section className="feed-card explore-people">
            {searching ? (
              <div className="rail-empty" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="spinner dark" /> Searching…
              </div>
            ) : people.length === 0 ? (
              <div className="rail-empty">No people found for “{term.trim()}”.</div>
            ) : (
              people.map((profile) => (
                <div className="follow-row" key={profile.uid}>
                  <Link href={`/profile/${profile.username || profile.uid}`} className="follow-person">
                    <Avatar name={profile.name} size={44} src={profile.avatarUrl} />
                    <span>
                      <span className="follow-name">
                        {profile.username ? `@${profile.username}` : profile.name}
                      </span>
                      <span className="follow-sub">{profile.name}</span>
                    </span>
                  </Link>
                  <FollowButton target={profile} />
                </div>
              ))
            )}
          </section>
        ) : posts === null ? (
          <div className="rail-empty" role="status">Loading Explore…</div>
        ) : visiblePosts?.length === 0 ? (
          <div className="feed-card">
            <div className="rail-empty">{topicSearch ? `No recent posts for ${topicSearch}.` : 'No posts to explore yet. Be the first to share something.'}</div>
          </div>
        ) : (
          <div className="explore-grid">
            {displayedPosts?.map((post) => (
              <Link key={post.id} href={`/p/${post.id}`} className="explore-tile" title={post.caption || 'Open post'}>
                {post.fileType === 'image' && post.fileUrl ? (
                  <img src={post.fileUrl} alt={post.caption || 'Post image'} loading="lazy" />
                ) : post.fileType === 'video' && post.fileUrl ? (
                  <video src={post.fileUrl} muted playsInline preload="none" aria-label={post.caption || 'Video post'} />
                ) : (
                  <span className="profile-grid-fallback">
                    <Icon name="image" size={20} />
                    <span>{post.caption || 'Text post'}</span>
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
