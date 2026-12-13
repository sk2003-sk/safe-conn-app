'use client';

import { supabase, type AuthUser } from './supabase';
import { disableBrowserPush } from './browserPush';

export const MIN_PASSWORD_LENGTH = 6;

function messageFor(error: { message?: string; code?: string } | null, fallback: string) {
  const raw = (error?.message || '').toLowerCase();

  if (raw.includes('invalid login credentials') || raw.includes('invalid credentials')) {
    return 'Email or password is incorrect. Check both, or create an account if you are new here.';
  }
  if (raw.includes('email not confirmed')) {
    return 'Confirm your email first. Check your inbox for the confirmation link.';
  }
  if (raw.includes('user already registered') || raw.includes('already been registered')) {
    return 'That email already has an account. Sign in instead.';
  }
  if (raw.includes('password should be at least')) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`;
  }
  if (raw.includes('weak') && raw.includes('pass')) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`;
  }
  if (raw.includes('rate limit') || raw.includes('too many')) {
    return 'Too many attempts. Wait a few minutes and try again.';
  }
  if (raw.includes('unable to validate email') || raw.includes('invalid email')) {
    return 'That email address does not look right.';
  }
  if (raw.includes('signups not allowed')) {
    return 'New signups are paused right now. Try again later.';
  }
  if (raw.includes('failed to fetch') || raw.includes('network')) {
    return 'Network problem. Check your connection and try again.';
  }
  if (raw.includes('email address') && raw.includes('invalid')) {
    return 'That email address does not look right.';
  }
  return fallback;
}

export function normalizeEmail(input: string) {
  return input.trim().toLowerCase();
}

export function isValidEmail(input: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(input));
}

export function isValidPassword(input: string) {
  return input.length >= MIN_PASSWORD_LENGTH;
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizeEmail(email),
    password,
  });
  if (error || !data.user) {
    console.error('Email sign-in failed', error);
    throw new Error(messageFor(error, 'Could not sign you in.'));
  }
  return {
    user: { uid: data.user.id, email: data.user.email ?? null },
    requiresAuthenticator: Boolean(data.user.factors?.some((factor) => factor.status === 'verified')),
  };
}

export async function signUpWithEmail(email: string, password: string): Promise<{ user: AuthUser }> {
  const { data, error } = await supabase.auth.signUp({
    email: normalizeEmail(email),
    password,
  });
  if (error || !data.user) {
    console.error('Email sign-up failed', error);
    throw new Error(messageFor(error, 'Could not create your account.'));
  }
  if (!data.session) {
    // Happens when "Confirm email" is enabled on the project.
    throw new Error(
      'Account created, but your project requires email confirmation. Turn off "Confirm email" in Authentication → Providers → Email, then sign in.',
    );
  }
  return { user: { uid: data.user.id, email: data.user.email ?? null } };
}

export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
    redirectTo: typeof window === 'undefined' ? undefined : `${window.location.origin}/auth/reset`,
  });

  if (error) {
    console.error('Password reset failed', error);
    throw new Error(messageFor(error, 'Could not send the reset email. Please try again in a minute.'));
  }
}

export async function updatePassword(password: string) {
  const { data: user, error: userError } = await supabase.auth.getUser();
  if (userError || !user.user) throw new Error('Open a valid password reset link first.');
  if (user.user.factors?.some((factor) => factor.status === 'verified')) {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || data.currentLevel !== 'aal2') throw new Error('Verify your authenticator before updating your password.');
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error('Password update failed', error);
    throw new Error(messageFor(error, 'Could not update your password.'));
  }
}

export async function signOutUser() {
  await disableBrowserPush().catch(() => {});
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}
