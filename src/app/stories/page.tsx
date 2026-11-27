import CreateStory from '@/components/Story/CreateStory';
import StoryCarousel from '@/components/Story/StoryCarousel';

export default function StoriesPage() {
  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Stories</h1>
          <p>Fresh moments from the last 24 hours. Every image is AI-screened before it appears.</p>
        </header>

        <div className="feed-card">
          <StoryCarousel />
        </div>

        <div className="feed-card create-story-card">
          <h2 className="card-title">Share to your story</h2>
          <CreateStory />
        </div>
      </div>
    </div>
  );
}
