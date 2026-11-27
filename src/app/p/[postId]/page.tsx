'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getPost } from '@/lib/postService';
import type { Post } from '@/types';
import PostCard from '@/components/Post/PostCard';
import { Icon } from '@/components/ui/Icon';

export default function PostPage() {
  const params = useParams<{ postId: string }>();
  const router = useRouter();
  const postId = Array.isArray(params?.postId) ? params.postId[0] : params?.postId;
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!postId) return;
    let active = true;
    setLoading(true);
    setMissing(false);
    getPost(postId)
      .then((found) => {
        if (!active) return;
        if (found) setPost(found);
        else setMissing(true);
      })
      .catch((error) => {
        console.error(error);
        if (active) setMissing(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [postId]);

  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="permalink-head">
          <button type="button" className="icon-btn" onClick={() => router.back()} aria-label="Go back">
            <Icon name="arrow-left" size={18} />
          </button>
          <h1>Post</h1>
          <span style={{ width: 38 }} />
        </header>

        {loading ? (
          <div className="empty">
            <span className="spinner dark" />
            <p style={{ marginTop: 10 }}>Opening post…</p>
          </div>
        ) : missing || !post ? (
          <div className="feed-card">
            <div className="rail-empty">
              This post is no longer available.{' '}
              <Link href="/posts" className="link-btn">
                Back to feed
              </Link>
            </div>
          </div>
        ) : (
          <PostCard post={post} />
        )}
      </div>
    </div>
  );
}
