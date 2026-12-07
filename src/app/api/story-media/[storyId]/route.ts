import { getServerIdentity } from '@/lib/serverSession';
import { cookieAccess } from '@/lib/serverAuth';
import { legacyStoryMediaPath, STORY_ID_PATTERN, STORY_MEDIA_BUCKET, storyMediaPath } from '@/lib/storyMedia';
import { url } from '@/lib/supabaseConfig';

const privateHeaders = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const [{ storyId }, { client, uid, assuranceLevel }] = await Promise.all([params, getServerIdentity()]);
  if (!uid) return new Response(null, { status: 401, headers: privateHeaders });
  if (!STORY_ID_PATTERN.test(storyId)) return new Response(null, { status: 404, headers: privateHeaders });
  const access = await cookieAccess(client, assuranceLevel);
  if (access !== 'allowed') {
    const status = { challenge: 403, unauthenticated: 401, unavailable: 503 }[access];
    return new Response(null, { status, headers: privateHeaders });
  }

  const { data: story, error } = await client.from('stories').select('user_id,file_url,file_type').eq('id', storyId).maybeSingle();
  if (error) return new Response(null, { status: 503, headers: privateHeaders });
  if (!story || !['image', 'video'].includes(story.file_type)) return new Response(null, { status: 404, headers: privateHeaders });
  const path = story && storyMediaPath(story.user_id, story.file_url);
  const legacyPath = story && legacyStoryMediaPath(story.user_id, story.file_url, url);
  if (!path && !legacyPath) return new Response(null, { status: 404, headers: privateHeaders });

  let mediaUrl: string;
  if (path) {
    // Storage evaluates the authenticated viewer's RLS policy before issuing a
    // temporary URL. This keeps the media route aligned with story visibility.
    const { data, error: signingError } = await client.storage
      .from(STORY_MEDIA_BUCKET)
      .createSignedUrl(path, 30);
    if (signingError || !data) return new Response(null, { status: 404, headers: privateHeaders });
    mediaUrl = data.signedUrl;
  } else {
    // Older Stories used the public media bucket. RLS has already authorized
    // this request; reconstruct the source URL only from its validated path.
    const source = new URL(url);
    source.pathname = `/storage/v1/object/public/media/${legacyPath!.split('/').map(encodeURIComponent).join('/')}`;
    mediaUrl = source.toString();
  }

  const range = request.headers.get('range');
  const media = await fetch(mediaUrl, {
    headers: range ? { Range: range } : undefined,
    cache: 'no-store',
    signal: request.signal,
  }).catch(() => null);
  if (!media) return new Response(null, { status: 503, headers: privateHeaders });

  const headers = new Headers(privateHeaders);
  for (const key of ['content-type', 'content-range', 'accept-ranges']) {
    const value = media.headers.get(key);
    if (value) headers.set(key, value);
  }
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  return new Response(media.body, { status: media.status, headers });
}
