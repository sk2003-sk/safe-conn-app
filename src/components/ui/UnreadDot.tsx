export function UnreadDot({ label = 'Unread' }: { label?: string }) {
  return <span className="unread-dot" role="img" aria-label={label} />;
}
