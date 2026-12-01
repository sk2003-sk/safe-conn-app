/** @param {unknown} value */
export function activityTime(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;
}

/** @param {unknown} local @param {unknown} remote */
export function newestActivityTime(local, remote) {
  return activityTime(remote) > activityTime(local) ? remote : local;
}

/** @param {unknown} local @param {unknown} remote @param {number} now */
export function mergeStoryViews(local, remote, now) {
  /** @type {Record<string, number>} */
  const merged = {};
  for (const source of [local, remote]) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    for (const [id, expiration] of Object.entries(source)) {
      if (!/^[a-f0-9-]{36}$/i.test(id) || typeof expiration !== 'number' || !Number.isFinite(expiration) || expiration <= now) continue;
      merged[id] = Math.max(merged[id] ?? 0, expiration);
    }
  }
  return merged;
}
