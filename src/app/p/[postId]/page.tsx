import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PostBackButton } from '@/components/Post/PostBackButton';
import PostCard from '@/components/Post/PostCard';
import { fetchPost } from '@/lib/postQueries';
import { getServerSession } from '@/lib/serverSession';

const POST_ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export default async function PostPage({ params }: { params: Promise<{ postId: string }> }) {
  const [{ postId }, { client, user }] = await Promise.all([params, getServerSession()]);
  if (!user) redirect('/auth/login');
  const post = POST_ID.test(postId) ? await fetchPost(client, postId) : null;

  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="permalink-head">
          <PostBackButton />
          <h1>Post</h1>
          <span style={{ width: 38 }} />
        </header>

        {post ? (
          <PostCard key={post.id} post={post} initialUser={user} />
        ) : (
          <div className="feed-card">
            <div className="rail-empty">
              This post is no longer available.{' '}
              <Link href="/posts" className="link-btn">Back to feed</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
