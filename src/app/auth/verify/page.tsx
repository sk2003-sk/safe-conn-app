'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Logo } from '@/components/ui/Logo';
import { supabase } from '@/lib/supabase';
import { authenticatorDestination } from '@/lib/mfaNavigation.mjs';

export default function VerifyAuthenticatorPage() {
  const next = authenticatorDestination(useSearchParams().get('next'));
  const [factors, setFactors] = useState<{ id: string; label: string }[]>([]);
  const [selected, setSelected] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return;
      if (!session) {
        window.location.replace('/auth/login');
        return;
      }
      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const { data, error: factorError } = await supabase.auth.mfa.listFactors();
      if (!active) return;
      if (assuranceError || factorError) {
        setError('Could not load the verification step. Refresh and try again.');
      } else if (assurance.currentLevel === 'aal2' || !data.all.some((factor) => factor.status === 'verified')) {
        window.location.replace(next);
        return;
      } else if (!data.totp.length) {
        setError('This account has no verified authenticator app. Contact support if you cannot sign in.');
      } else {
        setFactors(data.totp.map(({ id, friendly_name }) => ({ id, label: friendly_name || 'Authenticator app' })));
        setSelected(data.totp[0].id);
      }
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [next]);

  async function verify() {
    if (busy || !selected || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError('');
    const result = await supabase.auth.mfa.challengeAndVerify({ factorId: selected, code });
    if (result.error) {
      setError('The verification code could not be confirmed. Enter the current code and try again.');
      setCode('');
      setBusy(false);
      return;
    }
    window.location.replace(next);
  }

  async function cancel() {
    setBusy(true);
    const result = await supabase.auth.signOut({ scope: 'local' });
    if (result.error) {
      setError('Could not cancel this sign-in. Try again.');
      setBusy(false);
      return;
    }
    window.location.replace('/auth/login');
  }

  return (
    <div className="auth-page">
      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-brand"><Logo size={40} /><span className="brand-name">Safe Conn</span></div>
          <h1 className="auth-title">Verify your sign-in</h1>
          <p className="auth-sub">Enter the six-digit code from your authenticator app.</p>
          {loading && <LoadingSkeleton kind="form" label="Loading verification" />}
          <form className="auth-form" onSubmit={(event) => { event.preventDefault(); void verify(); }}>
            {factors.length > 1 && (
              <label className="field-label">
                Authenticator
                <select className="input" value={selected} onChange={(event) => setSelected(event.target.value)} disabled={busy}>
                  {factors.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
            )}
            {selected && (
              <div>
                <label className="field-label" htmlFor="sign-in-code">Verification code</label>
                <input id="sign-in-code" className="input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
                  maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus required />
              </div>
            )}
            {error && <div className="error-banner" role="alert">{error}</div>}
            {selected && <button className="btn btn-primary" disabled={busy || code.length !== 6} type="submit">Verify and continue</button>}
            <button className="link-btn" type="button" disabled={busy} onClick={() => void cancel()}>Cancel sign-in</button>
          </form>
        </div>
      </section>
    </div>
  );
}
