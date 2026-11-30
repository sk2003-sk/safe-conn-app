import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { STORY_ID_PATTERN } from '@/lib/storyMedia';
import { key, url } from '@/lib/supabaseConfig';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies, headers) {
        for (const { name, value } of cookies) request.cookies.set(name, value);
        const updated = NextResponse.next({ request });
        for (const cookie of response.cookies.getAll()) updated.cookies.set(cookie);
        for (const { name, value, options } of cookies) updated.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) updated.headers.set(name, value);
        response = updated;
      },
    },
  });

  const { data, error } = await client.auth.getClaims();
  if (error || !data?.claims.sub) {
    const login = new URL('/auth/login', request.url);
    const story = request.nextUrl.searchParams.get('story');
    if (request.nextUrl.pathname === '/stories' && story && STORY_ID_PATTERN.test(story)) {
      login.searchParams.set('story', story);
    }
    const redirect = NextResponse.redirect(login);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set('Cache-Control', 'private, no-store');
    return redirect;
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {
  matcher: ['/posts/:path*', '/explore/:path*', '/stories/:path*', '/profile/:path*',
    '/p/:path*', '/chat/:path*', '/notifications/:path*', '/settings'],
};
