'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { cancelFollowRequest, getFollowState, requestFollow, unfollowUser, type FollowState } from '@/lib/followService';
import { toast } from '@/store/useToast';
import type { UserProfile } from '@/types';

export function FollowButton({ target, small = false }: { target: UserProfile; small?: boolean }) {
  const user = useAuthStore((state) => state.user);
  const [state, setState] = useState<FollowState>('none');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || user.uid === target.uid) return;
    let active = true;
    void getFollowState(user.uid, target.uid)
      .then((next) => { if (active) setState(next); })
      .catch((error) => console.error(error));
    return () => { active = false; };
  }, [user, target.uid]);

  if (!user || user.uid === target.uid) return null;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (state === 'following') {
        await unfollowUser(user.uid, target.uid);
        setState('none');
      } else if (state === 'requested') {
        await cancelFollowRequest(target.uid);
        setState('none');
      } else {
        const next = await requestFollow(target.uid);
        setState(next);
        if (next === 'requested') toast.success('Follow request sent.');
      }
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
      className={`follow-btn${state !== 'none' ? ' following' : ''}${small ? ' small' : ''}`}
      onClick={toggle}
      disabled={busy}
      aria-pressed={state === 'following'}
    >
      {busy ? <span className="spinner dark" /> : state === 'following' ? 'Following' : state === 'requested' ? 'Requested' : 'Follow'}
    </button>
  );
}
