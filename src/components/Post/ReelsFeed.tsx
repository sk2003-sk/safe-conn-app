'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import type { Post, UserProfile } from '@/types';
import { Icon } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/EmptyState';
import PostCard from '@/components/Post/PostCard';

export default function ReelsFeed({ initialUser, initialPosts }: { initialUser: UserProfile; initialPosts: Post[] }) {
  const streamRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const videos = streamRef.current?.querySelectorAll('video');
    if (!videos?.length) return;

    for (const video of videos) {
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';
    }

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const video = entry.target as HTMLVideoElement;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
          void video.play().catch(() => {});
        } else {
          video.pause();
        }
      }
    }, { threshold: [0, 0.65, 1] });

    videos.forEach((video) => observer.observe(video));
    return () => {
      observer.disconnect();
      videos.forEach((video) => video.pause());
    };
  }, [initialPosts]);

  return (
    <div className="page feed-page reels-page">
      <div className="feed-column reels-column">
        <header className="feed-title reels-title">
          <div><h1>Reels</h1><p>Short videos from people you can see.</p></div>
          <Link href="/explore" className="btn btn-ghost"><Icon name="search" size={15} /> Explore</Link>
        </header>
        {initialPosts.length ? <div className="reels-stream" ref={streamRef}>
          {initialPosts.map((post) => <PostCard key={post.id} post={post} initialUser={initialUser} />)}
        </div> : <div className="feed-card reels-empty">
          <EmptyState icon="video" title="No Reels yet" hint="Video posts from people you can see will appear here." />
          <Link href="/explore" className="btn btn-ghost">Explore videos</Link>
        </div>}
      </div>
    </div>
  );
}
