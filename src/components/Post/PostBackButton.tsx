'use client';

import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';

export function PostBackButton() {
  const router = useRouter();
  return (
    <button type="button" className="icon-btn" onClick={() => router.back()} aria-label="Go back">
      <Icon name="arrow-left" size={18} />
    </button>
  );
}
