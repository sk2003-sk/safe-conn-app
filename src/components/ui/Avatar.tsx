export function initialsOf(name: string) {
  const cleaned = (name || '').trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : parts[0].slice(0, 2);
  return letters.toUpperCase();
}

export function Avatar({
  name,
  size = 36,
  src,
}: {
  name: string;
  size?: number;
  src?: string | null;
}) {
  return (
    <div
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.34),
        background: src ? undefined : '#f5f5f5',
        color: src ? undefined : '#000000',
      }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" /> : initialsOf(name)}
    </div>
  );
}
