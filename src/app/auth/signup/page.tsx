'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  MIN_PASSWORD_LENGTH,
  isValidEmail,
  isValidPassword,
  signUpWithEmail,
} from '@/lib/authService';
import { MAX_FILE_BYTES, uploadFile } from '@/lib/storage';
import { ensureUser, queueSignupProfile, updateUser } from '@/lib/userService';
import {
  isUsernameAvailable,
  isValidUsername,
  normalizeUsername,
  reserveUsername,
} from '@/lib/usernameService';
import { sharedContentFromSearch } from '@/lib/postNavigation.mjs';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/store/useToast';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';

type Step = 1 | 2;
type UsernameStatus = 'idle' | 'invalid' | 'checking' | 'available' | 'taken' | 'unknown';

const MIN_AGE = 13;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 108 }, (_, i) => String(THIS_YEAR - MIN_AGE - i));

function daysInMonth(year: string, month: string) {
  if (!year || !month) return 31;
  return new Date(Number(year), Number(month), 0).getDate();
}

function ageOn(dateString: string) {
  const dob = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return Number.NaN;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const month = now.getMonth() - dob.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}

export default function SignupPage() {
  const router = useRouter();
  const sharedContent = sharedContentFromSearch(useSearchParams().toString());
  const me = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);

  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [birth, setBirth] = useState({ year: '', month: '', day: '' });
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const birthday = birth.year && birth.month && birth.day
    ? `${birth.year}-${birth.month}-${String(birth.day).padStart(2, '0')}`
    : '';

  const setBirthPart = (part: 'year' | 'month' | 'day', value: string) => {
    setBirth((prev) => {
      const next = { ...prev, [part]: value };
      const max = daysInMonth(next.year, next.month);
      if (next.day && Number(next.day) > max) next.day = String(max);
      return next;
    });
  };

  useEffect(() => {
    if (me && !loading) router.replace(sharedContent ?? '/posts');
  }, [me, loading, router, sharedContent]);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(null);
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  useEffect(() => {
    if (step !== 2) return;
    const candidate = normalizeUsername(username);
    if (!candidate) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidUsername(candidate)) {
      setUsernameStatus('invalid');
      return;
    }

    setUsernameStatus('checking');
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const available = await isUsernameAvailable(candidate);
        if (active) setUsernameStatus(available ? 'available' : 'taken');
      } catch (checkError) {
        console.error(checkError);
        if (active) setUsernameStatus('unknown');
      }
    }, 400);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [username, step]);

  const continueToUsername = () => {
    setError('');
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!isValidPassword(password)) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }
    if (!birthday) {
      setError('Add your birthday. You must be at least 13 to join.');
      return;
    }
    const age = ageOn(birthday);
    if (!Number.isFinite(age) || age < MIN_AGE) {
      setError('You must be at least 13 years old to use Safe Conn.');
      return;
    }
    if (age > 120) {
      setError('Check your birthday and try again.');
      return;
    }
    setStep(2);
  };

  const pickAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] || null;
    event.target.value = '';
    if (!selected) return;
    if (!selected.type.startsWith('image/')) {
      toast.error('Profile photos must be images.');
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      toast.error('Images must be 50 MB or smaller.');
      return;
    }
    setAvatarFile(selected);
  };

  const createAccount = async () => {
    if (loading) return;
    setError('');

    const chosen = normalizeUsername(username);
    const fullName = name.trim();
    if (!isValidUsername(chosen)) {
      setError('Choose a username with 3–24 letters, numbers, periods, or underscores.');
      return;
    }
    if (fullName.length < 2) {
      setError('Add your full name so people recognise you.');
      return;
    }
    if (usernameStatus === 'taken') {
      setError('That username is taken. Try another one.');
      return;
    }

    setLoading(true);
    try {
      try {
        if (!(await isUsernameAvailable(chosen))) {
          setError('That username is taken. Try another one.');
          setLoading(false);
          return;
        }
      } catch (checkError) {
        // The usernames collection may be locked down until rules are deployed.
        console.error(checkError);
      }

      queueSignupProfile({ name: fullName, birthday });
      const credential = await signUpWithEmail(email, password);
      const uid = credential.user.uid;

      let actualUsername = chosen;
      try {
        await reserveUsername(chosen, uid);
      } catch (reserveError) {
        console.error(reserveError);
        actualUsername = `${chosen.slice(0, 16)}${uid.slice(-4).toLowerCase()}`;
        try {
          await reserveUsername(actualUsername, uid);
        } catch (fallbackError) {
          console.error(fallbackError);
        }
        if (actualUsername !== chosen) {
          toast.error(`@${chosen} was just taken, so your username is @${actualUsername}.`);
        }
      }

      await ensureUser(credential.user);
      let profile = await updateUser(uid, {
        name: fullName,
        username: actualUsername,
        birthday,
      });

      if (avatarFile) {
        try {
          const uploaded = await uploadFile('avatars', avatarFile);
          profile = (await updateUser(uid, { avatarUrl: uploaded.url })) || profile;
        } catch (avatarError) {
          console.error(avatarError);
          toast.error('Account created, but the photo could not upload. Add it in Edit profile.');
        }
      }

      if (profile) setUser(profile);
      toast.success(`Welcome to Safe Conn, @${actualUsername}.`);
      router.replace(sharedContent ?? '/posts');
    } catch (signupError) {
      console.error(signupError);
      setError(signupError instanceof Error ? signupError.message : 'Could not create your account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-art" aria-hidden="true">
        <div className="brand">
          <Logo size={52} />
          <div>
            <div className="brand-name">Safe Conn</div>
            <div className="brand-sub">AI protected social</div>
          </div>
        </div>

        <div className="auth-headline">
          <h1>
            Your people.
            <br />
            <span className="gradient-text">Your moments.</span>
          </h1>
          <p>
            Create an account to share photos, follow the people you care about, and message them with AI
            protection on every conversation.
          </p>
        </div>

        <ul className="auth-features">
          <li className="auth-feature">
            <span className="auth-feature-icon">
              <Icon name="user" size={15} />
            </span>
            Pick a username so friends can find you.
          </li>
          <li className="auth-feature">
            <span className="auth-feature-icon">
              <Icon name="image" size={15} />
            </span>
            Share photos and 24-hour stories.
          </li>
          <li className="auth-feature">
            <span className="auth-feature-icon">
              <Icon name="shield" size={15} />
            </span>
            Every message and post is screened by AI.
          </li>
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-card signup-card">
          <div className="auth-card-brand">
            <Logo size={40} />
            <span className="brand-name">Safe Conn</span>
          </div>

          <div className="signup-steps" aria-hidden="true">
            <span className={step >= 1 ? 'active' : ''} />
            <span className={step >= 2 ? 'active' : ''} />
          </div>

          {step === 2 ? (
            <button
              type="button"
              className="signup-back"
              onClick={() => {
                setError('');
                setStep(1);
              }}
              disabled={loading}
            >
              <Icon name="arrow-left" size={15} />
              Back
            </button>
          ) : null}

          <h1 className="auth-title">{step === 1 ? 'Create your account' : 'Choose your username'}</h1>
          <p className="auth-sub">
            {step === 1
              ? 'Sign up with an email and password. No phone number and no SMS needed.'
              : 'This is how people find and mention you on Safe Conn.'}
          </p>

          {step === 1 ? (
            <form
              className="auth-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                continueToUsername();
              }}
            >
              <div>
                <label className="field-label" htmlFor="signup-email">
                  Email address
                </label>
                <input
                  id="signup-email"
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
                <label className="field-label" htmlFor="signup-password">
                  Password
                </label>
                <div className="input-wrap">
                  <input
                    id="signup-password"
                    name="password"
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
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

              <div>
                <label className="field-label" htmlFor="signup-confirm-password">
                  Confirm password
                </label>
                <div className="input-wrap">
                  <input
                    id="signup-confirm-password"
                    name="confirmPassword"
                    className="input"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Type it again"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowConfirm((value) => !value)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    <Icon name={showConfirm ? 'eye-off' : 'eye'} size={17} />
                  </button>
                </div>
                {confirmPassword.length > 0 && confirmPassword !== password && (
                  <p className="field-hint field-hint-error">Passwords do not match yet.</p>
                )}
              </div>

              <div>
                <span className="field-label" id="birthday-label">
                  Birthday
                </span>
                <div className="birthday-picker" role="group" aria-labelledby="birthday-label">
                  <select
                    className="input"
                    aria-label="Day"
                    value={birth.day}
                    onChange={(event) => setBirthPart('day', event.target.value)}
                  >
                    <option value="" disabled>
                      Day
                    </option>
                    {Array.from({ length: daysInMonth(birth.year, birth.month) }, (_, i) => String(i + 1)).map(
                      (day) => (
                        <option key={day} value={day}>
                          {day}
                        </option>
                      ),
                    )}
                  </select>
                  <select
                    className="input"
                    aria-label="Month"
                    value={birth.month}
                    onChange={(event) => setBirthPart('month', event.target.value)}
                  >
                    <option value="" disabled>
                      Month
                    </option>
                    {MONTHS.map((month, index) => (
                      <option key={month} value={String(index + 1).padStart(2, '0')}>
                        {month}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input"
                    aria-label="Year"
                    value={birth.year}
                    onChange={(event) => setBirthPart('year', event.target.value)}
                  >
                    <option value="" disabled>
                      Year
                    </option>
                    {YEARS.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="hint" style={{ marginTop: 6 }}>
                  You must be at least 13 years old. Your birthday is never shown on your profile.
                </p>
              </div>

              {error ? (
                <div className="error-banner" role="alert">
                  <Icon name="alert" size={15} />
                  <span>{error}</span>
                </div>
              ) : null}

              <button type="submit" className="btn btn-primary" disabled={loading}>
                Continue
                <Icon name="arrow-up" size={16} style={{ transform: 'rotate(45deg)' }} />
              </button>

              <div className="auth-links">
                <span className="hint">Already have an account?</span>
                <Link href={sharedContent ? { pathname: '/auth/login', query: { next: sharedContent } } : '/auth/login'} className="link-btn">
                  Sign in
                </Link>
              </div>
            </form>
          ) : (
            <form
              className="auth-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void createAccount();
              }}
            >
              <div className="avatar-picker-row">
                <button
                  type="button"
                  className="avatar-picker"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={loading}
                  aria-label="Choose a profile photo"
                >
                  {avatarPreview ? <img src={avatarPreview} alt="" /> : <Icon name="plus" size={22} />}
                </button>
                <div>
                  <strong style={{ fontSize: 13.5 }}>Add a profile photo</strong>
                  <p className="hint" style={{ margin: '3px 0 0' }}>
                    Optional. You can add or change it later.
                  </p>
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="signup-username">
                  Username
                </label>
                <div className="username-field">
                  <span aria-hidden="true">@</span>
                  <input
                    id="signup-username"
                    name="username"
                    className="input"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="yourname"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoComplete="username"
                    maxLength={24}
                    autoFocus
                  />
                </div>
                {usernameStatus === 'invalid' ? (
                  <p className="username-status taken">
                    3–24 characters using letters, numbers, periods, or underscores.
                  </p>
                ) : usernameStatus === 'checking' ? (
                  <p className="username-status">
                    <span className="spinner dark" /> Checking availability…
                  </p>
                ) : usernameStatus === 'available' ? (
                  <p className="username-status available">@{normalizeUsername(username)} is available.</p>
                ) : usernameStatus === 'taken' ? (
                  <p className="username-status taken">That username is taken.</p>
                ) : null}
              </div>

              <div>
                <label className="field-label" htmlFor="signup-name">
                  Full name
                </label>
                <input
                  id="signup-name"
                  name="name"
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                  maxLength={60}
                />
              </div>

              {error ? (
                <div className="error-banner" role="alert">
                  <Icon name="alert" size={15} />
                  <span>{error}</span>
                </div>
              ) : null}

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? (
                  <>
                    <span className="spinner" /> Creating your account…
                  </>
                ) : (
                  'Create account'
                )}
              </button>
            </form>
          )}

          <p className="auth-legal">
            By creating an account you agree to keep conversations respectful. AI screening blocks harmful
            messages, posts, and stories before they are delivered.
          </p>
        </div>
      </section>

      <input ref={avatarInputRef} type="file" hidden accept="image/*" onChange={pickAvatar} />
    </div>
  );
}
