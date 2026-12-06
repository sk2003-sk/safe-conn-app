export const STORY_MEDIA_BUCKET = 'story-media';
export const STORY_MEDIA_PREFIX = 'story-media:';
export const STORY_ID_PATTERN = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function storyMediaPath(userId: string, value: string) {
  if (!value.startsWith(STORY_MEDIA_PREFIX)) return null;
  const path = value.slice(STORY_MEDIA_PREFIX.length);
  const [owner, folder, filename, extra] = path.split('/');
  return owner === userId && folder === 'stories' && /^[\w.-]+$/.test(filename ?? '')
    && filename !== '.' && filename !== '..' && extra === undefined ? path : null;
}

export function legacyStoryMediaPath(userId: string, value: string, supabaseUrl: string) {
  let mediaUrl: URL;
  let projectOrigin: string;
  try {
    mediaUrl = new URL(value);
    projectOrigin = new URL(supabaseUrl).origin;
  } catch {
    return null;
  }
  if (mediaUrl.origin !== projectOrigin || mediaUrl.username || mediaUrl.password || mediaUrl.search || mediaUrl.hash) return null;
  const publicPrefix = '/storage/v1/object/public/media/';
  if (!mediaUrl.pathname.startsWith(publicPrefix)) return null;
  let objectPath: string;
  try { objectPath = decodeURIComponent(mediaUrl.pathname.slice(publicPrefix.length)); }
  catch { return null; }
  const [owner, folder, filename, extra] = objectPath.split('/');
  return owner === userId && ['stories', 'posts'].includes(folder ?? '')
    && /^[\w.-]+$/.test(filename ?? '') && filename !== '.' && filename !== '..' && extra === undefined
    ? objectPath : null;
}

export function storyMediaUrl(id: string) {
  return `/api/story-media/${encodeURIComponent(id)}`;
}
