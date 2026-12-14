import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { mergeStoryViews, newestActivityTime } from '../src/lib/activityProgress.mjs';
import { filterExplorePosts, rankExplorePosts, rankHashtags, matchesHashtag } from '../src/lib/trendingHashtags.mjs';
import { groupActiveStories, storyReplyBody, STORY_LIFETIME_MS } from '../src/lib/storyTimeline.mjs';
import { parseSavedPosts, sharedContentFromSearch, toggleSavedPost } from '../src/lib/postNavigation.mjs';
import { normalizeStoryStickers, storyStickersModerationText } from '../src/lib/storyStickers.mjs';
import { normalizeVideoTrim, videoTrimProgress } from '../src/lib/videoTrim.mjs';
import { normalizeNoteText } from '../src/lib/noteContent.mjs';
import { authenticatorDestination, authenticatorPath } from '../src/lib/mfaNavigation.mjs';
import { messageReplyExcerpt } from '../src/lib/messageReply.mjs';
import { runInNewContext } from 'node:vm';
import { searchChatMessages } from '../src/lib/messageSearch.mjs';
import { appleStartupImages } from '../src/lib/appleStartupImages.mjs';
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
  authentication: ['/auth/login', '/auth/signup', '/auth/reset', '/auth/verify'],
};

const protectedPages = {
  entry: ['/'],
  social: ['/posts', '/saved', '/explore', '/explore/people', '/reels', '/stories', '/profile/smoke-user', '/p/00000000-0000-4000-8000-000000000001'],
  settings: ['/settings', '/settings/story-history'],
  messaging: ['/chat', '/chat/00000000-0000-4000-8000-000000000001', '/channels', '/notifications'],
  dashboard: ['/dashboard/professional'],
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
      const html = await response.text();
      assert.equal(response.status, 307, html.slice(0, 300));
      assert.equal(new URL(response.headers.get('location'), origin).pathname, '/auth/login');
      assert.match(response.headers.get('cache-control'), /no-store/);
    });
  }
}

test('shared post and story links survive sign-in and reject other destinations', async () => {
  const path = '/p/00000000-0000-4000-8000-000000000001';
  for (const sharedPath of [path, path.replace('/p/', '/stories/')]) {
    const res = await fetch(origin + sharedPath, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    assert.equal(res.status, 307);
    const login = new URL(res.headers.get('location'), origin);
    assert.equal(sharedContentFromSearch(login.search), sharedPath);
    await res.body.cancel();
    const auth = await fetch(login, { signal: AbortSignal.timeout(10_000) });
    assert.match(await auth.text(), /\/auth\/signup\?next=/);
  }
  for (const invalid of ['https://example.test', '//example.test', '/auth/reset', '/p/wrong', path + '/extra']) {
    assert.equal(sharedContentFromSearch(new URLSearchParams({ next: invalid }).toString()), null);
  }
});

test('two-step verification preserves only supported local destinations', () => {
  for (const page of ['/auth/reset', '/settings/story-history', '/channels', '/p/00000000-0000-4000-8000-000000000001']) {
    const destination = new URL(authenticatorPath(page), origin);
    assert.equal(destination.pathname, '/auth/verify');
    assert.equal(destination.searchParams.get('next'), page);
  }
  for (const page of ['https://example.test', '//example.test', '/\\example.test', '/auth/verify', '/profile/..', '/settings\n', '/posts?next=wrong', '/chat/invalid']) {
    assert.equal(authenticatorDestination(page), '/posts', JSON.stringify(page));
  }
});

test('message quote excerpts are compact and preserve attachment context', () => {
  assert.equal(messageReplyExcerpt('   First line\n\tsecond line  ', null, false), 'First line second line');
  assert.equal(messageReplyExcerpt('🙂'.repeat(141), null, false), '🙂'.repeat(140) + '…');
  assert.equal(messageReplyExcerpt('', 'image', false), 'Photo');
  assert.equal(messageReplyExcerpt('', 'video', false), 'Video');
  assert.equal(messageReplyExcerpt('', 'audio', false), 'Audio');
  assert.equal(messageReplyExcerpt('', 'document', false), 'Attachment');
  assert.equal(messageReplyExcerpt('', null, true), 'Story reply');
});

test('saved posts validate stored IDs, retain order and toggle without duplicates', () => {
  const first = '00000000-0000-4000-8000-000000000001';
  const second = 'abcdef00-0000-4000-8000-000000000002';
  assert.deepEqual(parseSavedPosts(JSON.stringify([first, second.toUpperCase(), second, 42, '/invalid'])), [first, second]);
  assert.deepEqual(toggleSavedPost([first], second), [second, first]);
  assert.deepEqual(toggleSavedPost([second, first], second), [first]);
  assert.deepEqual(toggleSavedPost([first], 'invalid'), [first]);
  assert.deepEqual(parseSavedPosts('{'), []);
});

test('story groups deduplicate uploads and expire at exactly 24 hours', () => {
  const now = Date.parse('2026-12-01T12:00:00Z');
  const time = (age) => new Date(now - age).toISOString();
  const own = { id: 'own', userId: 'me', createdAt: time(20) };
  const latest = { id: 'new', userId: 'other', createdAt: time(10) };
  const oldest = { id: 'earlier', userId: 'other', createdAt: time(STORY_LIFETIME_MS - 1) };
  const expired = { id: 'expired', userId: 'me', createdAt: time(STORY_LIFETIME_MS) };
  const data = [latest, own, own, expired, oldest];
  const groups = groupActiveStories(data, now);
  assert.deepEqual(groups.get('me'), [own]);
  assert.deepEqual(groups.get('other'), [oldest, latest]);
  assert.deepEqual(groupActiveStories(data, now + 1).get('other'), [latest]);
});

test('story reply labels stay separate from new and legacy message text', () => {
  assert.deepEqual(storyReplyBody('Nice photo!', 'story-id'), { text: 'Nice photo!', isStoryReply: true });
  assert.deepEqual(storyReplyBody('Story reply:\nNice photo!'), { text: 'Nice photo!', isStoryReply: true });
  assert.deepEqual(storyReplyBody('Hello'), { text: 'Hello', isStoryReply: false });
});

test('story text stickers are normalized and bounded before publication', () => {
  assert.deepEqual(normalizeStoryStickers([{ text: '  Hello  ', x: 50, y: 48 }]), [
    { type: 'text', text: 'Hello', x: 50, y: 48 },
  ]);
  assert.deepEqual(normalizeStoryStickers(undefined), []);
  assert.equal(normalizeStoryStickers([{ text: ' ', x: 50, y: 50 }]), null);
  assert.equal(normalizeStoryStickers([{ text: 'x'.repeat(121), x: 50, y: 50 }]), null);
  assert.equal(normalizeStoryStickers([{ text: 'unsafe position', x: 101, y: 50 }]), null);
  assert.equal(normalizeStoryStickers(Array.from({ length: 9 }, () => ({ text: 'x', x: 50, y: 50 }))), null);
  const poll = normalizeStoryStickers([{ type: 'poll', question: ' Coffee or tea? ', options: [' Coffee ', 'Tea'], x: 50, y: 76 }]);
  assert.deepEqual(poll, [{ type: 'poll', question: 'Coffee or tea?', options: ['Coffee', 'Tea'], x: 50, y: 76 }]);
  assert.equal(normalizeStoryStickers([{ type: 'poll', question: 'Pick', options: ['Same', ' same '], x: 50, y: 76 }]), null);
  assert.equal(normalizeStoryStickers([{ type: 'poll', question: 'Pick', options: ['Only one'], x: 50, y: 76 }]), null);
  assert.equal(storyStickersModerationText(poll), 'Coffee or tea?\nCoffee\nTea');
  const place = normalizeStoryStickers([{ type: 'location', location: '  Wellington  ', x: 50, y: 26 }]);
  assert.deepEqual(place, [{ type: 'location', location: 'Wellington', x: 50, y: 26 }]);
  assert.equal(storyStickersModerationText(place), 'Wellington');
  assert.equal(normalizeStoryStickers([{ type: 'location', location: ' '.repeat(2), x: 50, y: 26 }]), null);
  assert.deepEqual(normalizeStoryStickers([{ type: 'music', title: 'Song', artist: 'Artist', x: 50, y: 58 }]), [
    { type: 'music', title: 'Song', artist: 'Artist', x: 50, y: 58 },
  ]);
  assert.equal(normalizeStoryStickers([{ type: 'music', title: 'Song', artist: ' ', x: 50, y: 58 }]), null);
  assert.match(storyStickersModerationText([{ type: 'music', title: 'Song', artist: 'Artist', x: 50, y: 58 }]), /Song\nArtist/);
});

test('notes trim whitespace and enforce the 60-character limit', () => {
  assert.equal(normalizeNoteText('  A small update  '), 'A small update');
  assert.equal(normalizeNoteText('x'.repeat(60)), 'x'.repeat(60));
  assert.equal(normalizeNoteText('x'.repeat(61)), null);
  assert.equal(normalizeNoteText('   '), null);
  assert.equal(normalizeNoteText(5), null);
});

test('video trim ranges stay inside the source and progress stays bounded', () => {
  assert.deepEqual(normalizeVideoTrim(2.25, 9.5, 20), { start: 2.25, end: 9.5 });
  assert.deepEqual(normalizeVideoTrim(-10, 30, 20), { start: 0, end: 20 });
  assert.deepEqual(normalizeVideoTrim(19.5, 18, 20), { start: 19, end: 20 });
  assert.equal(normalizeVideoTrim(0, 0, 0.5), null);
  assert.equal(normalizeVideoTrim(0, 2, Number.NaN), null);
  assert.equal(videoTrimProgress(5, 2, 8), 0.5);
  assert.equal(videoTrimProgress(-1, 2, 8), 0);
  assert.equal(videoTrimProgress(12, 2, 8), 1);
});

test('read and watched account progress merges without reopening older items', () => {
  const first = '00000000-0000-4000-8000-000000000001';
  const second = '00000000-0000-4000-8000-000000000002';
  assert.deepEqual(mergeStoryViews({ [first]: 110, [second]: 95 }, { [first]: 120, [second]: 140 }, 100),
    { [first]: 120, [second]: 140 });
  assert.deepEqual(mergeStoryViews({ [first]: 100 }, null, 100), {});
  const older = '2026-12-01T09:00:00Z';
  const newer = '2026-12-01T10:00:00Z';
  assert.equal(newestActivityTime(newer, older), newer);
  assert.equal(newestActivityTime(older, newer), newer);
});

test('Explore trends count each hashtag once per post and filter exact topics', () => {
  assert.deepEqual(rankHashtags(['New #SafeConn #safety', '#safeconn and #safeconn', 'Nothing trending']), [
    { tag: '#safeconn', count: 2 }, { tag: '#safety', count: 1 },
  ]);
  assert.equal(matchesHashtag('We love #SafeConn!', '#safeconn'), true);
  assert.equal(matchesHashtag('A #safeconnections post', '#safeconn'), false);
  assert.equal(matchesHashtag('No topic', '#x'), false);
  const sample = [{ fileType: 'image' }, { fileType: 'video' }, { fileType: null }];
  assert.deepEqual(filterExplorePosts(sample, 'video'), [sample[1]]);
  assert.deepEqual(filterExplorePosts(sample, 'text'), [sample[2]]);
  assert.deepEqual(filterExplorePosts(sample, 'all'), sample);
  const ranking = rankExplorePosts([
    { id: 'older-viral', likesCount: 10, commentsCount: 0, caption: '#Sports', createdAt: new Date(0).toISOString() },
    { id: 'newer', likesCount: 10, commentsCount: 0, caption: '#Travel', createdAt: new Date(82_800_000).toISOString() },
  ], 86_400_000);
  assert.deepEqual(ranking.map(({ id }) => id), ['newer', 'older-viral']);
  const personalized = rankExplorePosts([
    { id: 'popular-other', likesCount: 10, caption: '#Sports', createdAt: new Date(86_400_000).toISOString() },
    { id: 'interest-match', likesCount: 5, caption: '#Travel', createdAt: new Date(86_400_000).toISOString() },
  ], 86_400_000, ['#travel']);
  assert.equal(personalized[0].id, 'interest-match');
});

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

test('Home Screen launch images are declared in the document head and match iPhone pixel sizes', async () => {
  const response = await fetch(origin + '/auth/login', { signal: AbortSignal.timeout(10_000) });
  const [head] = (await response.text()).split('</head>');
  const links = head.match(/<link\b[^>]*rel="apple-touch-startup-image"[^>]*>/g) ?? [];
  assert.equal(links.length, appleStartupImages.length);

  for (const { url, media, width, height } of appleStartupImages) {
    assert.ok(links.some((link) => link.includes(`href="${url}"`) && link.includes(`media="${media}"`)), url);
    const asset = await fetch(origin + url, { signal: AbortSignal.timeout(10_000) });
    assert.equal(asset.status, 200, url);
    assert.match(asset.headers.get('content-type'), /^image\/png/);
    const image = Buffer.from(await asset.arrayBuffer());
    assert.equal(image.toString('ascii', 12, 16), 'IHDR', url);
    assert.equal(image.readUInt32BE(16), width, url);
    assert.equal(image.readUInt32BE(20), height, url);
  }
});

test('the initial HTML contains the startup icon before the app content', async () => {
  const response = await fetch(origin + '/auth/login', { signal: AbortSignal.timeout(10_000) });
  const html = await response.text();
  const overlay = html.indexOf('<div class="app-startup app-startup-overlay"');
  const content = html.indexOf('<div class="app-startup-content"');
  assert.ok(overlay > html.indexOf('<body>') && content > overlay);
  assert.match(html.slice(overlay, content), /<img\b[^>]*src="\/icon\.svg"/);
});

test('push worker displays generic text and uses only the application notifications URL', async () => {
  const script = await readFile(new URL('../public/web-push.js', import.meta.url), 'utf8');
  const events = new Map();
  let notification, opened, completion;
  const self = {
    location: { origin: 'https://example.test' },
    registration: { showNotification: async (title, options) => { notification = { title, body: options.body, tag: options.tag }; } },
    clients: { matchAll: async () => [], openWindow: async (url) => { opened = url; } },
    addEventListener: (name, handler) => events.set(name, handler),
  };
  runInNewContext(script, { self, URL });
  const waitUntil = (work) => { completion = work; };
  events.get('push')({ data: { json: () => ({ id: 'test-alert', body: 'Private message content' }) }, waitUntil });
  await completion;
  assert.deepEqual(notification, { title: 'Safe Conn', body: 'You have new activity.', tag: 'test-alert' });
  events.get('notificationclick')({ notification: { close() {}, data: { url: 'https://elsewhere.test' } }, waitUntil });
  await completion;
  assert.equal(opened, 'https://example.test/notifications');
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
  const publish = await fetch(origin + '/api/publish', { method: 'POST', body: 'not json', signal: AbortSignal.timeout(10_000) });
  assert.equal(publish.status, 401);
  const edit = await fetch(origin + '/api/chat/messages', { method: 'PATCH', body: 'not json', signal: AbortSignal.timeout(10_000) });
  assert.equal(edit.status, 401);
  const unsend = await fetch(origin + '/api/chat/messages', { method: 'DELETE', body: 'not json', signal: AbortSignal.timeout(10_000) });
  assert.equal(unsend.status, 401);
  const forward = await fetch(origin + '/api/chat/messages/forward', { method: 'POST', body: 'not json', signal: AbortSignal.timeout(10_000) });
  assert.equal(forward.status, 401);
  const note = await fetch(origin + '/api/publish', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'note', text: 'Hello from the feed' }), signal: AbortSignal.timeout(10_000),
  });
  assert.equal(note.status, 401);
  const broadcast = await fetch(origin + '/api/publish', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'broadcast', channelId: '00000000-0000-4000-8000-000000000001', text: 'Hello members' }),
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(broadcast.status, 401);
});

test('push endpoints reject anonymous enrollment and malformed delivery jobs', async () => {
  for (const method of ['POST', 'DELETE']) {
    const response = await fetch(origin + '/api/push/subscriptions', { method, body: '{' });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  const delivery = await fetch(origin + '/api/push/deliver', { method: 'POST', body: '{"job":"invalid"}' });
  assert.equal(delivery.status, 400);
});

test('signed-in SSR renders social routes and keeps creator insights scoped to the current account', {
  skip: !process.env.SMA_TEST_SUPABASE_URL || !process.env.SMA_TEST_SUPABASE_SERVICE_ROLE_KEY,
}, async () => {
  const { randomUUID } = await import('node:crypto');
  const { createServerClient } = await import('@supabase/ssr');
  const { createClient } = await import('@supabase/supabase-js');
  const url = new URL(process.env.SMA_TEST_SUPABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  assert.ok(process.env.SMA_TEST_SUPABASE_KEY);
  const admin = createClient(url.href, process.env.SMA_TEST_SUPABASE_SERVICE_ROLE_KEY);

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
    assert.ifError((await client.from('profiles').update({ name: 'Story test member' }).eq('id', data.user.id)).error);
    const post = await admin.from('posts').insert({ user_id: data.user.id, caption: username })
      .select('id').single();
    assert.ifError(post.error);
    return {
      caption: username,
      postId: post.data.id,
      accessToken: data.session.access_token,
      client,
      userId: data.user.id,
      cookie: [...cookies].filter(([, value]) => value).map(([name, value]) => `${name}=${value}`).join('; '),
    };
  }

  const [member, unrelated] = await Promise.all([createMember(), createMember()]);
  const entry = await fetch(origin + '/', { redirect: 'manual', headers: { cookie: member.cookie } });
  assert.equal(entry.status, 307);
  assert.equal(new URL(entry.headers.get('location'), origin).pathname, '/posts');
  assert.match(entry.headers.get('cache-control'), /no-store/);
  const oversized = await fetch(origin + '/api/moderation', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${member.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: 'a'.repeat(4001) }),
  });
  assert.equal(oversized.status, 413);
  assert.match((await oversized.json()).message, /4,000 characters/);
  const fresh = `${member.userId}/stories/smoke-fresh.png`;
  const expired = `${member.userId}/stories/smoke-expired.png`;
  const otherFresh = `${unrelated.userId}/stories/smoke-other-fresh.png`;
  const otherExpired = `${unrelated.userId}/stories/smoke-other-expired.png`;
  assert.ifError((await admin.from('stories').insert([
    { user_id: member.userId, file_url: fresh, file_type: 'image', created_at: new Date().toISOString() },
    { user_id: member.userId, file_url: expired, file_type: 'image', created_at: '2000-01-01T00:00:00Z' },
  ])).error);

  const otherStoryRows = await admin.from('stories').insert([
    { user_id: unrelated.userId, file_url: otherFresh, file_type: 'image', visibility: 'public', created_at: new Date().toISOString() },
    { user_id: unrelated.userId, file_url: otherExpired, file_type: 'image', visibility: 'public', created_at: '2000-01-01T00:00:00Z' },
  ]).select('id,file_url');
  assert.ifError(otherStoryRows.error);
  const otherExpiredId = otherStoryRows.data.find((story) => story.file_url === otherExpired).id;

  const path = `${unrelated.userId}/stories/private-video.mp4`;
  const video = await readFile('public/assets/video/hero-video.mp4');
  assert.ifError((await unrelated.client.storage.from('story-media').upload(path, video, {
    contentType: 'video/mp4',
  })).error);
  const { data: privateStory, error: privateStoryError } = await admin.from('stories').insert({
    user_id: unrelated.userId, file_type: 'video', file_url: `story-media:${path}`,
  }).select('id').single();
  assert.ifError(privateStoryError);
  const mediaUrl = `${origin}/api/story-media/${privateStory.id}`;
  assert.equal((await fetch(mediaUrl)).status, 401);
  assert.equal((await fetch(mediaUrl, { headers: { cookie: member.cookie } })).status, 404);
  const range = await fetch(mediaUrl, { headers: { cookie: unrelated.cookie, Range: 'bytes=0-63' } });
  assert.equal(range.status, 206);
  assert.match(range.headers.get('cache-control'), /no-store/);
  assert.equal(range.headers.get('content-range'), `bytes 0-63/${video.length}`);
  assert.ok(Buffer.from(await range.arrayBuffer()).equals(video.subarray(0, 64)));

  const legacyPath = `${unrelated.userId}/stories/legacy.png`;
  const legacyBytes = await readFile('public/icons/icon-192.png');
  assert.ifError((await unrelated.client.storage.from('media').upload(legacyPath, legacyBytes, { contentType: 'image/png' })).error);
  const { data: { publicUrl: legacyPublicUrl } } = unrelated.client.storage.from('media').getPublicUrl(legacyPath);
  const { data: legacyStory, error: legacyStoryError } = await admin.from('stories').insert({
    user_id: unrelated.userId, file_type: 'image', file_url: legacyPublicUrl, visibility: 'public',
  }).select('id').single();
  assert.ifError(legacyStoryError);
  const legacyMedia = await fetch(`${origin}/api/story-media/${legacyStory.id}`, { headers: { cookie: member.cookie } });
  assert.equal(legacyMedia.status, 200);
  assert.ok(Buffer.from(await legacyMedia.arrayBuffer()).equals(legacyBytes));
  const { data: unsafeStory, error: unsafeStoryError } = await admin.from('stories').insert({
    user_id: unrelated.userId, file_type: 'image', file_url: 'https://example.com/untrusted-image.png', visibility: 'public',
  }).select('id').single();
  assert.ifError(unsafeStoryError);
  const unsafeMedia = await fetch(`${origin}/api/story-media/${unsafeStory.id}`, { headers: { cookie: member.cookie } });
  assert.equal(unsafeMedia.status, 404, 'legacy media proxy must reject external origins');
  const { data: nonMediaStory, error: nonMediaStoryError } = await admin.from('stories').insert({
    user_id: unrelated.userId, file_type: 'audio', file_url: legacyPublicUrl, visibility: 'public',
  }).select('id').single();
  assert.ifError(nonMediaStoryError);
  const nonMediaResponse = await fetch(`${origin}/api/story-media/${nonMediaStory.id}`, { headers: { cookie: member.cookie } });
  assert.equal(nonMediaResponse.status, 404, 'Story media route only serves photo and video rows');

  const shared = `${origin}/stories/${privateStory.id}`;
  const hiddenShare = await fetch(shared, { headers: { cookie: member.cookie } });
  assert.match(await hiddenShare.text(), /expired or is unavailable/);
  const ownerShare = await fetch(shared, { headers: { cookie: unrelated.cookie } });
  assert.ok((await ownerShare.text()).includes(`src="/api/story-media/${privateStory.id}"`));
  const legacyPage = await fetch(`${origin}/stories/${legacyStory.id}`, { headers: { cookie: member.cookie } });
  assert.equal(legacyPage.status, 200);
  const legacyHtml = await legacyPage.text();
  assert.ok(legacyHtml.includes(`/api/story-media/${legacyStory.id}`));
  assert.ok(!legacyHtml.includes(legacyPublicUrl), 'Story HTML must not expose the legacy public storage URL');

  const { data: chatId, error: chatError } = await unrelated.client.rpc('get_or_create_direct_chat', {
    other_id: member.userId,
  });
  assert.ifError(chatError);
  const originalMessage = await unrelated.client.from('messages').insert({
    chat_id: chatId, sender_id: unrelated.userId, content: 'Server rendered chat fixture',
  }).select('id').single();
  assert.ifError(originalMessage.error);
  const replyMessage = await member.client.from('messages').insert({
    chat_id: chatId, sender_id: member.userId,
    content: 'Server rendered message reply', reply_to_id: originalMessage.data.id,
  }).select('id,created_at').single();
  assert.ifError(replyMessage.error);
  function editMessage(accessToken, text, expectedEdit = null) {
    return fetch(origin + '/api/chat/messages', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId, messageId: replyMessage.data.id, text, expectedEdit }),
      signal: AbortSignal.timeout(10_000),
    });
  }
  assert.equal((await editMessage(unrelated.accessToken, 'Another member cannot edit this')).status, 409);
  assert.equal((await editMessage(member.accessToken, 'I will hurt you')).status, 422);
  const firstEdit = await editMessage(member.accessToken, 'First corrected reply');
  assert.equal(firstEdit.status, 200);
  const firstVersion = (await firstEdit.json()).editedAt;
  const concurrentEdits = await Promise.all([
    editMessage(member.accessToken, 'Second corrected reply', firstVersion),
    editMessage(member.accessToken, 'Another corrected reply', firstVersion),
  ]);
  assert.deepEqual(concurrentEdits.map(({ status }) => status).sort(), [200, 409]);
  const latestReply = await concurrentEdits.find(({ ok }) => ok).json();
  const savedReply = await member.client.from('messages').select('content,created_at,edited_at,reply_to_id').eq('id', replyMessage.data.id).single();
  assert.ifError(savedReply.error);
  assert.deepEqual(savedReply.data, {
    content: latestReply.text, created_at: replyMessage.data.created_at, edited_at: latestReply.editedAt, reply_to_id: originalMessage.data.id,
  });
  const ownNote = 'A note from the signed-in member';
  const unrelatedNote = 'A note from an unrelated account';
  assert.ifError((await admin.from('notes').insert([
    { user_id: member.userId, text: ownNote },
    { user_id: unrelated.userId, text: unrelatedNote },
  ])).error);

  const recentPost = await admin.from('posts').insert({
    user_id: member.userId, caption: 'Recent post without engagement',
  }).select('id').single();
  assert.ifError(recentPost.error);
  assert.ifError((await admin.from('posts').update({ created_at: '2020-01-01T00:00:00Z' }).eq('id', member.postId)).error);
  assert.ifError((await unrelated.client.from('post_likes').insert({ post_id: member.postId, user_id: unrelated.userId })).error);
  assert.ifError((await unrelated.client.from('post_comments').insert({
    post_id: member.postId, user_id: unrelated.userId, body: 'Creator insights fixture',
  })).error);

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

  assert.ifError((await member.client.from('muted_notification_types').insert({ user_id: member.userId, event_type: 'like' })).error);
  const [feed, explore, post, stories, missing, directory, saved, settings, history, profile, chat, conversation, notifications, insights] = await Promise.all([
    render('/posts'), render('/explore'), render(`/p/${unrelated.postId}`),
    render('/stories'), render('/p/00000000-0000-4000-8000-000000000001'), render('/explore/people'), render('/saved'), render('/settings'), render('/settings/story-history'), render(`/profile/${unrelated.caption}`),
    render('/chat'), render(`/chat/${chatId}`), render('/notifications'), render('/dashboard/professional'),
  ]);
  assert.match(settings, />Notification preferences<\/h2>/);
  assert.match(settings, />Browser alerts<\/h2>/);
  if (process.env.VAPID_PRIVATE_KEY) assert.ok(!settings.includes(process.env.VAPID_PRIVATE_KEY));
  assert.doesNotMatch(settings.match(/Likes on your posts<\/span><input[^>]*>/)?.[0] ?? 'missing checked', /checked/);
  assert.match(settings, /New message alerts<\/span><input[^>]*checked/);
  if (process.env.WEB_PUSH_ENABLED === 'true' && process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    const { createECDH, randomBytes } = await import('node:crypto');
    const key = createECDH('prime256v1');
    key.generateKeys();
    const keys = { p256dh: key.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') };
    const pushRequest = (body, method = 'POST') => fetch(origin + '/api/push/subscriptions', {
      method, headers: { Authorization: `Bearer ${member.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
    });
    assert.equal((await pushRequest({ endpoint: 'https://fcm.googleapis.com.example.test/path', keys })).status, 400);
    assert.equal((await pushRequest({ endpoint: 'https://updates.push.services.mozilla.com:8443/path', keys })).status, 400);
    const subscription = { endpoint: `https://fcm.googleapis.com/fcm/send/${randomUUID()}`, keys };
    assert.equal((await pushRequest(subscription)).status, 204);
    assert.equal((await pushRequest(subscription, 'DELETE')).status, 204);
    const saved = await admin.from('web_push_subscriptions').select('endpoint').eq('endpoint', subscription.endpoint);
    assert.ifError(saved.error);
    assert.deepEqual(saved.data, []);
  }
  assert.ok(feed.includes(`>${member.caption}</`));
  assert.ok(!feed.includes(`id="post-${unrelated.postId}"`), 'following feed must exclude unrelated posts');
  assert.ok(explore.includes(`>${member.caption}</`));
  assert.ok(explore.includes(`>${unrelated.caption}</`));
  assert.ok(post.includes(`>${unrelated.caption}</`));
  assert.ok(missing.includes('This post is no longer available.'));
  assert.ok(directory.includes('>All people</'));
  assert.ok(saved.includes('>Saved posts</'));
  assert.ok(profile.includes('profile-top') && profile.includes(unrelated.caption));
  assert.ok(conversation.includes('>Server rendered chat fixture<'));
  assert.ok(conversation.includes(`>${latestReply.text}<`));
  assert.ok(conversation.includes('>Edited</span>'));
  assert.equal(conversation.match(/aria-label="Edit your message"/g)?.length, 1);
  assert.match(conversation, /class="message-quote"[^>]*aria-label="Go to original message from [^"]+: Server rendered chat fixture"/);
  assert.match(conversation, /aria-label="Search this conversation"/);
  assert.ok(!feed.includes('class="notes-rail"') && !feed.includes(ownNote), 'Home must not render or serialize Notes');
  for (const messagesPage of [chat, conversation]) {
    assert.match(messagesPage, /<section class="notes-rail" aria-label="Notes">/);
    assert.match(messagesPage, /aria-label="Search conversations"/);
    assert.ok(messagesPage.includes(ownNote), 'Messages must render the signed-in member’s note');
    assert.ok(!messagesPage.includes(unrelatedNote), 'Messages must not expose a note outside the audience');
  }
  assert.ok(notifications.includes('sent you a message'));

  assert.ok(post.includes('aria-label="Share post"'));
  assert.ok(post.includes('aria-label="Save post"'));
  const profileRows = directory.split('<section class="feed-card explore-people"')[1]?.split('</section>')[0];
  assert.ok(profileRows?.includes(`>@${unrelated.caption}</`));
  assert.ok(profileRows.includes(`>@${member.caption}</`));
  assert.ok(profileRows.includes('>You</span>'));
  assert.ok(explore.includes('All people</a>'));
  assert.match(explore, /href="\/explore\/people"/);
  assert.ok(!directory.includes(`${unrelated.caption}@example.com`));
  for (const page of [feed, stories]) {
    assert.ok(page.includes('aria-label="View your story"'));
    assert.ok(page.includes('/api/story-media/'));
    for (const rawPath of [fresh, expired, otherFresh, otherExpired]) assert.ok(!page.includes(rawPath));
  }
  assert.ok(settings.includes('>Bookmarks</strong>') && settings.includes('href="/saved"'));
  assert.ok(settings.includes('>Story history</strong>') && settings.includes('>Sign out</button>'));
  assert.ok(settings.includes('>Creator insights</strong>') && settings.includes('href="/dashboard/professional"'));
  assert.ok(settings.includes('>Broadcast channels</strong>') && settings.includes('href="/channels"'));
  assert.match(insights, /<h1>Creator insights<\/h1>/);
  assert.match(insights, /<span>Posts<\/span><strong>2<\/strong>/);
  assert.match(insights, /<span>Likes received<\/span><strong>1<\/strong>/);
  assert.match(insights, /<span>Comments received<\/span><strong>1<\/strong>/);
  const rankedPosts = insights.split('<section class="feed-card professional-top-posts">')[1]?.split('</section>')[0];
  assert.ok(rankedPosts?.includes(member.caption) && rankedPosts.includes('Recent post without engagement'));
  assert.ok(rankedPosts.indexOf(member.caption) < rankedPosts.indexOf('Recent post without engagement'));
  assert.ok(!rankedPosts.includes(unrelated.caption) && !rankedPosts.includes(unrelated.postId));
  assert.ok(history.includes('/api/story-media/'));
  for (const rawPath of [fresh, expired]) assert.ok(!history.includes(rawPath));
  assert.ok(history.includes('>Active</span>') && history.includes('>Expired</span>'));
  assert.ok(!history.includes(`/api/story-media/${otherExpiredId}`));
  assert.ok(!history.includes(otherFresh) && !history.includes(otherExpired));
  const primaryNav = settings.split('<nav class="tabbar"')[1]?.split('</nav>')[0];
  const sidebar = settings.split('<aside class="side"')[1]?.split('</aside>')[0];
  assert.ok(primaryNav?.includes('href="/settings"') && sidebar?.includes('href="/settings"'));
});

test('members can forward a private attachment once and its author can unsend the original', {
  skip: !process.env.SMA_TEST_SUPABASE_URL || !process.env.SMA_TEST_SUPABASE_SERVICE_ROLE_KEY,
}, async () => {
  const { randomUUID } = await import('node:crypto');
  const { createClient } = await import('@supabase/supabase-js');
  const url = new URL(process.env.SMA_TEST_SUPABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  const auth = { autoRefreshToken: false, persistSession: false };
  const admin = createClient(url.href, process.env.SMA_TEST_SUPABASE_SERVICE_ROLE_KEY, { auth });
  const fixtures = [];
  const attachments = [];
  function value({ data, error }) {
    assert.ifError(error);
    return data;
  }
  async function member() {
    const client = createClient(url.href, process.env.SMA_TEST_SUPABASE_KEY, { auth });
    const username = `fwd_${randomUUID().replaceAll('-', '').slice(0, 14)}`;
    const { user, session } = value(await client.auth.signUp({ email: `${username}@example.com`, password: randomUUID() }));
    assert.ok(session);
    fixtures.push(user.id);
    value(await client.rpc('reserve_username', { candidate: username }));
    return { id: user.id, client, token: session.access_token };
  }
  function sendForward(user, payload) {
    return fetch(origin + '/api/chat/messages/forward', {
      method: 'POST', headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(10_000),
    });
  }
  function unsend(user, chatId, messageId) {
    return fetch(origin + '/api/chat/messages', {
      method: 'DELETE', headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId, messageId }), signal: AbortSignal.timeout(10_000),
    });
  }
  try {
    const [author, sender, recipient] = await Promise.all([member(), member(), member()]);
    const sourceChat = value(await author.client.rpc('get_or_create_direct_chat', { other_id: sender.id }));
    const destinationChat = value(await sender.client.rpc('get_or_create_direct_chat', { other_id: recipient.id }));
    const sourceFile = `${author.id}/chats/${sourceChat}/location.txt`;
    const bytes = 'Private attachment bytes';
    value(await author.client.storage.from('chat-media').upload(sourceFile, bytes, { contentType: 'text/plain' }));
    attachments.push(sourceFile);
    const parent = value(await sender.client.from('messages').insert({ chat_id: sourceChat, sender_id: sender.id, content: 'Source thread only' })
      .select('id').single());
    const source = value(await author.client.from('messages').insert({
      chat_id: sourceChat, sender_id: author.id, content: 'Story reply:\nMeet near the station',
      file_url: sourceFile, file_type: 'document', reply_to_id: parent.id,
    }).select('id').single());
    const request = { sourceChat, sourceMessage: source.id, destinationChat, requestId: randomUUID() };
    assert.equal((await sendForward(recipient, request)).status, 404, 'source conversation access is required');
    assert.equal((await sendForward(author, request)).status, 404, 'destination conversation access is required');
    const [first, retry] = await Promise.all([sendForward(sender, request), sendForward(sender, request)]);
    assert.equal(first.status, 200, await first.clone().text());
    assert.equal(retry.status, 200, await retry.clone().text());
    assert.deepEqual(await first.json(), { id: request.requestId });
    assert.deepEqual(await retry.json(), { id: request.requestId });

    const delivered = value(await recipient.client.from('messages')
      .select('id,sender_id,content,forwarded,file_url,file_type,reply_to_id,ai_response').eq('chat_id', destinationChat));
    assert.equal(delivered.length, 1);
    const [message] = delivered;
    attachments.push(message.file_url);
    assert.deepEqual(message, {
      id: request.requestId, sender_id: sender.id, content: 'Meet near the station', forwarded: true,
      file_url: message.file_url, file_type: 'document', reply_to_id: null, ai_response: null,
    });
    assert.ok(message.file_url.startsWith(`${sender.id}/chats/${destinationChat}/forwarded-`));
    const files = recipient.client.storage.from('chat-media');
    const blob = value(await files.download(message.file_url));
    assert.equal(await blob.text(), bytes);
    assert.equal(blob.type, value(await author.client.storage.from('chat-media').download(sourceFile)).type);
    assert.ok(value(await files.createSignedUrl(message.file_url, 60)).signedUrl);
    assert.ok((await files.download(sourceFile)).error);
    assert.ok((await author.client.storage.from('chat-media').createSignedUrl(message.file_url, 60)).error);
    const copies = value(await admin.storage.from('chat-media').list(`${sender.id}/chats/${destinationChat}`));
    assert.equal(copies.filter(({ name }) => name.startsWith(`forwarded-${request.requestId}-`)).length, 1,
      'duplicate attempts clean up an unused private copy');

    const unsafe = value(await author.client.from('messages').insert({
      chat_id: sourceChat, sender_id: author.id, content: 'I will hurt you',
    }).select('id').single());
    assert.equal((await sendForward(sender, { ...request, sourceMessage: unsafe.id, requestId: randomUUID() })).status, 422);
    const textId = randomUUID();
    assert.equal((await sendForward(sender, { ...request, sourceMessage: parent.id, requestId: textId })).status, 200);
    assert.deepEqual(value(await recipient.client.from('messages').select('content,forwarded,file_url').eq('id', textId).single()), {
      content: 'Source thread only', forwarded: true, file_url: null,
    });
    value(await recipient.client.from('user_blocks').insert({ blocker_id: recipient.id, blocked_id: sender.id }));
    assert.equal((await sendForward(sender, { ...request, requestId: randomUUID() })).status, 409);

    const quote = value(await sender.client.from('messages').insert({
      chat_id: sourceChat, sender_id: sender.id, content: 'I will meet you there', reply_to_id: source.id,
    }).select('id').single());
    const sourceFiles = sender.client.storage.from('chat-media');
    const { signedUrl } = value(await sourceFiles.createSignedUrl(sourceFile, 60));
    assert.equal((await unsend(sender, sourceChat, source.id)).status, 404);
    assert.equal((await unsend(recipient, sourceChat, source.id)).status, 404);
    for (const removal of await Promise.all([unsend(author, sourceChat, source.id), unsend(author, sourceChat, source.id)])) {
      assert.equal(removal.status, 200, await removal.clone().text());
      assert.deepEqual(await removal.json(), { attachmentCleanupPending: false });
    }
    const erased = value(await sender.client.from('messages')
      .select('content,file_url,file_type,ai_response,reply_to_id,unsent_at').eq('id', source.id).single());
    assert.ok(erased.unsent_at);
    assert.deepEqual({ ...erased, unsent_at: null }, {
      content: '', file_url: null, file_type: null, ai_response: null, reply_to_id: null, unsent_at: null,
    });
    const savedQuote = value(await sender.client.from('messages')
      .select('reply_to_id,quote:message_reply_target(id,content)').eq('id', quote.id).single());
    assert.deepEqual(savedQuote, { reply_to_id: source.id, quote: null });
    assert.deepEqual((await searchChatMessages(sender.client, sourceChat, 'station')).messages, []);
    assert.equal((await sendForward(sender, { ...request, requestId: randomUUID() })).status, 404);
    assert.ok((await sourceFiles.createSignedUrl(sourceFile, 60)).error);
    assert.ok(!(await fetch(signedUrl, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })).ok);
    assert.equal(await value(await files.download(message.file_url)).text(), bytes, 'the separate forwarded copy remains readable');
  } finally {
    if (attachments.length) await admin.storage.from('chat-media').remove(attachments);
    await Promise.all(fixtures.map((id) => admin.auth.admin.deleteUser(id)));
  }
});

test('a group photo can be changed by admins and served only to current members', {
  skip: !process.env.SMA_TEST_SUPABASE_URL || !process.env.SMA_TEST_SUPABASE_SERVICE_ROLE_KEY,
}, async () => {
  const { randomUUID } = await import('node:crypto');
  const { createServerClient } = await import('@supabase/ssr');
  const { createClient } = await import('@supabase/supabase-js');
  const { default: sharp } = await import('sharp');
  const url = new URL(process.env.SMA_TEST_SUPABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  const admin = createClient(url.href, process.env.SMA_TEST_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const fixtures = [];
  let groupId;
  function value({ data, error }) {
    assert.ifError(error);
    return data;
  }
  async function member() {
    const cookies = new Map();
    const client = createServerClient(url.href, process.env.SMA_TEST_SUPABASE_KEY, {
      cookies: {
        getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
        setAll: (updates) => updates.forEach(({ name, value }) => cookies.set(name, value)),
      },
    });
    const name = `photo_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    const { user, session } = value(await client.auth.signUp({ email: `${name}@example.com`, password: randomUUID() }));
    fixtures.push(user.id);
    value(await client.rpc('reserve_username', { candidate: name }));
    return { id: user.id, client, token: session.access_token,
      cookie: [...cookies].filter(([, value]) => value).map(([name, value]) => `${name}=${value}`).join('; ') };
  }
  const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#315d8b' } }).png().toBuffer();
  try {
    const [leader, first, second, outsider] = await Promise.all([member(), member(), member(), member()]);
    groupId = value(await leader.client.rpc('create_group_chat', { group_title: 'Photo fixture', member_ids: [first.id, second.id] }));
    const photoUrl = `${origin}/api/chat/groups/${groupId}/photo`;
    const upload = (actor, body = image) => fetch(photoUrl, { method: 'POST',
      headers: { Authorization: `Bearer ${actor.token}`, 'Content-Type': 'image/png' }, body, signal: AbortSignal.timeout(10_000) });
    const get = (version, actor) => fetch(`${photoUrl}?v=${version}`, { headers: actor ? { cookie: actor.cookie } : {}, signal: AbortSignal.timeout(10_000) });
    const version = async () => value(await leader.client.from('chats').select('group_photo_version').eq('id', groupId).single()).group_photo_version;

    assert.equal((await upload(first)).status, 403);
    assert.equal((await upload(outsider)).status, 404);
    assert.equal((await upload(leader, '<svg/>')).status, 422);
    assert.equal((await upload(leader, Buffer.alloc(2 * 1024 * 1024 + 1))).status, 413);
    const valid = await upload(leader);
    assert.equal(valid.status, 204, await valid.text());
    const initial = await version();
    assert.ok(initial);
    const photo = await get(initial, first);
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get('content-type'), 'image/webp');
    assert.match(photo.headers.get('cache-control'), /no-store/);
    const bytes = Buffer.from(await photo.arrayBuffer());
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal((await get(initial, outsider)).status, 404);
    assert.equal((await get(initial)).status, 401);
    const chatPage = await fetch(`${origin}/chat/${groupId}`, { headers: { cookie: first.cookie }, signal: AbortSignal.timeout(10_000) });
    assert.match(await chatPage.text(), new RegExp(`/api/chat/groups/${groupId}/photo\\?v=${initial}`));

    assert.equal((await upload(leader)).status, 204);
    const replacement = await version();
    assert.notEqual(replacement, initial);
    assert.equal((await get(initial, first)).status, 404);
    value(await leader.client.rpc('manage_group_chat', { target_chat: groupId, action: 'remove', target_member: first.id }));
    assert.equal((await get(replacement, first)).status, 404);
    assert.equal((await get(replacement, second)).status, 200);
    assert.equal((await fetch(photoUrl, { method: 'DELETE', headers: { Authorization: `Bearer ${second.token}` } })).status, 403);
    assert.equal((await fetch(photoUrl, { method: 'DELETE', headers: { Authorization: `Bearer ${leader.token}` } })).status, 204);
    assert.equal(await version(), null);
    assert.equal((await get(replacement, second)).status, 404);
  } finally {
    if (groupId) await admin.from('chats').delete().eq('id', groupId);
    await Promise.all(fixtures.map((id) => admin.auth.admin.deleteUser(id)));
  }
});

test('an enrolled authenticator gates pages, APIs, app tables, private Storage and RPCs', {
  skip: !process.env.SMA_TEST_SUPABASE_URL || !process.env.SMA_TEST_SUPABASE_SERVICE_ROLE_KEY,
}, async () => {
  const { createHmac, randomUUID } = await import('node:crypto');
  const { createServerClient } = await import('@supabase/ssr');
  const { createClient } = await import('@supabase/supabase-js');
  const url = new URL(process.env.SMA_TEST_SUPABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  const key = process.env.SMA_TEST_SUPABASE_KEY;
  assert.ok(key);
  const admin = createClient(url.href, process.env.SMA_TEST_SUPABASE_SERVICE_ROLE_KEY);
  const cookies = new Map();
  const client = createServerClient(url.href, key, {
    cookies: {
      getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
      setAll: (items) => items.forEach(({ name, value }) => cookies.set(name, value)),
    },
  });

  function expectData({ data, error }) {
    // Avoid printing Auth response bodies, which can include test credentials.
    assert.equal(error?.code, undefined, error?.message);
    assert.ok(!error, error?.message);
    return data;
  }
  function currentCookie() {
    return [...cookies].filter(([, value]) => value).map(([name, value]) => `${name}=${value}`).join('; ');
  }
  function totp(secret, offset = 0) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const bits = Array.from(secret.replace(/=+$/, ''), (char) => {
      assert.ok(alphabet.includes(char), 'invalid authenticator seed format');
      return alphabet.indexOf(char).toString(2).padStart(5, '0');
    }).join('');
    const hmacKey = Buffer.from(bits.match(/[01]{8}/g).map((byte) => parseInt(byte, 2)));
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + offset));
    const digest = createHmac('sha1', hmacKey).update(counter).digest();
    const value = digest.readUInt32BE(digest.at(-1) & 15) & 0x7fffffff;
    return String(value % 1_000_000).padStart(6, '0');
  }

  const email = `authenticator-${randomUUID()}@example.com`;
  const password = randomUUID();
  const { user } = expectData(await client.auth.signUp({ email, password }));
  let mediaPath;
  try {
    expectData(await client.rpc('reserve_username', { candidate: `mfa_${randomUUID().replaceAll('-', '').slice(0, 14)}` }));
    assert.equal(expectData(await client.rpc('session_meets_mfa')), true);

    const path = `${user.id}/stories/mfa-fixture.png`;
    const png = await readFile('public/icons/icon-192.png');
    expectData(await client.storage.from('story-media').upload(path, png, { contentType: 'image/png' }));
    mediaPath = path;
    const story = expectData(await admin.from('stories').insert({
      user_id: user.id, file_url: `story-media:${mediaPath}`, file_type: 'image',
    }).select('id').single());
    const mediaUrl = `/api/story-media/${story.id}`;

    const factor = expectData(await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Test phone' }));
    assert.ok(factor.totp.qr_code.startsWith('data:image/svg+xml;utf-8,'), 'SDK supplies an SVG data URI');
    assert.equal(expectData(await client.rpc('session_meets_mfa')), true, 'unverified enrollment does not gate access');
    expectData(await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret, -1) }));
    assert.equal(expectData(await client.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel, 'aal2');
    expectData(await client.auth.signOut({ scope: 'local' }));

    const signedIn = expectData(await client.auth.signInWithPassword({ email, password }));
    assert.equal(expectData(await client.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel, 'aal1');
    assert.equal(expectData(await client.rpc('session_meets_mfa')), false);
    const mutedWrite = await client.from('muted_notification_types').insert({ user_id: user.id, event_type: 'like' });
    assert.equal(mutedWrite.error?.code, '42501');
    assert.deepEqual(expectData(await client.from('stories').select('id').eq('id', story.id)), []);
    assert.deepEqual(expectData(await client.rpc('get_my_profile')), []);
    const write = await client.rpc('create_broadcast_channel', { channel_name: 'Verification fixture' });
    assert.equal(write.error?.code, '42501');
    const manageGroup = await client.rpc('manage_group_chat', { target_chat: randomUUID(), action: 'leave' });
    assert.equal(manageGroup.error?.code, '42501');
    assert.match(manageGroup.error?.message, /Verify your sign-in/);
    assert.ok((await client.storage.from('story-media').createSignedUrl(mediaPath, 30)).error);
    assert.ok((await client.auth.mfa.unenroll({ factorId: factor.id })).error);

    const beforeVerification = await fetch(origin + '/settings/story-history', {
      redirect: 'manual', headers: { cookie: currentCookie() },
    });
    assert.equal(beforeVerification.status, 307);
    assert.match(beforeVerification.headers.get('cache-control'), /no-store/);
    const verificationUrl = new URL(beforeVerification.headers.get('location'), origin);
    assert.equal(verificationUrl.pathname, '/auth/verify');
    assert.equal(verificationUrl.searchParams.get('next'), '/settings/story-history');
    await beforeVerification.body.cancel();
    const mediaBefore = await fetch(origin + mediaUrl, { headers: { cookie: currentCookie() } });
    assert.equal(mediaBefore.status, 403);
    const privateGroupPhoto = await fetch(`${origin}/api/chat/groups/${randomUUID()}/photo?v=${randomUUID()}`, {
      headers: { cookie: currentCookie() }, signal: AbortSignal.timeout(10_000),
    });
    assert.equal(privateGroupPhoto.status, 403);
    for (const [route, method] of [['/api/publish', 'POST'], ['/api/moderation', 'POST'],
      ['/api/chat/messages', 'PATCH'], ['/api/chat/messages', 'DELETE'], ['/api/chat/messages/forward', 'POST']]) {
      const response = await fetch(origin + route, {
        method, headers: { Authorization: `Bearer ${signedIn.session.access_token}` }, body: '{',
      });
      assert.equal(response.status, 403, route);
      assert.match((await response.json()).message, /Verify your authenticator/);
    }

    const verified = expectData(await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) }));
    assert.equal(expectData(await client.rpc('session_meets_mfa')), true);
    assert.deepEqual(expectData(await client.from('stories').select('id').eq('id', story.id)), [{ id: story.id }]);
    assert.equal(expectData(await client.rpc('get_my_profile'))[0].id, user.id);
    assert.ok(expectData(await client.storage.from('story-media').createSignedUrl(mediaPath, 30)).signedUrl);
    const protectedPage = await fetch(origin + '/settings/story-history', { headers: { cookie: currentCookie() }, redirect: 'manual' });
    assert.equal(protectedPage.status, 200);
    assert.match(await protectedPage.text(), /Story history/i);
    const mediaAfter = await fetch(origin + mediaUrl, { headers: { cookie: currentCookie() } });
    assert.equal(mediaAfter.status, 200);
    await mediaAfter.body.cancel();
    const publish = await fetch(origin + '/api/publish', {
      method: 'POST', headers: { Authorization: `Bearer ${verified.access_token}` }, body: '{',
    });
    assert.equal(publish.status, 400, 'verified requests pass authorization before payload parsing');
    await publish.body.cancel();
    expectData(await client.auth.mfa.unenroll({ factorId: factor.id }));
    expectData(await client.auth.signOut({ scope: 'local' }));
    expectData(await client.auth.signInWithPassword({ email, password }));
    assert.equal(expectData(await client.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel, 'aal1');
    assert.equal(expectData(await client.rpc('session_meets_mfa')), true, 'removal returns the account to standard sign-in');
  } finally {
    if (mediaPath) await admin.storage.from('story-media').remove([mediaPath]);
    await admin.auth.admin.deleteUser(user.id);
  }
});
