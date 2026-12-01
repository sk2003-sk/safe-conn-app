'use client';

import Link from 'next/link';
import { useState, type ComponentProps } from 'react';

export function NavigationLink({ onMouseEnter, onFocus, ...props }: ComponentProps<typeof Link>) {
  const [intent, setIntent] = useState(false);
  return (
    <Link {...props} prefetch={intent ? true : null}
      onMouseEnter={(event) => { setIntent(true); onMouseEnter?.(event); }}
      onFocus={(event) => { setIntent(true); onFocus?.(event); }} />
  );
}
