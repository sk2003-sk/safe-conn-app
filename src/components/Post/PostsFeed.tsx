'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { listenToPosts } from '@/lib/postService';
import { listenToFollowing } from '@/lib/followService';
import { useAuthStore } from '@/store/useAuthStore';
import { useCreateUI } from '@/contexts/CreateContext';
import type { Note, Post, Story, UserProfile } from '@/types';
import { toast } from '@/store/useToast';
import StoryCarousel from '@/components/Story/StoryCarousel';
import NotesRail from '@/components/Note/NotesRail';
import PostCard from '@/components/Post/PostCard';
import { PeopleSuggestions } from '@/components/User/PeopleSuggestions';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';

export default function PostsFeed({
  initialUser,
  initialPosts,
  initialFollowingIds,
  initialStories,
  initialNotes,
  initialNow,
}: {
  initialUser: UserProfile;
  initialPosts: Post[] | null;
  initialFollowingIds: string[] | null;
  initialStories: Story[] | null;
  initialNotes: Note[] | null;
  initialNow: number;
}) {
  const currentUser = useAuthStore((state) => state.user);
  const user = currentUser ?? initialUser;
  const { openCreate } = useCreateUI();
  const [posts, setPosts] = useState<Post[]>(initialPosts ?? []);
  const [followingIds, setFollowingIds] = useState<string[] | null>(initialFollowingIds);
  const [loadingPosts, setLoadingPosts] = useState(initialPosts === null);

  useEffect(() => {
    const unsubscribe = listenToPosts(
      (items) => {
        setPosts(items);
        setLoadingPosts(false);
      },
      (error) => {
        console.error(error);
        toast.error('Could not load the feed.');
        setLoadingPosts(false);
      },
    );
    return () => unsubscribe();
  }, []);

  const userId = user.uid;
  useEffect(() => {
    return listenToFollowing(
      userId,
      (follows) => setFollowingIds(follows.map((entry) => entry.followingId)),
      (error) => {
        console.error(error);
        setFollowingIds([]);
      },
    );
  }, [userId]);

  const loading = loadingPosts || followingIds === null;
  const feed = posts.filter((post) => post.userId === userId || followingIds?.includes(post.userId));

  return (
    <div className="page feed-page">
      <div className="feed-column">
        <div className="feed-card feed-stories">
          <NotesRail initialNotes={initialNotes} initialUser={initialUser} />
          <StoryCarousel initialStories={initialStories} initialUser={initialUser} initialNow={initialNow} />
        </div>

        <button type="button" className="feed-card compose-cta" onClick={() => openCreate('post')}>
          <Avatar name={user?.name || 'Member'} size={36} src={user?.avatarUrl} />
          <span className="compose-cta-text">Share a photo or a moment…</span>
          <span className="compose-cta-icon">
            <Icon name="image" size={18} />
          </span>
        </button>

        {followingIds !== null && followingIds.length === 0 ? <PeopleSuggestions /> : null}

        {loading ? (
          <div className="empty">
            <span className="spinner dark" />
            <p style={{ marginTop: 10 }}>Loading the feed…</p>
          </div>
        ) : feed.length === 0 ? (
          <div className="feed-card">
            <EmptyState
              icon="users"
              title="Your feed is waiting"
              hint={
                followingIds && followingIds.length
                  ? 'The people you follow have not posted yet. Share something yourself.'
                  : 'Follow people to fill your feed, or share your first photo.'
              }
            />
            <div style={{ padding: '0 16px 18px', display: 'flex', justifyContent: 'center' }}>
              <Link href="/explore" className="btn btn-ghost">
                <Icon name="search" size={15} />
                Find people to follow
              </Link>
            </div>
          </div>
        ) : (
          feed.map((post) => <PostCard key={post.id} post={post} initialUser={initialUser} />)
        )}

        <p className="feed-footnote">
          <Icon name="shield" size={12} /> AI screening keeps the feed respectful.
        </p>
      </div>
    </div>
  );
}
