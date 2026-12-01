import { createClient } from '@supabase/supabase-js';
import { url } from '@/lib/supabaseConfig';
import { getServerIdentity } from '@/lib/serverSession';
import { STORY_ID_PATTERN, STORY_MEDIA_BUCKET, storyMediaPath } from '@/lib/storyMedia';

const privateHeaders = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const [{ storyId }, { client, uid }] = await Promise.all([params, getServerIdentity()]);
  if (!uid) return new Response(null, { status: 401, headers: privateHeaders });
  if (!STORY_ID_PATTERN.test(storyId)) return new Response(null, { status: 404, headers: privateHeaders });

  const { data: story, error } = await client.from('stories').select('user_id,file_url').eq('id', storyId).maybeSingle();
  if (error) return new Response(null, { status: 503, headers: privateHeaders });
  const path = story && storyMediaPath(story.user_id, story.file_url);
  if (!path) return new Response(null, { status: 404, headers: privateHeaders });

  const storageKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!storageKey) return new Response(null, { status: 503, headers: privateHeaders });
  const storage = createClient(url, storageKey, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
  const { data } = await storage.from(STORY_MEDIA_BUCKET).createSignedUrl(path, 30);
  if (!data) return new Response(null, { status: 404, headers: privateHeaders });

  const range = request.headers.get('range');
  const media = await fetch(data.signedUrl, {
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
