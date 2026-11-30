import CreateStory from '@/components/Story/CreateStory';
import StoryCarousel from '@/components/Story/StoryCarousel';

import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/serverSession';
import { STORY_ID_PATTERN } from '@/lib/storyMedia';
import { fetchSharedStory, fetchStories } from '@/lib/storyQueries';

export default async function StoriesPage({ searchParams }: { searchParams: Promise<{ story?: string }> }) {
  const { client, user } = await getServerSession();
  if (!user) redirect('/auth/login');
  const { story } = await searchParams;
  const [stories, shared] = await Promise.all([
    fetchStories(client).catch(() => null),
    typeof story === 'string' && STORY_ID_PATTERN.test(story) ? fetchSharedStory(client, story) : null,
  ]);
  const initialStories = shared ? [shared, ...(stories ?? []).filter((item) => item.id !== shared.id)] : stories;
  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Stories</h1>
          <p>Photos and videos from the last 24 hours.</p>
        </header>

        <div className="feed-card">
          {story && !shared ? <p className="rail-empty">This story has expired or its audience does not include your account.</p> : null}
          <StoryCarousel key={`${user.uid}:${shared?.id ?? ''}`} initialStories={initialStories} sharedStoryId={shared?.id} />
        </div>

        <div className="feed-card create-story-card">
          <h2 className="card-title">Share to your story</h2>
          <CreateStory />
        </div>
      </div>
    </div>
  );
}
