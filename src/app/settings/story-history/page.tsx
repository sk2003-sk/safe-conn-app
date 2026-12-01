import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/serverSession';
import { fetchStoryHistory } from '@/lib/storyQueries';

const PAGE_SIZE = 18;
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

export default async function StoryHistoryPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const [{ page: requested }, { client, user }] = await Promise.all([searchParams, getServerSession()]);
  if (!user) redirect('/auth/login');

  const number = typeof requested === 'string' && /^[1-9]\d*$/.test(requested) ? Number(requested) : 1;
  const page = Number.isSafeInteger(number * PAGE_SIZE) ? number : 1;
  const { stories, hasMore } = await fetchStoryHistory(client, user.uid, (page - 1) * PAGE_SIZE, PAGE_SIZE);
  if (!stories.length && page > 1) redirect('/settings/story-history');

  return (
    <div className="page feed-page">
      <div className="feed-column">
        <header className="feed-title">
          <h1>Story history</h1>
          <p>Your expired stories appear here after 24 hours.</p>
          <Link href="/settings" className="link-btn">Back to Settings</Link>
        </header>
        {stories.length === 0 ? <p className="feed-card rail-empty">No expired stories yet.</p> : (
          <div className="story-history-grid">
            {stories.map((story) => (
              <figure className="feed-card story-history-item" key={story.id}>
                {story.fileType === 'video' ? <video src={story.fileUrl} controls playsInline preload="none" />
                  : <img src={story.fileUrl} loading="lazy" alt="Archived story" />}
                <figcaption>
                  <time dateTime={story.createdAt}>{dateFormat.format(new Date(story.createdAt))}</time>
                </figcaption>
              </figure>
            ))}
          </div>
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
