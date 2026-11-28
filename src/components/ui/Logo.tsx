export function Logo({ size = 38, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`logo ${className}`.trim()}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.32) }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 1024 1024" width={size} height={size} fill="none">
        <g stroke="#0095F6" strokeWidth={78} strokeLinecap="round" strokeLinejoin="round">
          <path d="M382 318H250V414H382C438 414 458 442 458 486C458 532 430 558 382 558H250V706H414" />
          <path d="M650 292V728M650 510L864 292M650 510L864 728" />
        </g>
      </svg>
    </span>
  );
}
