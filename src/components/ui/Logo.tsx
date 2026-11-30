import Image from 'next/image';

export function Logo({ size = 38, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`logo ${className}`.trim()} style={{ width: size, height: size, borderRadius: Math.round(size * 0.22) }} aria-hidden="true">
      <Image src="/icon.svg" alt="" width={size} height={size} unoptimized loading="eager" />
    </span>
  );
}
