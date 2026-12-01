export const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;

/** @param {{createdAt:string}} story */
export function storyExpiresAt(story) {
  return Date.parse(story.createdAt) + STORY_LIFETIME_MS;
}

/**
 * @template {{id:string,userId:string,createdAt:string}} T
 * @param {T[]} stories @param {number} now
 */
export function groupActiveStories(stories, now) {
  /** @type {Map<string,T[]>} */
  const groups = new Map();
  const seen = new Set();
  for (const story of stories) {
    if (seen.has(story.id) || !(storyExpiresAt(story) > now)) continue;
    seen.add(story.id);
    const group = groups.get(story.userId);
    if (group) group.push(story);
    else groups.set(story.userId, [story]);
  }
  for (const group of groups.values()) group.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  return groups;
}
