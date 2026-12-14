'use client';

import { usePathname } from 'next/navigation';
import { RouteSkeleton, type SkeletonKind } from '@/components/ui/LoadingSkeleton';

const sections: Record<string, [SkeletonKind, string]> = {
  posts: ['feed', 'Loading the feed'],
  explore: ['grid', 'Loading Explore'],
  stories: ['stories', 'Loading Stories'],
  reels: ['video', 'Loading Reels'],
  chat: ['chat', 'Loading messages'],
  profile: ['profile', 'Loading profile'],
  settings: ['settings', 'Loading settings'],
  saved: ['posts', 'Loading saved posts'],
  notifications: ['rows', 'Loading notifications'],
  channels: ['chat', 'Loading channels'],
  dashboard: ['dashboard', 'Loading creator insights'],
  p: ['posts', 'Loading post'],
  auth: ['form', 'Loading sign-in'],
};

export function RouteLoading() {
  const [, section, detail] = usePathname().split('/');
  if (section === 'explore' && detail === 'people') return <RouteSkeleton kind="people" label="Loading people" />;
  if (section === 'settings' && detail === 'story-history') return <RouteSkeleton kind="grid" label="Loading Story history" />;
  if (section === 'stories' && detail) return <RouteSkeleton kind="media" label="Loading Story" />;
  if (section === 'chat' && detail) return <RouteSkeleton kind="messages" label="Loading conversation" />;
  const [kind, label] = sections[section] ?? sections.posts;
  return <RouteSkeleton kind={kind} label={label} />;
}
