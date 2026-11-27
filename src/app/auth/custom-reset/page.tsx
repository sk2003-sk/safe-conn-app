'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';

const MIN_PASSWORD_LENGTH = 6;

function CustomResetContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [validating, setValidating] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Invalid reset link. No token provided.');
      setValidating(false);
      return;
    }

    // Token exists, we'll validate it when user submits
    setTokenValid(true);
    setValidating(false);
  }, [token]);

  const handleSubmit = async () => {
    if (loading) return;
    setError('');

    if (!password || password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/auth/validate-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Could not reset password');
      }

      setSuccess(true);
      setTimeout(() => {
        router.replace('/auth/login');
      }, 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password');
    } finally {
      setLoading(false);
    }
  };

  if (validating) {
    return (
      <div className="auth-page">
        <section className="auth-panel">
          <div className="auth-card">
            <div className="auth-card-brand">
              <Logo size={32} />
              <span className="brand-name">Safe Conn</span>
            </div>
            <p className="hint">
              <span className="spinner dark" /> Validating reset link…
            </p>
          </div>
        </section>
      </div>
    );
  }

  if (!tokenValid) {
    return (
      <div className="auth-page">
        <section className="auth-panel">
          <div className="auth-card">
            <div className="auth-card-brand">
              <Logo size={32} />
              <span className="brand-name">Safe Conn</span>
            </div>
            <h1 className="auth-title">Invalid Reset Link</h1>
            <p className="auth-sub">{error}</p>
            <div className="auth-form">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => router.replace('/auth/login')}
              >
                Back to Sign In
                <Icon name="arrow-up" size={16} style={{ transform: 'rotate(45deg)' }} />
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (success) {
    return (
      <div className="auth-page">
        <section className="auth-panel">
          <div className="auth-card">
            <div className="auth-card-brand">
              <Logo size={32} />
              <span className="brand-name">Safe Conn</span>
            </div>
            <h1 className="auth-title">Password Reset!</h1>
            <p className="auth-sub">Your password has been successfully updated.</p>
            <p className="hint">Redirecting to sign in...</p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-brand">
            <Logo size={32} />
            <span className="brand-name">Safe Conn</span>
          </div>

          <h1 className="auth-title">Set New Password</h1>
          <p className="auth-sub">Choose a new password for your account.</p>

          <div className="auth-form">
            <div>
              <label className="field-label" htmlFor="new-password">
                New password
              </label>
              <div className="input-wrap">
                <input
                  id="new-password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                />
                <button
                  type="button"
                  className="input-action"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  <Icon name={showPassword ? 'eye-off' : 'eye'} size={17} />
                </button>
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="confirm-password">
                Confirm password
              </label>
              <input
                id="confirm-password"
                className="input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Repeat the password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSubmit();
                }}
              />
            </div>

            {error ? (
              <div className="error-banner" role="alert">
                <Icon name="alert" size={15} />
                <span>{error}</span>
              </div>
            ) : null}

            <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner" /> Saving…
                </>
              ) : (
                <>
                  Save New Password
                  <Icon name="arrow-up" size={16} style={{ transform: 'rotate(45deg)' }} />
                </>
              )}
            </button>

            <div className="auth-links">
              <button
                type="button"
                className="link-btn"
                onClick={() => router.replace('/auth/login')}
              >
                Back to Sign In
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function CustomResetPage() {
  return (
    <Suspense fallback={
      <div className="auth-page">
        <section className="auth-panel">
          <div className="auth-card">
            <div className="auth-card-brand">
              <Logo size={32} />
              <span className="brand-name">Safe Conn</span>
            </div>
            <p className="hint">
              <span className="spinner dark" /> Loading…
            </p>
          </div>
        </section>
      </div>
    }>
      <CustomResetContent />
    </Suspense>
  );
}
