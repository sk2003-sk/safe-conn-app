const pushHosts = new Set([
  'fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com',
]);

export function browserPushPublicKey() {
  if (process.env.WEB_PUSH_ENABLED !== 'true' || !process.env.VAPID_PRIVATE_KEY) return null;
  return process.env.VAPID_PUBLIC_KEY || null;
}

export function parsePushEndpoint(input: unknown) {
  if (typeof input !== 'string' || input.length > 2048) return null;
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || url.pathname === '/') return null;
    const allowed = pushHosts.has(url.hostname) || url.hostname.endsWith('.push.apple.com')
      || url.hostname.endsWith('.notify.windows.com');
    return allowed ? url.href : null;
  } catch {
    return null;
  }
}
