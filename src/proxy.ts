import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isSharePath } from '@/lib/postNavigation.mjs';
import { authenticatorPath } from '@/lib/mfaNavigation.mjs';
import { cookieAccess } from '@/lib/serverAuth';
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

  function redirectTo(destination: URL) {
    const redirect = NextResponse.redirect(destination);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set('Cache-Control', 'private, no-store');
    return redirect;
  }

  const { data, error } = await client.auth.getClaims();
  if (request.nextUrl.pathname === '/') {
    return redirectTo(new URL(error || !data?.claims.sub ? '/auth/login' : '/posts', request.url));
  }
  const status = error || !data?.claims.sub ? 'unauthenticated' : await cookieAccess(client, data.claims.aal);
  if (status === 'unauthenticated') {
    const login = new URL('/auth/login', request.url);
    if (isSharePath(request.nextUrl.pathname)) login.searchParams.set('next', request.nextUrl.pathname);
    return redirectTo(login);
  }
  if (status === 'challenge') {
    return redirectTo(new URL(authenticatorPath(request.nextUrl.pathname), request.url));
  }
  if (status === 'unavailable') {
    return new NextResponse('Sign-in verification is temporarily unavailable. Please retry.', {
      status: 503, headers: { 'Cache-Control': 'private, no-store' },
    });
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {
  matcher: ['/', '/posts/:path*', '/explore/:path*', '/reels/:path*', '/stories/:path*', '/profile/:path*', '/dashboard/:path*',
    '/p/:path*', '/chat/:path*', '/channels/:path*', '/notifications/:path*', '/saved', '/settings/:path*'],
};
