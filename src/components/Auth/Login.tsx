'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  isValidEmail,
  normalizeEmail,
  sendPasswordReset,
  signInWithEmail,
} from '@/lib/authService';
import { ensureUser } from '@/lib/userService';
import { authenticatorPath } from '@/lib/mfaNavigation.mjs';
import { sharedContentFromSearch } from '@/lib/postNavigation.mjs';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/store/useToast';
import { Icon } from '@/components/ui/Icon';

export default function Login() {
  const router = useRouter();
  const sharedContent = sharedContentFromSearch(useSearchParams().toString());
  const setUser = useAuthStore((state) => state.setUser);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const submit = async () => {
    if (loading) return;
    setError('');
    setNotice('');

    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setLoading(true);
    try {
      const credential = await signInWithEmail(email, password);
      if (credential.requiresAuthenticator) {
        window.location.replace(authenticatorPath(sharedContent ?? '/posts'));
        return;
      }
      const profile = await ensureUser(credential.user);
      setUser(profile);
      toast.success('Welcome back.');
      router.replace(sharedContent ?? '/posts');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not sign you in.');
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (resetting || cooldown) return;
    setError('');
    setNotice('');
    if (!isValidEmail(email)) {
      setError('Enter your email above, then choose "Forgot password".');
      return;
    }

    setResetting(true);
    try {
      await sendPasswordReset(email);
      setCooldown(45);
      setNotice(
        `If an account uses ${normalizeEmail(email)}, a reset link is on its way. It can take a minute — check Spam too. The link works once and expires in an hour.`,
      );
      toast.success('Password reset email sent.');
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Could not send the reset email.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div>
      <h1 className="auth-title">Sign in</h1>
      <p className="auth-sub">Use the email and password you signed up with.</p>

      <form
        className="auth-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div>
          <label className="field-label" htmlFor="email">
            Email address
          </label>
          <input
            id="email"
            name="email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoFocus
          />
        </div>

        <div>
          <label className="field-label" htmlFor="password">
            Password
          </label>
          <div className="input-wrap">
            <input
              id="password"
              name="password"
              className="input"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              className="input-action"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <Icon name={showPassword ? 'eye-off' : 'eye'} size={17} />
            </button>
          </div>
        </div>

        {error ? (
          <div className="error-banner" role="alert">
            <Icon name="alert" size={15} />
            <span>{error}</span>
          </div>
        ) : null}

        {notice ? (
          <div className="notice-banner" role="status">
            <Icon name="check" size={15} />
            <span>{notice}</span>
          </div>
        ) : null}

        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? (
            <>
              <span className="spinner" /> Signing in…
            </>
          ) : (
            <>
              Sign in
              <Icon name="arrow-up" size={16} style={{ transform: 'rotate(45deg)' }} />
            </>
          )}
        </button>

        <div className="auth-links">
          <button
            type="button"
            className="link-btn"
            onClick={resetPassword}
            disabled={resetting || loading || cooldown > 0}
          >
            {resetting ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Forgot password?'}
          </button>
          <Link href={sharedContent ? { pathname: '/auth/signup', query: { next: sharedContent } } : '/auth/signup'} className="link-btn">
            Create an account
          </Link>
        </div>
      </form>

      <p className="auth-legal">
        Passwords are handled by Supabase Authentication and are never stored in this app. Your email signs you in,
        your username is how people find and mention you on Safe Conn.
      </p>
    </div>
  );
}
