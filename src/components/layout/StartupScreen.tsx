import { Logo } from '@/components/ui/Logo';
import { startupIconSize } from '@/lib/appleStartupImages.mjs';

export function StartupScreen({ overlay = false }: { overlay?: boolean }) {
  return (
    <div className={overlay ? 'app-startup app-startup-overlay' : 'app-startup'}
      data-startup-pending={overlay ? undefined : ''} role="status" aria-label="Opening Safe Conn" aria-busy="true">
      <Logo size={startupIconSize} />
    </div>
  );
}
