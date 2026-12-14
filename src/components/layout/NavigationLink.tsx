'use client';

import Link from 'next/link';
import { useState, type ComponentProps } from 'react';

export function NavigationLink({ onMouseEnter, onFocus, ...props }: ComponentProps<typeof Link>) {
  const [intent, setIntent] = useState(false);
  return (
    <Link {...props} prefetch={intent}
      onMouseEnter={(event) => {
        if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) setIntent(true);
        onMouseEnter?.(event);
      }}
      onFocus={(event) => {
        if (event.currentTarget.matches(':focus-visible')) setIntent(true);
        onFocus?.(event);
      }} />
  );
}
