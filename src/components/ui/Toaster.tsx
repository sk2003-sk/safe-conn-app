'use client';

import { useToastStore } from '@/store/useToast';
import { Icon } from './Icon';

export function Toaster() {
  const items = useToastStore((state) => state.items);
  const dismiss = useToastStore((state) => state.dismiss);

  if (!items.length) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className={`toast toast-${item.tone}`} onClick={() => dismiss(item.id)}>
          <Icon name={item.tone === 'error' ? 'alert' : item.tone === 'success' ? 'check' : 'sparkle'} size={16} />
          <span>{item.message}</span>
        </div>
      ))}
    </div>
  );
}
