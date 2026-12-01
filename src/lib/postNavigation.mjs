const POST_PATH = /^\/p\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i;

const STORY_PATH = /^\/stories\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

/** @param {string} pathname */
export function isSharePath(pathname) {
  return Boolean(postIdFromPath(pathname) || STORY_PATH.test(pathname));
}

/** @param {string} pathname */
export function postIdFromPath(pathname) {
  return POST_PATH.exec(pathname)?.[1] ?? null;
}

/** @param {string} search */
export function sharedContentFromSearch(search) {
  const next = new URLSearchParams(search).get('next');
  return next && isSharePath(next) ? next : null;
}

/** @param {string | null} raw */
export function parseSavedPosts(raw) {
  try {
    /** @type {unknown} */
    const value = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value)) return [];
    return [...new Set(value.flatMap((id) => (
      typeof id === 'string' && postIdFromPath(`/p/${id}`) ? [id.toLowerCase()] : []
    )))];
  } catch {
    return [];
  }
}

/** @param {string[]} ids @param {string} id */
export function toggleSavedPost(ids, id) {
  if (!postIdFromPath(`/p/${id}`)) return ids;
  const key = id.toLowerCase();
  return ids.includes(key) ? ids.filter((savedId) => savedId !== key) : [key, ...ids];
}
