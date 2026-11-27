export function Logo({ size = 38, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`logo ${className}`.trim()}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.32) }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 48 48"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={3.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M18.9 19.2c-.5-1.7-2.4-2.9-4.7-2.9-2.9 0-5 1.6-5 3.8 0 5 9.9 2.6 9.9 7.6 0 2.2-2.2 3.8-5.1 3.8-2.4 0-4.3-1.2-4.9-3" />
        <path d="M36.6 18.7a7.2 7.2 0 1 0 0 10.7" />
      </svg>
    </span>
  );
}
