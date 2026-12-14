'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { listenToFollowing } from '@/lib/followService';
import { listUsers } from '@/lib/userService';
import type { UserProfile } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { FollowButton } from './FollowButton';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

export function PeopleSuggestions({ limit = 4 }: { limit?: number }) {
  const uid = useAuthStore((state) => state.user?.uid);
  const [people, setPeople] = useState<UserProfile[] | null>(null);
  const [followingIds, setFollowingIds] = useState<string[] | null>(null);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    listUsers(uid, 40)
      .then((found) => {
        if (active) setPeople(found);
      })
      .catch((error) => { if (active) setPeople([]); console.error(error); });
    return () => {
      active = false;
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    return listenToFollowing(
      uid,
      (follows) => setFollowingIds(follows.map((entry) => entry.followingId)),
      (error) => {
        console.error(error);
        setFollowingIds([]);
      },
    );
  }, [uid]);

  if (!uid || followingIds === null || people === null) return <LoadingSkeleton kind="row" label="Loading suggested people" />;

  const suggestions = people.filter((profile) => !followingIds.includes(profile.uid)).slice(0, limit);
  if (suggestions.length === 0) return null;

  return (
    <section className="feed-card suggest-card">
      <header className="suggest-head">
        <h2>Suggested for you</h2>
        <Link href="/explore/people" className="link-btn">
          See all
        </Link>
      </header>
      <div className="suggest-list">
        {suggestions.map((profile) => (
          <div className="suggest-row" key={profile.uid}>
            <Link href={`/profile/${profile.username || profile.uid}`} className="follow-person">
              <Avatar name={profile.name} size={40} src={profile.avatarUrl} />
              <span>
                <span className="follow-name">{profile.username ? `@${profile.username}` : profile.name}</span>
                <span className="follow-sub">{profile.name}</span>
              </span>
            </Link>
            <FollowButton target={profile} small />
          </div>
        ))}
      </div>
    </section>
  );
}
