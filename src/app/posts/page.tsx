import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import PostsFeed from '@/components/Post/PostsFeed';
import { FeedComposer } from '@/components/Post/FeedComposer';
import StoryCarousel from '@/components/Story/StoryCarousel';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { fetchPosts } from '@/lib/postQueries';
import { fetchStories } from '@/lib/storyQueries';
import { getServerIdentity, getServerSession } from '@/lib/serverSession';

export default async function PostsPage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');

  const session = getServerSession();
  const stories = fetchStories(client).catch(() => null);
  const feed = Promise.all([
    session,
    fetchPosts(client).catch(() => null),
    client.from('follows').select('following_id').eq('follower_id', uid),
  ]);
  return (
    <div className="page feed-page">
      <div className="feed-column">
        <div className="feed-card feed-stories">
          <Suspense fallback={<LoadingSkeleton kind="stories" label="Loading stories" />}>
            <FeedStories session={session} stories={stories} />
          </Suspense>
        </div>
        <Suspense fallback={<div className="feed-card"><LoadingSkeleton kind="row" label="Loading the post composer" /></div>}>
          <LoadedComposer session={session} />
        </Suspense>
        <Suspense fallback={<LoadingSkeleton kind="posts" label="Loading posts" />}>
          <FeedPosts feed={feed} />
        </Suspense>
      </div>
    </div>
  );
}

async function LoadedComposer({ session }: { session: ReturnType<typeof getServerSession> }) {
  const { user } = await session;
  return user ? <FeedComposer initialUser={user} /> : null;
}

async function FeedStories({ session, stories }: {
  session: ReturnType<typeof getServerSession>;
  stories: Promise<Awaited<ReturnType<typeof fetchStories>> | null>;
}) {
  const [{ user }, initialStories] = await Promise.all([session, stories]);
  if (!user) return null;
  return <StoryCarousel initialUser={user} initialStories={initialStories} initialNow={Date.now()} />;
}

async function FeedPosts({ feed }: { feed: Promise<[
  Awaited<ReturnType<typeof getServerSession>>,
  Awaited<ReturnType<typeof fetchPosts>> | null,
  { data: { following_id: string }[] | null },
]> }) {
  const [{ user }, posts, following] = await feed;
  if (!user) redirect('/auth/login');
  const followingIds = following.data?.map(({ following_id }) => following_id) ?? null;
  const visibleAuthors = new Set([user.uid, ...(followingIds ?? [])]);
  const initialPosts = followingIds ? posts?.filter((post) => visibleAuthors.has(post.userId)) ?? null : null;

  return <PostsFeed key={user.uid} initialUser={user} initialPosts={initialPosts} initialFollowingIds={followingIds} />;
}
