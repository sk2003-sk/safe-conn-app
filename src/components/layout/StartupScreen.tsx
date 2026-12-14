import { Logo } from '@/components/ui/Logo';
import { startupIconSize } from '@/lib/appleStartupImages.mjs';

export function StartupScreen() {
  return (
    <div className="app-startup" role="status" aria-label="Opening Safe Conn" aria-busy="true">
      <Logo size={startupIconSize} />
    </div>
  );
}
