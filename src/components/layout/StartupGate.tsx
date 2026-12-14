'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StartupScreen } from './StartupScreen';

const minimumLogoTime = 600;

export function StartupGate({ children }: { children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState(true);

  useEffect(() => {
    const container = content.current;
    if (!container) return;

    const shownAt = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now();
    let dismissTimer: ReturnType<typeof setTimeout> | undefined;

    function update() {
      if (!container || dismissTimer !== undefined) return;
      // React can keep streamed content in a hidden container before revealing it.
      const pending = container.querySelector('[data-startup-pending]:not([hidden] *)');
      if (pending) return;
      observer.disconnect();
      dismissTimer = setTimeout(() => setOpening(false), Math.max(0, shownAt + minimumLogoTime - performance.now()));
    }

    const observer = new MutationObserver(update);
    observer.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    update();

    return () => {
      observer.disconnect();
      clearTimeout(dismissTimer);
    };
  }, []);

  return (
    <>
      {opening ? <StartupScreen overlay /> : null}
      <div className="app-startup-content" ref={content}>{children}</div>
    </>
  );
}
