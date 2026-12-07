'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { supabase, type AuthUser } from '@/lib/supabase';
import type { UserProfile } from '@/types';
import { ensureUser } from '@/lib/userService';
import { useAuthStore } from '@/store/useAuthStore';

export function AuthProvider({ children, initialUser }: { children: ReactNode; initialUser: UserProfile | null }) {
  const initial = useRef(initialUser);
  const setUser = useAuthStore((state) => state.setUser);
  const setReady = useAuthStore((state) => state.setReady);

  useEffect(() => {
    const serverUser = initial.current;
    let active = true;
    let generation = 0;

    const handle = async (user: AuthUser | null, request: number) => {
      const current = () => active && request === generation;
      if (!current()) return;
      if (!user) {
        setUser(null);
        setReady(true);
        return;
      }

      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!current()) return;
      if (assuranceError || (assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2')) {
        setUser(null);
        setReady(true);
        return;
      }

      if (serverUser?.uid === user.uid && !useAuthStore.getState().user) {
        setUser(serverUser);
        setReady(true);
      }
      try {
        const profile = await ensureUser(user);
        if (current()) setUser(profile);
      } catch (error) {
        console.error('Could not load the profile', error);
        if (current()) {
          setUser({
            uid: user.uid,
            name: `User_${user.uid.slice(-4)}`,
            email: user.email || '',
          });
        }
      } finally {
        if (current()) setReady(true);
      }
    };

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && window.location.pathname !== '/auth/reset') {
        // Recovery link landed on another page (e.g. Supabase fell back to the Site URL).
        setTimeout(() => window.location.replace('/auth/reset'), 0);
        return;
      }
      if (event === 'TOKEN_REFRESHED') return;
      const request = ++generation;
      // Defer Supabase calls out of the auth callback to avoid a deadlock.
      setTimeout(() => {
        void handle(
          session?.user ? { uid: session.user.id, email: session.user.email ?? null } : null,
          request,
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
