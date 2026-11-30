'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { signedInDestination } from '@/lib/storyMedia';
import { useAuthStore } from '@/store/useAuthStore';
import { useCreateUI } from '@/contexts/CreateContext';
import { Sidebar } from './Sidebar';
import { CreateModal } from '@/components/Create/CreateModal';
import { Avatar } from '@/components/ui/Avatar';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import { UnreadDot } from '@/components/ui/UnreadDot';
import { Icon } from '@/components/ui/Icon';
import type { UserProfile } from '@/types';
import { Logo } from '@/components/ui/Logo';

function Splash({ label = 'Loading your workspace…' }: { label?: string }) {
  return (
    <div className="splash">
      <div className="splash-inner">
        <Logo size={48} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="spinner dark" />
          {label}
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children, initialUser }: { children: ReactNode; initialUser: UserProfile | null }) {
  const { hasNotifications, chatIds } = useUnreadActivity();
  const pathname = usePathname();
  const router = useRouter();
  const currentUser = useAuthStore((state) => state.user);
  const ready = useAuthStore((state) => state.ready);
  const user = ready ? currentUser : currentUser ?? initialUser;
  const { openCreate } = useCreateUI();

  const isAuthRoute = pathname.startsWith('/auth');
  // Password recovery signs the user in before the new password is saved,
  // so /auth/reset must stay reachable while a session exists.
  const reachableWhileSignedIn = pathname === '/auth/signup' || pathname === '/auth/reset';

  useEffect(() => {
    if (!ready) return;
    if (!user && !isAuthRoute) router.replace('/auth/login');
    if (user && isAuthRoute && !reachableWhileSignedIn) router.replace(signedInDestination(window.location.search));
  }, [ready, user, isAuthRoute, reachableWhileSignedIn, router]);

  if (isAuthRoute) return <>{children}</>;

  if (!ready && !user) return <Splash label="Checking your session…" />;
  if (!user) return <Splash label="Taking you to sign in…" />;

  const showBadges = user.showUnreadBadges !== false;
  const unreadNotifications = showBadges && hasNotifications;
  const unreadMessages = showBadges && chatIds.length > 0;
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="shell" data-reduce-motion={user.reduceMotion || undefined}>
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
              className={`icon-btn${isActive('/notifications') ? ' active' : ''}`}
              aria-label={unreadNotifications ? 'Notifications, unread activity' : 'Notifications'}
            >
              <Icon name="bell" size={21} />
              {unreadNotifications ? <UnreadDot /> : null}
            </Link>
            <Link href="/chat" className="icon-btn" aria-label={unreadMessages ? 'Messages, unread activity' : 'Messages'}>
              <Icon name="chat" size={21} />
              {unreadMessages ? <UnreadDot /> : null}
            </Link>
          </header>
        )}

        {children}

        <nav className="tabbar" aria-label="Primary">
          <Link href="/posts" className={`tab${isActive('/posts') ? ' active' : ''}`}>
            <Icon name="home" size={22} />
            <span>Home</span>
          </Link>
          <Link href="/explore" className={`tab${isActive('/explore') ? ' active' : ''}`}>
            <Icon name="search" size={22} />
            <span>Search</span>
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
        </nav>
      </div>

      <CreateModal />
    </div>
  );
}
