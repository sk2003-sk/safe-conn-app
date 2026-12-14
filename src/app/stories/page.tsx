import CreateStory from '@/components/Story/CreateStory';
import StoryCarousel from '@/components/Story/StoryCarousel';

import { redirect } from 'next/navigation';
import { getServerIdentity, getServerSession } from '@/lib/serverSession';
import { fetchStories } from '@/lib/storyQueries';

export default async function StoriesPage() {
  const { client, uid } = await getServerIdentity();
  if (!uid) redirect('/auth/login');
  const [{ user }, stories] = await Promise.all([getServerSession(), fetchStories(client).catch(() => null)]);
  if (!user) redirect('/auth/login');
  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Stories</h1>
          <p>Photos and videos from the last 24 hours.</p>
        </header>

        <div className="feed-card">
          <StoryCarousel key={user.uid} initialStories={stories} initialUser={user} initialNow={Date.now()} />
        </div>

        <div className="feed-card create-story-card">
          <h2 className="card-title">Share to your story</h2>
          <CreateStory />
        </div>
      </div>
    </div>
  );
}
