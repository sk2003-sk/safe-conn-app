'use client';

import { useEffect, type ReactNode } from 'react';
import { supabase, type AuthUser } from '@/lib/supabase';
import { ensureUser } from '@/lib/userService';
import { useAuthStore } from '@/store/useAuthStore';

export function AuthProvider({ children }: { children: ReactNode }) {
  const setUser = useAuthStore((state) => state.setUser);
  const setReady = useAuthStore((state) => state.setReady);

  useEffect(() => {
    let active = true;

    const handle = async (user: AuthUser | null) => {
      if (!active) return;
      if (!user) {
        setUser(null);
        setReady(true);
        return;
      }

      try {
        const profile = await ensureUser(user);
        if (active) setUser(profile);
      } catch (error) {
        console.error('Could not load the profile', error);
        if (active) {
          setUser({
            uid: user.uid,
            name: `User_${user.uid.slice(-4)}`,
            email: user.email || '',
          });
        }
      } finally {
        if (active) setReady(true);
      }
    };

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && window.location.pathname !== '/auth/reset') {
        // Recovery link landed on another page (e.g. Supabase fell back to the Site URL).
        setTimeout(() => window.location.replace('/auth/reset'), 0);
        return;
      }
      // Defer Supabase calls out of the auth callback to avoid a deadlock.
      setTimeout(() => {
        void handle(
          session?.user ? { uid: session.user.id, email: session.user.email ?? null } : null,
        );
      }, 0);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [setReady, setUser]);

  return <>{children}</>;
}
