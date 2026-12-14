'use client';

import Link, { useLinkStatus } from 'next/link';
import { useState, type ComponentProps } from 'react';

function PendingNavigation() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-pending" role="status" aria-label="Loading page" /> : null;
}

export function NavigationLink({ prefetch, children, className, onMouseEnter, onFocus, ...props }: ComponentProps<typeof Link>) {
  const [intent, setIntent] = useState(false);
  return (
    <Link {...props} className={className ? `shell-link ${className}` : 'shell-link'}
      prefetch={prefetch === undefined ? (intent ? 'auto' : false) : prefetch}
      onMouseEnter={(event) => {
        if (prefetch === undefined && window.matchMedia('(hover: hover) and (pointer: fine)').matches) setIntent(true);
        onMouseEnter?.(event);
      }}
      onFocus={(event) => {
        if (prefetch === undefined && event.currentTarget.matches(':focus-visible')) setIntent(true);
        onFocus?.(event);
      }}>
      {children}
      <PendingNavigation />
    </Link>
  );
}
