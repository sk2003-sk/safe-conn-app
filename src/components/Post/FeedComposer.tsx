'use client';

import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { useCreateUI } from '@/contexts/CreateContext';
import { useAuthStore } from '@/store/useAuthStore';
import type { UserProfile } from '@/types';

export function FeedComposer({ initialUser }: { initialUser: UserProfile }) {
  const user = useAuthStore((state) => state.user) ?? initialUser;
  const { openCreate } = useCreateUI();
  return (
    <button type="button" className="feed-card compose-cta" onClick={() => openCreate('post')}>
      <Avatar name={user.name || 'Member'} size={36} src={user.avatarUrl} />
      <span className="compose-cta-text">Share a photo or a moment…</span>
      <span className="compose-cta-icon"><Icon name="image" size={18} /></span>
    </button>
  );
}
