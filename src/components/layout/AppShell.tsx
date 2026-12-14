'use client';

import { NavigationLink as Link } from './NavigationLink';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { sharedContentFromSearch } from '@/lib/postNavigation.mjs';
import { useAuthStore } from '@/store/useAuthStore';
import { useCreateUI } from '@/contexts/CreateContext';
import { Sidebar } from './Sidebar';
import { Avatar } from '@/components/ui/Avatar';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import { UnreadDot } from '@/components/ui/UnreadDot';
import { Icon } from '@/components/ui/Icon';
import type { UserProfile } from '@/types';
import { Logo } from '@/components/ui/Logo';
import { StartupScreen } from './StartupScreen';

const CreateModal = dynamic(() => import('@/components/Create/CreateModal').then((module) => module.CreateModal), {
  ssr: false,
  loading: () => <div className="navigation-progress" role="status" aria-label="Opening composer" />,
});

export function AppShell({ children, initialUser }: { children: ReactNode; initialUser: UserProfile | null }) {
  const { unreadNotificationIds, unreadChatIds } = useUnreadActivity();
  const pathname = usePathname();
  const router = useRouter();
  const currentUser = useAuthStore((state) => state.user);
  const ready = useAuthStore((state) => state.ready);
  const user = ready ? currentUser : currentUser ?? initialUser;
  const { kind, openCreate } = useCreateUI();

  const isAuthRoute = pathname.startsWith('/auth');
  // Password recovery signs the user in before the new password is saved,
  // so /auth/reset must stay reachable while a session exists.
  const reachableWhileSignedIn = pathname === '/auth/signup' || pathname === '/auth/reset' || pathname === '/auth/verify';

  useEffect(() => {
    if (!ready) return;
    if (!user && !isAuthRoute) router.replace('/auth/login');
    if (user && isAuthRoute && !reachableWhileSignedIn) router.replace(sharedContentFromSearch(window.location.search) ?? '/posts');
  }, [ready, user, isAuthRoute, reachableWhileSignedIn, router]);

  if (isAuthRoute) return <>{children}</>;

  if (!user) return <StartupScreen />;

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="shell">
      <Sidebar />

      <div className="main">
        {isActive('/chat') ? null : (
          <header className="mobile-top">
            <Link href="/posts" className="mobile-brand" aria-label="Safe Conn home">
              <Logo size={27} />
              <span>Safe Conn</span>
            </Link>
            <span className="spacer" />
            <Link
              href="/notifications"
              prefetch="auto"
              className={`icon-btn${isActive('/notifications') ? ' active' : ''}`}
              aria-label={unreadNotificationIds.size ? 'Notifications, unread activity' : 'Notifications'}
            >
              <Icon name="bell" size={21} />
              {unreadNotificationIds.size ? <UnreadDot /> : null}
            </Link>
            <Link href="/chat" prefetch="auto" className="icon-btn" aria-label={unreadChatIds.size ? 'Messages, unread activity' : 'Messages'}>
              <Icon name="chat" size={21} />
              {unreadChatIds.size ? <UnreadDot /> : null}
            </Link>
          </header>
        )}

        {children}

        <nav className="tabbar" aria-label="Primary">
          <Link href="/posts" prefetch="auto" className={`tab${isActive('/posts') ? ' active' : ''}`}>
            <Icon name="home" size={22} />
            <span>Home</span>
          </Link>
          <Link href="/explore" prefetch="auto" className={`tab${isActive('/explore') ? ' active' : ''}`}>
            <Icon name="search" size={22} />
            <span>Search</span>
          </Link>
          <Link href="/reels" prefetch="auto" className={`tab${isActive('/reels') ? ' active' : ''}`}>
            <Icon name="video" size={22} />
            <span>Reels</span>
          </Link>
          <button type="button" className="tab tab-create" onClick={() => openCreate('post')}>
            <Icon name="plus" size={22} />
            <span>Create</span>
          </button>
          <Link href="/stories" className={`tab${isActive('/stories') ? ' active' : ''}`}>
            <Icon name="image" size={22} />
            <span>Stories</span>
          </Link>
          <Link
            href={`/profile/${user.username || 'me'}`}
            className={`tab${isActive('/profile') ? ' active' : ''}`}
          >
            <Avatar name={user.name || 'Member'} size={22} src={user.avatarUrl} />
            <span>Profile</span>
          </Link>
          <Link href="/settings" prefetch="auto" className={`tab${isActive('/settings') ? ' active' : ''}`}
            aria-current={isActive('/settings') ? 'page' : undefined}>
            <Icon name="settings" size={22} />
            <span>Settings</span>
          </Link>
        </nav>
      </div>

      {kind ? <CreateModal /> : null}
    </div>
  );
}
