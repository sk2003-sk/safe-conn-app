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

export default function ExploreGrid({ initialPosts }: { initialPosts: ExplorePost[] | null }) {
  const user = useAuthStore((state) => state.user);
  const [term, setTerm] = useState('');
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
    if (needle.length < 2) {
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

  const showPeople = term.trim().length >= 2;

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
              placeholder="Search people by name or username"
              aria-label="Search people"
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
        ) : posts.length === 0 ? (
          <div className="feed-card">
            <div className="rail-empty">No posts to explore yet. Be the first to share something.</div>
          </div>
        ) : (
          <div className="explore-grid">
            {posts.map((post) => (
              <Link key={post.id} href={`/p/${post.id}`} className="explore-tile" title={post.caption || 'Open post'}>
                {post.fileType === 'image' && post.fileUrl ? (
                  <img src={post.fileUrl} alt={post.caption || 'Post image'} loading="lazy" />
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
