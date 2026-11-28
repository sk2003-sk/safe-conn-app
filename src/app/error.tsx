'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Logo } from '@/components/ui/Logo';

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="page feed-page">
      <div className="feed-column">
        <div className="feed-card" style={{ padding: '44px 24px', textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <Logo size={44} />
          </div>
          <h2 style={{ margin: '14px 0 6px', fontSize: 20, letterSpacing: '-0.5px' }}>Something went wrong</h2>
          <p style={{ margin: 0, color: 'var(--muted-2)', fontSize: 13.5, lineHeight: 1.5 }}>
            This screen failed to load. Try again — if it keeps happening, go back home and reopen the page.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={reset}>
              Try again
            </button>
            <Link href="/posts" className="btn btn-ghost">
              Back to home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}