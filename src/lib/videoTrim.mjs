export function normalizeVideoTrim(start, end, duration) {
  if (![start, end, duration].every(Number.isFinite) || duration < 1) return null;
  const safeStart = Math.max(0, Math.min(start, duration - 1));
  const safeEnd = Math.max(safeStart + 1, Math.min(end, duration));
  if (safeEnd > duration) return null;
  return { start: safeStart, end: safeEnd };
}

export function videoTrimProgress(currentTime, start, end) {
  if (![currentTime, start, end].every(Number.isFinite) || end <= start) return 0;
  return Math.max(0, Math.min(1, (currentTime - start) / (end - start)));
}
