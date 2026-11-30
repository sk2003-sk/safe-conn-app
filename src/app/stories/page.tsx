import CreateStory from '@/components/Story/CreateStory';
import StoryCarousel from '@/components/Story/StoryCarousel';

import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/serverSession';
import { fetchStories } from '@/lib/storyQueries';

export default async function StoriesPage() {
  const { client, user } = await getServerSession();
  if (!user) redirect('/auth/login');
  const stories = await fetchStories(client).catch(() => null);
  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Stories</h1>
          <p>Fresh moments from the last 24 hours. Every image is AI-screened before it appears.</p>
        </header>

        <div className="feed-card">
          <StoryCarousel key={user.uid} initialStories={stories} />
        </div>

        <div className="feed-card create-story-card">
          <h2 className="card-title">Share to your story</h2>
          <CreateStory />
        </div>
      </div>
    </div>
  );
}
