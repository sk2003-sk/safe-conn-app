'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { Post, UserProfile } from '@/types';
import { Icon } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/EmptyState';
import PostCard from '@/components/Post/PostCard';

export default function ReelsFeed({ initialUser, initialPosts }: { initialUser: UserProfile; initialPosts: Post[] }) {
  const streamRef = useRef<HTMLDivElement | null>(null);
  const activeVideoRef = useRef<HTMLVideoElement | null>(null);
  const soundOnRef = useRef(false);
  const [soundOn, setSoundOn] = useState(false);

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
          activeVideoRef.current = video;
          video.muted = !soundOnRef.current;
          void video.play().catch(() => {});
        } else {
          video.pause();
          if (activeVideoRef.current === video) activeVideoRef.current = null;
        }
      }
    }, { threshold: [0, 0.65, 1] });

    videos.forEach((video) => observer.observe(video));
    return () => {
      observer.disconnect();
      videos.forEach((video) => video.pause());
    };
  }, [initialPosts]);

  const toggleSound = () => {
    const next = !soundOnRef.current;
    soundOnRef.current = next;
    setSoundOn(next);
    if (activeVideoRef.current) activeVideoRef.current.muted = !next;
  };

  return (
    <div className="page feed-page reels-page">
      <div className="feed-column reels-column">
        <header className="feed-title reels-title">
          <div><h1>Reels</h1><p>Short videos from people you can see.</p></div>
          <div className="reels-title-actions">
            <button type="button" className="btn btn-ghost" aria-pressed={soundOn} onClick={toggleSound}>
              <Icon name="audio" size={15} /> Sound {soundOn ? 'on' : 'off'}
            </button>
            <Link href="/explore" className="btn btn-ghost"><Icon name="search" size={15} /> Explore</Link>
          </div>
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
