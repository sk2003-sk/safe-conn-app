import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { getServerIdentity } from '@/lib/serverSession';

const recentPostLimit = 20;
const displayedPostLimit = 6;

export default async function ProfessionalDashboardPage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');

  return (
    <div className="page feed-page">
      <div className="feed-column professional-dashboard">
        <header className="feed-title professional-title">
          <h1>Creator insights</h1>
          <span className="professional-period">All time</span>
        </header>
        <Suspense fallback={<LoadingSkeleton kind="dashboard" label="Loading account insights" />}>
          <ProfessionalInsights client={client} uid={uid} />
        </Suspense>
      </div>
    </div>
  );
}

async function ProfessionalInsights({ client, uid }: {
  client: Awaited<ReturnType<typeof getServerIdentity>>['client'];
  uid: string;
}) {
  const [postsResult, likesResult, commentsResult, followersResult, followingResult] = await Promise.all([
    client.from('posts').select('id,caption,file_type,likes:post_likes(count),comments:post_comments(count)', { count: 'exact' })
      .eq('user_id', uid).order('created_at', { ascending: false }).order('id').limit(recentPostLimit),
    client.from('post_likes').select('post_id,posts!inner(user_id)', { count: 'exact', head: true }).eq('posts.user_id', uid),
    client.from('post_comments').select('post_id,posts!inner(user_id)', { count: 'exact', head: true }).eq('posts.user_id', uid),
    client.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', uid),
    client.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', uid),
  ]);

  const failed = [postsResult, likesResult, commentsResult, followersResult, followingResult].some(({ error }) => error);
  const topPosts = (postsResult.data ?? [])
    .map((post) => ({
      ...post,
      likes: post.likes?.[0]?.count ?? 0,
      comments: post.comments?.[0]?.count ?? 0,
    }))
    .sort((first, second) => (second.likes + second.comments) - (first.likes + first.comments))
    .slice(0, displayedPostLimit);
  const metrics = [
    { label: 'Posts', value: postsResult.count },
    { label: 'Likes received', value: likesResult.count },
    { label: 'Comments received', value: commentsResult.count },
    { label: 'Followers', value: followersResult.count },
    { label: 'Following', value: followingResult.count },
  ];

  return (
    <>
      {failed ? <p className="feed-card professional-error" role="status">Some insights could not be loaded. Refresh to try again.</p> : null}
      <section className="professional-metrics" aria-label="Account insights">
        {metrics.map((metric) => (
          <article className="feed-card professional-metric" key={metric.label}>
            <span>{metric.label}</span><strong>{metric.value?.toLocaleString() ?? 'Unavailable'}</strong>
          </article>
        ))}
      </section>
      <section className="feed-card professional-top-posts">
        <h2>Top recent posts</h2>
        <p className="professional-note">Ranked by likes and comments across your {recentPostLimit} most recent posts.</p>
        {postsResult.error ? <p className="professional-empty">Recent posts could not be loaded.</p> : topPosts.length ? (
          <ol>
            {topPosts.map((post) => (
              <li key={post.id}>
                <Link className="professional-post-link" href={`/p/${post.id}`}>
                  <span className="professional-post-kind">{post.file_type === 'video' ? 'Video' : 'Post'}</span>
                  <span className="professional-post-caption">{post.caption || 'Shared a moment'}</span>
                  <span className="professional-post-stats">{post.likes.toLocaleString()} likes · {post.comments.toLocaleString()} comments</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : <p className="professional-empty">Share your first post to start seeing engagement here.</p>}
      </section>
    </>
  );
}
