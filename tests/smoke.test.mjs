import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
let server;
let stopped;
let origin;

before(async () => {
  server = spawn(process.execPath, [
    require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '0',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  stopped = once(server, 'close');

  let output = '';
  const ready = new Promise((resolve, reject) => {
    function read(chunk) {
      output += chunk.toString();
      const address = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (address && output.includes('Ready in')) resolve(address[0]);
    }
    server.stdout.on('data', read);
    server.stderr.on('data', read);
    server.once('error', reject);
    server.once('close', () => reject(new Error(output)));
  });
  const deadline = AbortSignal.timeout(20_000);
  origin = await Promise.race([
    ready,
    new Promise((_, reject) => {
      deadline.addEventListener('abort', () => reject(new Error(`Next.js startup timed out.\n${output}`)));
    }),
  ]);
});

after(async () => {
  server?.kill();
  await stopped;
});

const pages = {
  entry: ['/'],
  authentication: ['/auth/login', '/auth/signup', '/auth/reset'],
};

const protectedPages = {
  social: ['/posts', '/explore', '/explore/people', '/stories', '/profile/smoke-user', '/p/00000000-0000-4000-8000-000000000001'],
  messaging: ['/chat', '/chat/00000000-0000-4000-8000-000000000001', '/notifications'],
  account: ['/settings'],
};

for (const [phase, routes] of Object.entries(pages)) {
  for (const route of routes) {
    test(`${phase} serves ${route}`, async () => {
      const response = await fetch(origin + route, { signal: AbortSignal.timeout(10_000) });
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /text\/html/);
      assert.match(await response.text(), /<title>Safe Conn/);
    });
  }
}

for (const [phase, routes] of Object.entries(protectedPages)) {
  for (const route of routes) {
    test(`${phase} redirects anonymous requests for ${route} on the server`, async () => {
      const response = await fetch(origin + route, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
      assert.equal(response.status, 307);
      assert.equal(new URL(response.headers.get('location'), origin).pathname, '/auth/login');
      assert.match(response.headers.get('cache-control'), /no-store/);
      await response.body.cancel();
    });
  }
}

test('unknown routes return 404', async () => {
  const response = await fetch(origin + '/smoke-missing-route', { signal: AbortSignal.timeout(10_000) });
  assert.equal(response.status, 404);
  await response.body.cancel();
});

test('manifest matches the browser theme and points to available app icons', async () => {
  const response = await fetch(origin + '/manifest.webmanifest', { signal: AbortSignal.timeout(10_000) });
  assert.equal(response.status, 200);
  const manifest = await response.json();
  assert.equal(manifest.start_url, '/posts');
  assert.equal(manifest.background_color, manifest.theme_color);
  const login = await fetch(origin + '/auth/login', { signal: AbortSignal.timeout(10_000) });
  const html = await login.text();
  assert.ok(html.includes(`<meta name="theme-color" content="${manifest.theme_color}"`));
  assert.ok(manifest.icons.length);
  for (const icon of manifest.icons) {
    const asset = await fetch(origin + icon.src, { signal: AbortSignal.timeout(10_000) });
    assert.equal(asset.status, 200, icon.src);
    assert.match(asset.headers.get('content-type'), /^image\//);
    await asset.body.cancel();
  }
});

test('moderation rejects anonymous requests before reading the payload', async () => {
  const response = await fetch(origin + '/api/moderation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('www-authenticate'), 'Bearer');
  assert.deepEqual(await response.json(), { message: 'Sign in to use the safety check.' });
});

test('signed-in SSR includes feed, Explore, permalink, fresh story, and people directory content', {
  skip: !process.env.SMA_TEST_SUPABASE_URL,
}, async () => {
  const { randomUUID } = await import('node:crypto');
  const { createServerClient } = await import('@supabase/ssr');
  const url = new URL(process.env.SMA_TEST_SUPABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  assert.ok(process.env.SMA_TEST_SUPABASE_KEY);

  async function createMember() {
    const cookies = new Map();
    const client = createServerClient(url.href, process.env.SMA_TEST_SUPABASE_KEY, {
      cookies: {
        getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
        setAll: (updates) => updates.forEach(({ name, value }) => cookies.set(name, value)),
      },
    });
    const username = `ssr_${randomUUID().replaceAll('-', '').slice(0, 14)}`;
    const { data, error } = await client.auth.signUp({
      email: `${username}@example.com`, password: randomUUID(),
    });
    assert.ifError(error);
    assert.ok(data.session);
    assert.ifError((await client.rpc('reserve_username', { candidate: username })).error);
    const post = await client.from('posts').insert({ user_id: data.user.id, caption: username })
      .select('id').single();
    assert.ifError(post.error);
    return {
      caption: username,
      postId: post.data.id,
      client,
      userId: data.user.id,
      cookie: [...cookies].filter(([, value]) => value).map(([name, value]) => `${name}=${value}`).join('; '),
    };
  }

  const [member, unrelated] = await Promise.all([createMember(), createMember()]);
  const freshPath = `${member.userId}/stories/fresh.png`;
  const expiredPath = `${member.userId}/stories/expired.png`;
  const image = await readFile('public/icons/icon-192.png');
  assert.ifError((await member.client.storage.from('story-media').upload(freshPath, image, {
    contentType: 'image/png',
  })).error);
  const freshStory = await member.client.from('stories').insert({
    user_id: member.userId, file_url: freshPath, file_type: 'image',
  }).select('id').single();
  assert.ifError(freshStory.error);
  assert.ifError((await member.client.from('stories').insert({
    user_id: member.userId, file_url: expiredPath, file_type: 'image', created_at: '2000-01-01T00:00:00Z',
  })).error);
  const fresh = `/api/story-media/${freshStory.data.id}`;

  async function render(path) {
    const response = await fetch(origin + path, {
      redirect: 'manual',
      headers: { cookie: member.cookie },
      signal: AbortSignal.timeout(10_000),
    });
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('cache-control'), /no-store/);
    return response.text();
  }

  const [feed, explore, post, stories, missing, directory, settings] = await Promise.all([
    render('/posts'), render('/explore'), render(`/p/${unrelated.postId}`),
    render('/stories'), render('/p/00000000-0000-4000-8000-000000000001'), render('/explore/people'), render('/settings'),
  ]);
  assert.ok(feed.includes(`>${member.caption}</`));
  assert.ok(!feed.includes(unrelated.caption));
  assert.ok(explore.includes(`>${member.caption}</`));
  assert.ok(explore.includes(`>${unrelated.caption}</`));
  assert.ok(post.includes(`>${unrelated.caption}</`));
  assert.ok(missing.includes('This post is no longer available.'));
  assert.ok(directory.includes('>All people</'));
  assert.ok(settings.includes('>Settings</h1>'));
  for (const label of ['Default story audience', 'Show unread badges', 'Reduce motion', 'Send reset email']) {
    assert.ok(settings.includes(label), label);
  }
  const profileRows = directory.split('<section class="feed-card explore-people"')[1]?.split('</section>')[0];
  assert.ok(profileRows?.includes(`>@${unrelated.caption}</`));
  assert.ok(!profileRows.includes(`>@${member.caption}</`));
  assert.ok(!directory.includes(`${unrelated.caption}@example.com`));
  for (const page of [feed, stories]) {
    assert.ok(page.includes(`src="${fresh}"`));
    assert.ok(!page.includes(expiredPath));
    assert.ok(!page.includes(freshPath));
  }
  const sharedUrl = `/stories?story=${freshStory.data.id}`;
  const sharedHtml = await render(sharedUrl);
  assert.ok(sharedHtml.includes('>Share</button>'));
  assert.ok(sharedHtml.includes(`src="${fresh}"`));
  const anonymousShare = await fetch(origin + sharedUrl, {
    redirect: 'manual', signal: AbortSignal.timeout(10_000),
  });
  assert.equal(anonymousShare.status, 307);
  const loginTarget = new URL(anonymousShare.headers.get('location'), origin);
  assert.equal(loginTarget.pathname, '/auth/login');
  assert.equal(loginTarget.searchParams.get('story'), freshStory.data.id);
  await anonymousShare.body?.cancel();
  const outsideShare = await fetch(origin + sharedUrl, {
    headers: { cookie: unrelated.cookie }, signal: AbortSignal.timeout(10_000),
  });
  assert.equal(outsideShare.status, 200);
  const outsideHtml = await outsideShare.text();
  assert.ok(outsideHtml.includes('its audience does not include your account'));
  assert.ok(!outsideHtml.includes(fresh));

  const mediaRequest = (cookie, range) => fetch(origin + fresh, {
    headers: { ...(cookie ? { cookie } : {}), ...(range ? { Range: range } : {}) },
    signal: AbortSignal.timeout(10_000),
  });
  const denied = await mediaRequest(unrelated.cookie);
  assert.equal(denied.status, 404);
  const anonymous = await mediaRequest();
  assert.equal(anonymous.status, 401);
  const allowed = await mediaRequest(member.cookie, 'bytes=0-7');
  assert.equal(allowed.status, 206);
  assert.match(allowed.headers.get('cache-control'), /no-store/);
  assert.ok(Buffer.from(await allowed.arrayBuffer()).equals(image.subarray(0, 8)));
});
