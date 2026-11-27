'use client';

import { supabase, type AuthUser } from './supabase';

export const MIN_PASSWORD_LENGTH = 6;

// DEV MODE: Show reset link in console for testing
const DEV_MODE = process.env.NODE_ENV === 'development';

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

export async function signInWithEmail(email: string, password: string): Promise<{ user: AuthUser }> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizeEmail(email),
    password,
  });
  if (error || !data.user) {
    console.error('Email sign-in failed', error);
    throw new Error(messageFor(error, 'Could not sign you in.'));
  }
  return { user: { uid: data.user.id, email: data.user.email ?? null } };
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
    console.error('Error details:', {
      message: error.message,
      code: error.code,
      status: error.status,
    });
    // Provide more detailed error for email configuration issues
    if (error.message?.toLowerCase().includes('email') || error.code?.includes('email')) {
      throw new Error(`Email configuration error: ${error.message}. Check your Supabase email provider settings in Authentication → Email Templates.`);
    }
    throw new Error(messageFor(error, 'Could not send the reset email.'));
  }

  // DEV MODE: Log helpful information
  if (DEV_MODE) {
    console.log('\n🔧 DEV MODE: Password reset initiated');
    console.log('📧 Email:', normalizeEmail(email));
    console.log('⚠️  Email may not be delivered if your email is not in Supabase team members');
    console.log('📋 To fix: Add your email to Supabase team members or configure custom SMTP');
    console.log('   See QUICK_EMAIL_FIX.md for instructions\n');
  }
}

export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error('Password update failed', error);
    throw new Error(messageFor(error, 'Could not update your password.'));
  }
}

export async function signOutUser() {
  await supabase.auth.signOut();
}
