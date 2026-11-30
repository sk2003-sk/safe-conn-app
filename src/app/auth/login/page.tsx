'use client';

import Login from '@/components/Auth/Login';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';

const FEATURES = [
  { icon: 'shield' as const, text: 'Every message, post, and story is screened by AI before it goes out.' },
  { icon: 'mail' as const, text: 'Email and password sign-in — free, with no SMS and no phone number.' },
  { icon: 'users' as const, text: 'Find people by username, name, or email, follow them, and start a private chat.' },
];

export default function LoginPage() {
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
            Private conversations,
            <br />
            <span className="gradient-text">protected by AI.</span>
          </h1>
          <p>
            Safe Conn is a messaging space for people who want respectful, verified conversations — with an AI
            safety check standing between harmful content and your inbox.
          </p>
        </div>

        <ul className="auth-features">
          {FEATURES.map((feature) => (
            <li key={feature.text} className="auth-feature">
              <span className="auth-feature-icon">
                <Icon name={feature.icon} size={15} />
              </span>
              {feature.text}
            </li>
          ))}
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-brand">
            <Logo size={40} />
            <span className="brand-name">Safe Conn</span>
          </div>

          <Login />

          <p className="auth-alt">
            Sign-in is for individuals. Group chats and broadcasts are not enabled.
          </p>
        </div>
      </section>
    </div>
  );
}
