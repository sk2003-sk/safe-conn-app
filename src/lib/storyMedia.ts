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

export function storyMediaUrl(id: string, value: string) {
  return value.startsWith(STORY_MEDIA_PREFIX) ? `/api/story-media/${encodeURIComponent(id)}` : value;
}
