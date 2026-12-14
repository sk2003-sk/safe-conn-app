'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { listenToFollowers, listenToFollowing } from '@/lib/followService';
import { getUser } from '@/lib/userService';
import type { UserProfile } from '@/types';
import { Dialog } from '@/components/ui/Dialog';
import { Avatar } from '@/components/ui/Avatar';
import { FollowButton } from './FollowButton';

export function FollowListDialog({
  uid,
  mode,
  onClose,
}: {
  uid: string;
  mode: 'followers' | 'following';
  onClose: () => void;
}) {
  const [items, setItems] = useState<UserProfile[] | null>(null);

  useEffect(() => {
    const listen = mode === 'followers' ? listenToFollowers : listenToFollowing;
    return listen(
      uid,
      async (follows) => {
        const ids = follows.map((entry) => (mode === 'followers' ? entry.followerId : entry.followingId));
        const profiles = await Promise.all(ids.map((id) => getUser(id)));
        setItems(profiles.filter((profile): profile is UserProfile => Boolean(profile)));
      },
      (error) => {
        console.error(error);
        setItems([]);
      },
    );
  }, [uid, mode]);

  return (
    <Dialog title={mode === 'followers' ? 'Followers' : 'Following'} onClose={onClose}>
      {items === null ? (
        <LoadingSkeleton kind="people" label="Loading people" />
      ) : items.length === 0 ? (
        <p className="hint">
          {mode === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
        </p>
      ) : (
        <div className="follow-list">
          {items.map((profile) => (
            <div className="follow-row" key={profile.uid}>
              <Link
                href={`/profile/${profile.username || profile.uid}`}
                className="follow-person"
                onClick={onClose}
              >
                <Avatar name={profile.name} size={38} src={profile.avatarUrl} />
                <span>
                  <span className="follow-name">{profile.username ? `@${profile.username}` : profile.name}</span>
                  <span className="follow-sub">{profile.name}</span>
                </span>
              </Link>
              <FollowButton target={profile} small />
            </div>
          ))}
        </div>
      )}
    </Dialog>
  );
}
