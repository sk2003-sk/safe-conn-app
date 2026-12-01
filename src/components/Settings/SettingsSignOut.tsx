'use client';

import { useState } from 'react';
import { signOutUser } from '@/lib/authService';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/store/useToast';
import { Icon } from '@/components/ui/Icon';

export function SettingsSignOut() {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-ghost danger" disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        await signOutUser();
        useAuthStore.getState().logout();
        window.location.replace('/auth/login');
      } catch {
        setBusy(false);
        toast.error('Could not sign out. Please try again.');
      }
    }}>
      <Icon name="logout" size={16} />
      {busy ? 'Signing out…' : 'Sign out'}
    </button>
  );
}
