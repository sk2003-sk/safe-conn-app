import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerIdentity } from '@/lib/serverSession';
import { storyExpiresAt } from '@/lib/storyTimeline.mjs';
import { fetchStoryHighlights, fetchStoryHistory } from '@/lib/storyQueries';
import { StoryHighlightManager } from '@/components/Story/StoryHighlightManager';

const PAGE_SIZE = 18;
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

export default async function StoryHistoryPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const [{ page: requested }, { client, uid }] = await Promise.all([searchParams, getServerIdentity()]);
  if (!uid) redirect('/auth/login');

  const number = typeof requested === 'string' && /^[1-9]\d*$/.test(requested) ? Number(requested) : 1;
  const page = Number.isSafeInteger(number * PAGE_SIZE) ? number : 1;
  const [{ stories, hasMore }, { stories: highlightStories }, highlights] = await Promise.all([
    fetchStoryHistory(client, uid, (page - 1) * PAGE_SIZE, PAGE_SIZE),
    fetchStoryHistory(client, uid, 0, 100),
    fetchStoryHighlights(client, uid),
  ]);
  if (!stories.length && page > 1) redirect('/settings/story-history');

  const now = Date.now();

  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Story history</h1>
          <p>Stories you posted, from newest to oldest.</p>
          <Link href="/settings" className="link-btn">Back to Settings</Link>
        </header>
        {highlightStories.length || highlights.length ? <StoryHighlightManager stories={highlightStories} highlights={highlights} /> : null}
        {stories.length === 0 ? <p className="feed-card rail-empty">You haven’t posted a story yet.</p> : (
          <>
          <div className="story-history-grid">
            {stories.map((story) => (
              <figure className="feed-card story-history-item" key={story.id}>
                {story.fileType === 'video' ? <video src={story.fileUrl} controls playsInline preload="none" />
                  : <img src={story.fileUrl} loading="lazy" alt="Your story" />}
                <figcaption>
                  <span className="story-history-status">{storyExpiresAt(story) > now ? 'Active' : 'Expired'}</span>
                  <time dateTime={story.createdAt}>{dateFormat.format(new Date(story.createdAt))}</time>
                </figcaption>
              </figure>
            ))}
          </div>
          </>
        )}
        {page > 1 || hasMore ? (
          <nav className="people-pagination" aria-label="Story history pages">
            {page > 1 ? <Link className="btn btn-ghost" href={`?page=${page - 1}`}>Previous</Link> : null}
            <span>Page {page}</span>
            {hasMore ? <Link className="btn btn-ghost" href={`?page=${page + 1}`}>Next</Link> : null}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
