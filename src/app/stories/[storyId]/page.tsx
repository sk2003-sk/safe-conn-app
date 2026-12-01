import { redirect } from 'next/navigation';
import StoryCarousel from '@/components/Story/StoryCarousel';
import { getServerSession } from '@/lib/serverSession';
import { STORY_ID_PATTERN } from '@/lib/storyMedia';
import { fetchStories } from '@/lib/storyQueries';

export default async function SharedStoryPage({ params }: { params: Promise<{ storyId: string }> }) {
  const [{ storyId }, { client, user }] = await Promise.all([params, getServerSession()]);
  if (!user) redirect('/auth/login');
  const [story] = STORY_ID_PATTERN.test(storyId) ? await fetchStories(client, storyId) : [];
  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title"><h1>Shared story</h1></header>
        <div className="feed-card">
          {story
            ? <StoryCarousel key={story.id} initialStories={[story]} initialUser={user} initialNow={Date.now()} sharedStory={story} />
            : <p>This story has expired or is unavailable to you.</p>}
        </div>
      </div>
    </div>
  );
}
