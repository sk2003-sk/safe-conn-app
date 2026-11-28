import { Logo } from '@/components/ui/Logo';

export default function Loading() {
  return (
    <div className="page" aria-busy="true" aria-live="polite">
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '50vh' }}>
        <div className="splash-inner">
          <Logo size={40} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="spinner dark" />
            Loading…
          </div>
        </div>
      </div>
    </div>
  );
}