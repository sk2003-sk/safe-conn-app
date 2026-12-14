'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MIN_PASSWORD_LENGTH, isValidPassword, updatePassword } from '@/lib/authService';
import { supabase } from '@/lib/supabase';
import { authenticatorPath } from '@/lib/mfaNavigation.mjs';
import { toast } from '@/store/useToast';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';

type Phase = 'checking' | 'invalid' | 'ready';

export default function ResetPasswordPage() {
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>('checking');
  const [linkUsed, setLinkUsed] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let request = 0;
    async function prepareReset() {
      const current = ++request;
      const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!active || current !== request) return;
      if (error || !data.currentLevel) return;
      if (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
        window.location.replace(authenticatorPath('/auth/reset'));
        return;
      }
      setPhase('ready');
    }

    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const queryParams = new URLSearchParams(window.location.search);
    const linkError = hashParams.get('error_code') || queryParams.get('error_code');
    if (linkError) {
      setLinkUsed(linkError === 'otp_expired');
      setPhase('invalid');
      return;
    }

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || session) setTimeout(() => { void prepareReset(); }, 0);
    });

    const tokenHash = queryParams.get('token_hash');
    if (tokenHash) {
      // Token-hash links go straight to this page, so mail scanners that open
      // links cannot consume the single-use token before the user clicks.
      void supabase.auth
        .verifyOtp({ type: 'recovery', token_hash: tokenHash })
        .then(({ data, error }) => {
          if (!active) return;
          if (error) {
            console.error('Recovery link rejected', error);
            setLinkUsed(error.code === 'otp_expired');
            setPhase('invalid');
            return;
          }
          if (data.session) void prepareReset();
          else setPhase('invalid');
        });
      return () => {
        active = false;
        subscription.subscription.unsubscribe();
      };
    }

    void supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) void prepareReset();
    });

    const timer = setTimeout(() => {
      if (active) setPhase((current) => (current === 'checking' ? 'invalid' : current));
    }, 5000);

    return () => {
      active = false;
      clearTimeout(timer);
      subscription.subscription.unsubscribe();
    };
  }, []);

  const save = async () => {
    if (saving) return;
    setError('');

    if (!isValidPassword(password)) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      await updatePassword(password);
      toast.success('Password updated. You are signed in.');
      router.replace('/posts');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update your password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-art" aria-hidden="true">
        <div className="brand">
          <Logo size={38} />
          <div>
            <div className="brand-name">Safe Conn</div>
            <div className="brand-sub">AI protected social</div>
          </div>
        </div>

        <div className="auth-headline">
          <h1>
            Back into your
            <br />
            <span className="gradient-text">safe space.</span>
          </h1>
          <p>
            Choose a new password and you are straight back in — your chats, posts, and stories stay exactly where
            you left them.
          </p>
        </div>

        <ul className="auth-features">
          <li className="auth-feature">
            <span className="auth-feature-icon">
              <Icon name="lock" size={15} />
            </span>
            Reset links are single-use and expire after a short time.
          </li>
          <li className="auth-feature">
            <span className="auth-feature-icon">
              <Icon name="shield" size={15} />
            </span>
            Passwords are handled by Supabase Authentication, never stored in this app.
          </li>
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-brand">
            <Logo size={32} />
            <span className="brand-name">Safe Conn</span>
          </div>

          <h1 className="auth-title">Set a new password</h1>
          <p className="auth-sub">
            {phase === 'invalid'
              ? linkUsed
                ? 'This reset link has already been used or replaced by a newer one.'
                : 'This reset link is invalid or has expired.'
              : 'Pick a new password for your account.'}
          </p>

          {phase === 'invalid' ? (
            <div className="auth-form">
              <div className="error-banner" role="alert">
                <Icon name="alert" size={15} />
                <span>
                  {linkUsed
                    ? 'Every new reset request replaces the previous link — request a fresh one and open the newest email right away.'
                    : 'Request a fresh link from the sign-in page — open it from the same device and within the hour.'}
                </span>
              </div>
              <Link href="/auth/login" className="btn btn-primary">
                Back to sign in
                <Icon name="arrow-up" size={16} style={{ transform: 'rotate(45deg)' }} />
              </Link>
            </div>
          ) : phase === 'checking' ? (
            <div className="auth-form">
              <LoadingSkeleton kind="form" label="Checking your reset link" />
            </div>
          ) : (
            <form
              className="auth-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <div>
                <label className="field-label" htmlFor="reset-password">
                  New password
                </label>
                <div className="input-wrap">
                  <input
                    id="reset-password"
                    name="password"
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoFocus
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

              <div>
                <label className="field-label" htmlFor="reset-confirm">
                  Confirm password
                </label>
                <input
                  id="reset-confirm"
                  name="confirmPassword"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Repeat the password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </div>

              {error ? (
                <div className="error-banner" role="alert">
                  <Icon name="alert" size={15} />
                  <span>{error}</span>
                </div>
              ) : null}

              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? (
                  <>
                    <span className="spinner" /> Saving…
                  </>
                ) : (
                  <>
                    Save new password
                    <Icon name="arrow-up" size={16} style={{ transform: 'rotate(45deg)' }} />
                  </>
                )}
              </button>

              <div className="auth-links">
                <Link href="/auth/login" className="link-btn">
                  Back to sign in
                </Link>
              </div>
            </form>
          )}

          <p className="auth-legal">
            After saving, your new password works immediately on this device and anywhere else you sign in.
          </p>
        </div>
      </section>
    </div>
  );
}
