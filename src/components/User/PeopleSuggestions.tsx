'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { listenToFollowing } from '@/lib/followService';
import { listUsers } from '@/lib/userService';
import type { UserProfile } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { FollowButton } from './FollowButton';

export function PeopleSuggestions({ limit = 4 }: { limit?: number }) {
  const user = useAuthStore((state) => state.user);
  const [people, setPeople] = useState<UserProfile[]>([]);
  const [followingIds, setFollowingIds] = useState<string[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    listUsers(user.uid, 40)
      .then((found) => {
        if (active) setPeople(found);
      })
      .catch((error) => console.error(error));
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    return listenToFollowing(
      user.uid,
      (follows) => setFollowingIds(follows.map((entry) => entry.followingId)),
      (error) => {
        console.error(error);
        setFollowingIds([]);
      },
    );
  }, [user]);

  if (!user || followingIds === null) return null;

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
