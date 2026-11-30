export const STORY_MEDIA_BUCKET = 'story-media';

export function storyMediaPath(userId: string, path: string) {
  const [owner, folder, filename, extra] = path.split('/');
  return owner === userId && folder === 'stories' && !!filename && extra === undefined;
}

export const STORY_ID_PATTERN = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function sharedStoryPath(id: string) {
  return `/stories?story=${encodeURIComponent(id)}`;
}

export function signedInDestination(search: string) {
  const story = new URLSearchParams(search).get('story');
  return story && STORY_ID_PATTERN.test(story) ? sharedStoryPath(story) : '/posts';
}
