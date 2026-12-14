'use client';

import { NavigationLink as Link } from './NavigationLink';
import { usePathname } from 'next/navigation';
import { signOutUser } from '@/lib/authService';
import { useAuthStore } from '@/store/useAuthStore';
import { useCreateUI } from '@/contexts/CreateContext';
import { Avatar } from '@/components/ui/Avatar';
import { useUnreadActivity } from '@/contexts/UnreadActivityContext';
import { UnreadDot } from '@/components/ui/UnreadDot';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';

const NAV: Array<{ href: string; label: string; icon: IconName }> = [
  { href: '/posts', label: 'Home', icon: 'home' },
  { href: '/explore', label: 'Explore', icon: 'search' },
  { href: '/reels', label: 'Reels', icon: 'video' },
  { href: '/explore/people', label: 'People', icon: 'users' },
  { href: '/stories', label: 'Stories', icon: 'image' },
  { href: '/saved', label: 'Saved', icon: 'bookmark' },
  { href: '/chat', label: 'Messages', icon: 'chat' },
  { href: '/channels', label: 'Channels', icon: 'broadcast' },
  { href: '/dashboard/professional', label: 'Insights', icon: 'sparkle' },
  { href: '/notifications', label: 'Notifications', icon: 'bell' },
];

const prefetchedRoutes = new Set(['/posts', '/explore', '/reels', '/chat', '/dashboard/professional', '/notifications']);

export function Sidebar() {
  const { unreadNotificationIds, unreadChatIds } = useUnreadActivity();
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const { openCreate } = useCreateUI();

  const handleLogout = async () => {
    try {
      await signOutUser();
    } catch (error) {
      console.error('Sign out failed', error);
    }
    logout();
    window.location.replace('/auth/login');
  };

  const activeHref = NAV.findLast(({ href }) => pathname === href || pathname.startsWith(`${href}/`))?.href;

  return (
    <aside className="side" aria-label="Navigation">
      <Link href="/posts" className="brand">
        <Logo size={32} />
        <span className="brand-name">Safe Conn</span>
      </Link>

      <nav className="side-nav">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            prefetch={prefetchedRoutes.has(item.href) ? 'auto' : undefined}
            className={`nav-link${activeHref === item.href ? ' active' : ''}`}
            aria-current={activeHref === item.href ? 'page' : undefined}
          >
            <span className="nav-icon">
              <Icon name={item.icon} size={21} />
              {(item.href === '/chat' && unreadChatIds.size > 0) || (item.href === '/notifications' && unreadNotificationIds.size > 0)
                ? <UnreadDot /> : null}
            </span>
            {item.label}
          </Link>
        ))}

        <button type="button" className="nav-link" onClick={() => openCreate('post')}>
          <span className="nav-icon">
            <Icon name="plus" size={21} />
          </span>
          Create
        </button>

        <Link
          href={`/profile/${user?.username || 'me'}`}
          className={`nav-link${pathname.startsWith('/profile/') ? ' active' : ''}`}
        >
          <span className="nav-icon nav-avatar">
            <Avatar name={user?.name || 'Member'} size={24} src={user?.avatarUrl} />
          </span>
          Profile
        </Link>
      </nav>

      <div className="side-foot">
        <Link href="/settings" prefetch="auto" className={`nav-link${pathname.startsWith('/settings') ? ' active' : ''}`}
          aria-current={pathname.startsWith('/settings') ? 'page' : undefined}>
          <span className="nav-icon"><Icon name="settings" size={20} /></span>
          Settings
        </Link>
        <button type="button" className="nav-link" onClick={handleLogout}>
          <span className="nav-icon">
            <Icon name="logout" size={20} />
          </span>
          Sign out
        </button>
      </div>
    </aside>
  );
}
