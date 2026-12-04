import { redirect } from 'next/navigation';
import ProfileContent from '@/components/User/ProfileContent';
import { fetchPosts } from '@/lib/postQueries';
import { fetchStoryHighlights } from '@/lib/storyQueries';
import { getServerSession } from '@/lib/serverSession';
import type { UserProfile } from '@/types';

const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const [{ username }, { client, user }] = await Promise.all([params, getServerSession()]);
  if (!user) redirect('/auth/login');

  const route = username;
  const lookup = route.trim().toLowerCase().replace(/^@+/, '');
  const owner = lookup === 'me' || lookup === user.username?.toLowerCase() || lookup === user.uid;
  let profile: UserProfile | null = null;
  if (owner || /^[a-z0-9._]+$/.test(lookup) || UUID.test(lookup)) {
    const query = client.from('profiles').select('id,name,username,bio,avatar_url,account_visibility');
    const { data } = await (owner ? query.eq('id', user.uid)
      : UUID.test(lookup) ? query.eq('id', lookup)
      : query.ilike('username', lookup.replaceAll('_', '\\_'))).limit(1).maybeSingle();
    if (data) profile = {
      uid: data.id, name: data.name, username: data.username ?? undefined,
      bio: data.bio ?? undefined, avatarUrl: data.avatar_url,
      accountVisibility: data.account_visibility ?? 'public',
    };
  }

  const posts = profile ? await fetchPosts(client, profile.uid).catch(() => []) : [];
  const highlights = profile ? await fetchStoryHighlights(client, profile.uid).catch(() => []) : [];
  return <ProfileContent key={`${user.uid}:${route}`} route={route}
    initialProfile={profile} initialPosts={posts} initialHighlights={highlights} initialUser={user} />;
}
