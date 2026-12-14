'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/store/useToast';

type TotpFactor = { id: string; friendly_name?: string; status: 'verified' | 'unverified' };
type Enrollment = { id: string; qrCode: string; secret: string };

const qrPrefix = 'data:image/svg+xml;utf-8,';

export function SecuritySettings() {
  const [factors, setFactors] = useState<TotpFactor[]>([]);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const refreshFactors = useCallback(async () => {
    setLoadError(false);
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      setLoaded(false);
      setLoadError(true);
      return;
    }
    setFactors(data.all.filter((factor) => factor.factor_type === 'totp').map((factor) => ({
      id: factor.id,
      friendly_name: factor.friendly_name,
      status: factor.status,
    })));
    setLoaded(true);
  }, []);

  useEffect(() => { void refreshFactors(); }, [refreshFactors]);

  const beginEnrollment = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Authenticator app',
        issuer: 'Safe Conn',
      });
      if (error) throw error;
      const rawQr = data.totp.qr_code;
      const svg = rawQr.startsWith(qrPrefix) ? rawQr.slice(qrPrefix.length) : rawQr;
      const qrCode = svg.trimStart().startsWith('<') ? qrPrefix + encodeURIComponent(svg) : rawQr;
      setEnrollment({ id: data.id, qrCode, secret: data.totp.secret });
      toast.success('Scan the QR code with your authenticator app.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not start two-step verification.');
    } finally {
      setBusy(false);
    }
  };

  const verifyEnrollment = async (event: FormEvent<HTMLFormElement>, factorId: string) => {
    event.preventDefault();
    if (!/^\d{6,8}$/.test(code.trim())) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
      if (error) throw error;
      setEnrollment(null);
      setCode('');
      await refreshFactors();
      toast.success('Two-step verification is enabled.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'That verification code could not be confirmed.');
    } finally {
      setBusy(false);
    }
  };

  const removeFactor = async (factor: TotpFactor) => {
    if (!window.confirm('Remove this authenticator? You will no longer have this two-step sign-in factor.')) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (error) throw error;
      await refreshFactors();
      toast.success('Authenticator removed.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not remove this authenticator.');
    } finally {
      setBusy(false);
    }
  };

  const verified = factors.filter((factor) => factor.status === 'verified');
  const pending = factors.find((factor) => factor.status === 'unverified');

  return (
    <section className="feed-card security-settings" aria-labelledby="security-settings-title">
      <div className="security-settings-heading">
        <div>
          <h2 id="security-settings-title">Two-step verification</h2>
          <p>Use an authenticator app to add a second check when signing in.</p>
        </div>
        <span className={`security-status ${verified.length ? 'is-enabled' : ''}`}>
          {loaded ? (verified.length ? 'Enabled' : 'Off') : '—'}
        </span>
      </div>

      {verified.map((factor) => (
        <div className="security-factor" key={factor.id}>
          <span>{factor.friendly_name || 'Authenticator app'}</span>
          <button className="btn btn-ghost danger" type="button" disabled={busy} onClick={() => void removeFactor(factor)}>
            Remove
          </button>
        </div>
      ))}

      {!loaded && !loadError ? <LoadingSkeleton kind="form" label="Loading security settings" /> : null}
      {loadError ? (
        <div>
          <p className="security-hint" role="alert">Could not load two-step verification settings.</p>
          <button className="btn btn-ghost" type="button" onClick={() => void refreshFactors()}>Try again</button>
        </div>
      ) : null}
      {loaded && !enrollment && !pending && verified.length === 0 ? (
        <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void beginEnrollment()}>
          {busy ? 'Starting…' : 'Set up authenticator'}
        </button>
      ) : null}

      {pending && !enrollment ? (
        <div className="security-pending">
          <p>There is an unfinished authenticator setup. If you already scanned its QR code, verify it here; otherwise remove it to start again.</p>
          <form className="security-actions" onSubmit={(event) => void verifyEnrollment(event, pending.id)}>
            <label className="security-code-label" htmlFor="pending-authenticator-code">Verification code</label>
            <input
              id="pending-authenticator-code"
              className="field-input security-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,8}"
              maxLength={8}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
              required
            />
            <button className="btn btn-primary" type="submit" disabled={busy || !/^\d{6,8}$/.test(code)}>
              {busy ? 'Verifying…' : 'Verify and enable'}
            </button>
          </form>
          <button className="btn btn-ghost danger" type="button" disabled={busy} onClick={() => void removeFactor(pending)}>Remove unfinished setup</button>
        </div>
      ) : null}

      {enrollment ? (
        <form className="security-enrollment" onSubmit={(event) => void verifyEnrollment(event, enrollment.id)}>
          <p>Scan this code in your authenticator app, then enter the current six-digit code.</p>
          <img src={enrollment.qrCode} alt="Authenticator setup QR code" width={192} height={192} />
          <label className="security-secret-label" htmlFor="authenticator-secret">Can’t scan? Enter this setup key manually</label>
          <code id="authenticator-secret" className="security-secret">{enrollment.secret}</code>
          <label className="security-code-label" htmlFor="authenticator-code">Verification code</label>
          <input
            id="authenticator-code"
            className="field-input security-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6,8}"
            maxLength={8}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
            required
          />
          <div className="security-actions">
            <button className="btn btn-primary" type="submit" disabled={busy || !/^\d{6,8}$/.test(code)}>
              {busy ? 'Verifying…' : 'Verify and enable'}
            </button>
            <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => {
              setEnrollment(null);
              setCode('');
              void refreshFactors();
            }}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
