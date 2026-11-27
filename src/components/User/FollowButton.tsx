'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { followUser, listenIsFollowing, unfollowUser } from '@/lib/followService';
import { toast } from '@/store/useToast';
import type { UserProfile } from '@/types';

export function FollowButton({ target, small = false }: { target: UserProfile; small?: boolean }) {
  const user = useAuthStore((state) => state.user);
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || user.uid === target.uid) return;
    return listenIsFollowing(user.uid, target.uid, setFollowing, (error) => console.error(error));
  }, [user, target.uid]);

  if (!user || user.uid === target.uid) return null;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (following) await unfollowUser(user.uid, target.uid);
      else await followUser(user, target.uid);
    } catch (error) {
      console.error(error);
      toast.error('Could not update that follow right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={`follow-btn${following ? ' following' : ''}${small ? ' small' : ''}`}
      onClick={toggle}
      disabled={busy}
      aria-pressed={following}
    >
      {busy ? <span className="spinner dark" /> : following ? 'Following' : 'Follow'}
    </button>
  );
}
