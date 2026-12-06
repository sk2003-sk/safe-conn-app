const HASHTAG = /#[\p{L}\p{N}_]{2,30}/gu;

export function rankHashtags(captions = []) {
  const counts = new Map();
  for (const caption of captions) {
    const tags = new Set((String(caption ?? '').match(HASHTAG) ?? []).map((tag) => tag.toLocaleLowerCase()));
    for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts].map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 8);
}

export function matchesHashtag(caption, tag) {
  const normalized = String(tag ?? '').trim().toLocaleLowerCase();
  if (!/^#[\p{L}\p{N}_]{2,30}$/u.test(normalized)) return false;
  return [...(String(caption ?? '').match(HASHTAG) ?? [])]
    .some((candidate) => candidate.toLocaleLowerCase() === normalized);
}

export function filterExplorePosts(posts = [], mediaType = 'all') {
  if (!['all', 'image', 'video', 'text'].includes(mediaType)) return [];
  return posts.filter((post) => mediaType === 'all'
    || (mediaType === 'text' ? !post.fileType : post.fileType === mediaType));
}
