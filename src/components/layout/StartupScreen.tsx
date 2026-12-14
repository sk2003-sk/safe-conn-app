import { Logo } from '@/components/ui/Logo';

export function StartupScreen() {
  return (
    <div className="app-startup" role="status" aria-label="Opening Safe Conn" aria-busy="true">
      <Logo size={88} />
    </div>
  );
}
