import Link from 'next/link';
import type { Metadata } from 'next';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';

export const metadata: Metadata = {
  title: 'Page not found — Safe Conn',
};

export default function NotFound() {
  return (
    <div className="page feed-page">
      <div className="feed-column">
        <div className="feed-card">
          <EmptyState
            icon="search"
            title="This page doesn't exist"
            hint="The link may be broken, or the page may have moved. Your feed is one tap away."
            action={
              <Link href="/posts" className="btn btn-primary">
                Back to home
                <Icon name="arrow-up" size={16} style={{ transform: 'rotate(45deg)' }} />
              </Link>
            }
          />
        </div>
      </div>
    </div>
  );
}