import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/serverSession';
import { Avatar } from '@/components/ui/Avatar';
import { FollowButton } from '@/components/User/FollowButton';
import type { UserProfile } from '@/types';

const PAGE_SIZE = 24;

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const [{ page: requestedPage }, { client, user }] = await Promise.all([searchParams, getServerSession()]);
  if (!user) redirect('/auth/login');

  const parsedPage = typeof requestedPage === 'string' && /^[1-9]\d*$/.test(requestedPage)
    ? Number(requestedPage)
    : 1;
  const page = Number.isSafeInteger(parsedPage * PAGE_SIZE) ? parsedPage : 1;
  const offset = (page - 1) * PAGE_SIZE;
  const { data, error } = await client.from('profiles')
    .select('id,name,username,avatar_url')
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .range(offset, offset + PAGE_SIZE);
  if (error) throw new Error(error.message);
  if (!data.length && page > 1) redirect('/explore/people');

  const people: UserProfile[] = data.slice(0, PAGE_SIZE).map((row) => ({
    uid: row.id,
    name: /^[^\s@]+@[^\s@]+$/.test(row.name) ? row.username || 'Member' : row.name,
    username: row.username ?? undefined,
    avatarUrl: row.avatar_url,
  }));
  const hasNextPage = data.length > PAGE_SIZE;

  return (
    <div className="page explore-page">
      <div className="explore-col">
        <header className="explore-head">
          <h1>All people</h1>
          <Link href="/explore" className="link-btn">Back to Explore</Link>
        </header>

        <section className="feed-card explore-people" aria-label="People directory">
          {people.length === 0 ? (
            <div className="rail-empty">No profiles to show.</div>
          ) : people.map((profile) => (
            <div className="follow-row" key={profile.uid}>
              <Link href={`/profile/${profile.username || profile.uid}`} className="follow-person">
                <Avatar name={profile.name} size={44} src={profile.avatarUrl} />
                <span>
                  <span className="follow-name">{profile.username ? `@${profile.username}` : profile.name}</span>
                  {profile.username ? <span className="follow-sub">{profile.name}</span> : null}
                </span>
              </Link>
              {profile.uid === user.uid ? <span className="follow-sub">You</span> : <FollowButton target={profile} />}
            </div>
          ))}
        </section>

        {page > 1 || hasNextPage ? (
          <nav aria-label="People directory pages" className="people-pagination">
            {page > 1 ? (
              <Link className="btn btn-ghost" href={page === 2 ? '/explore/people' : `?page=${page - 1}`}>Previous</Link>
            ) : null}
            <span>Page {page}</span>
            {hasNextPage ? (
              <Link className="btn btn-ghost" href={`?page=${page + 1}`}>Next</Link>
            ) : null}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
