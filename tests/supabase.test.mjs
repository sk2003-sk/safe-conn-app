import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { searchChatMessages } from '../src/lib/messageSearch.mjs';

const url = new URL(process.env.API_URL ?? 'http://127.0.0.1:54321');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname), 'Use a disposable local Supabase project');
const key = process.env.PUBLISHABLE_KEY || process.env.ANON_KEY;
assert.ok(key, 'Supply the local Supabase PUBLISHABLE_KEY or ANON_KEY');
const serviceKey = process.env.SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(serviceKey, 'Supply the disposable local Supabase SERVICE_ROLE_KEY for moderator fixtures');
const admin = createClient(url.href, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const clients = [];
const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
let alice;
let bob;
let outsider;
let mallory;

function result({ data, error }) {
  assert.ifError(error);
  return data;
}

async function register(label) {
  const client = createClient(url.href, key, { auth: { autoRefreshToken: false, persistSession: false } });
  clients.push(client);
  const username = `${label}_${suffix}`;
  const email = `${username}@example.com`;
  const password = randomUUID();
  const { user, session } = result(await client.auth.signUp({ email, password }));
  assert.ok(session, 'Disable email confirmation on the disposable project');
  assert.equal(result(await client.rpc('reserve_username', { candidate: username })), username);
  return { client, id: user.id, username, email, password };
}

before(async () => {
  [alice, bob, outsider, mallory] = await Promise.all(['alice', 'bob', 'guest', 'mallory'].map(register));
});

after(async () => {
  await Promise.all(clients.map((client) => client.removeAllChannels()));
});

test('signup, login, username lookup and profile privacy', async () => {
  await alice.client.auth.signOut();
  const { user } = result(await alice.client.auth.signInWithPassword({ email: alice.email, password: alice.password }));
  assert.equal(user.id, alice.id);
  assert.equal(result(await alice.client.rpc('username_taken', { candidate: bob.username })), true);
  result(await alice.client.from('profiles').update({ bio: 'Test profile' }).eq('id', alice.id));
  const publicProfile = result(await bob.client.from('profiles').select('username,bio').eq('id', alice.id).single());
  assert.deepEqual(publicProfile, { username: alice.username, bio: 'Test profile' });
  const [ownProfile] = result(await alice.client.rpc('get_my_profile'));
  assert.equal(ownProfile.email, alice.email);
  const privateFields = await bob.client.from('profiles').select('email,birthday').eq('id', alice.id);
  assert.ok(privateFields.error);
});

test('password recovery email can be requested when local SMTP is configured', {
  skip: process.env.SUPABASE_TEST_SMTP !== 'true',
}, async () => {
  result(await alice.client.auth.resetPasswordForEmail(alice.email));
});

test('authenticated clients cannot bypass server-side publishing moderation', async () => {
  const post = await alice.client.from('posts').insert({ user_id: alice.id, caption: 'Unmoderated direct write' });
  assert.equal(post.error?.code, '42501');
  const story = await alice.client.from('stories').insert({
    user_id: alice.id, file_url: `story-media:${alice.id}/stories/unmoderated.jpg`, file_type: 'image',
  });
  assert.equal(story.error?.code, '42501');
});

test('notes require mutual follows, expire after 24 hours, and reject direct writes', async () => {
  const direct = await alice.client.from('notes').insert({ user_id: alice.id, text: 'Direct write bypass' });
  assert.equal(direct.error?.code, '42501');

  result(await admin.from('follows').insert([
    { follower_id: alice.id, following_id: bob.id },
    { follower_id: bob.id, following_id: alice.id },
  ]));
  const note = result(await admin.from('notes').insert({ user_id: alice.id, text: 'Coffee and a quiet morning' }).select('id').single());
  assert.deepEqual(result(await bob.client.from('notes').select('id').eq('id', note.id)), [{ id: note.id }]);
  assert.deepEqual(result(await outsider.client.from('notes').select('id').eq('id', note.id)), []);

  const fixtureTime = Date.now();
  result(await admin.from('notes').insert({ user_id: mallory.id, text: 'Expired note',
    created_at: new Date(fixtureTime - 25 * 60 * 60 * 1000).toISOString(),
    expires_at: new Date(fixtureTime - 60 * 60 * 1000).toISOString() }));
  assert.deepEqual(result(await mallory.client.from('notes').select('id')), []);

  result(await bob.client.from('user_blocks').insert({ blocker_id: bob.id, blocked_id: alice.id }));
  assert.deepEqual(result(await bob.client.from('notes').select('id').eq('id', note.id)), []);
  result(await admin.from('notes').delete().in('user_id', [alice.id, mallory.id]));
  result(await bob.client.from('user_blocks').delete().eq('blocked_id', alice.id));
});

test('broadcast channels publish only from owners and keep updates member-scoped', async () => {
  const directChannel = await alice.client.from('broadcast_channels').insert({ owner_id: alice.id, name: 'Bypass channel' });
  assert.equal(directChannel.error?.code, '42501');

  const channelId = result(await alice.client.rpc('create_broadcast_channel', {
    channel_name: 'Safe Conn updates', channel_description: 'Product notes for members',
  }));
  assert.ok(channelId);
  const channel = result(await alice.client.from('broadcast_channels').select('id,name,owner_id').eq('id', channelId).single());
  assert.deepEqual(channel, { id: channelId, name: 'Safe Conn updates', owner_id: alice.id });

  const directMember = await bob.client.from('broadcast_channel_members').insert({ channel_id: channelId, user_id: bob.id });
  assert.equal(directMember.error?.code, '42501');
  assert.deepEqual(result(await bob.client.from('broadcast_messages').select('id').eq('channel_id', channelId)), []);

  result(await bob.client.rpc('join_broadcast_channel', { channel_input: channelId }));
  result(await outsider.client.rpc('join_broadcast_channel', { channel_input: channelId }));
  const directMessage = await bob.client.from('broadcast_messages').insert({ channel_id: channelId, sender_id: bob.id, body: 'Member write bypass' });
  assert.equal(directMessage.error?.code, '42501');

  const message = result(await admin.from('broadcast_messages').insert({
    channel_id: channelId, sender_id: alice.id, body: 'The weekly update is ready.',
  }).select('id').single());
  assert.deepEqual(result(await bob.client.from('broadcast_messages').select('body').eq('id', message.id)), [{ body: 'The weekly update is ready.' }]);
  assert.deepEqual(result(await outsider.client.from('broadcast_messages').select('id').eq('id', message.id)), [{ id: message.id }]);
  assert.equal((await alice.client.rpc('create_broadcast_channel', { channel_name: '   ', channel_description: '' })).error?.code, '22023');
  result(await bob.client.rpc('leave_broadcast_channel', { channel_input: channelId }));
  assert.deepEqual(result(await bob.client.from('broadcast_messages').select('id').eq('id', message.id)), []);
  result(await admin.from('broadcast_channels').delete().eq('id', channelId));
});

test('private accounts require a follow approval before posts are visible', async () => {
  result(await alice.client.from('profiles').update({ account_visibility: 'private' }).eq('id', alice.id));
  assert.equal(result(await bob.client.rpc('request_follow', { target_id_input: alice.id })), 'requested');
  assert.deepEqual(result(await bob.client.from('follows').select('follower_id').eq('follower_id', bob.id).eq('following_id', alice.id)), []);
  assert.deepEqual(result(await alice.client.from('follow_requests').select('requester_id').eq('target_id', alice.id)), [{ requester_id: bob.id }]);
  const bypass = await bob.client.from('follows').insert({ follower_id: bob.id, following_id: alice.id });
  assert.equal(bypass.error?.code, '42501');
  assert.equal(result(await alice.client.rpc('accept_follow_request', { requester_id_input: bob.id })), true);
  assert.deepEqual(result(await bob.client.from('follow_requests').select('requester_id').eq('target_id', alice.id)), []);

  const post = result(await admin.from('posts').insert({ user_id: alice.id, caption: 'Private post' }).select('id').single());
  assert.deepEqual(result(await outsider.client.from('posts').select('id').eq('id', post.id)), []);
  assert.deepEqual(result(await bob.client.from('posts').select('id').eq('id', post.id)), [{ id: post.id }]);

  result(await alice.client.from('profiles').update({ account_visibility: 'public' }).eq('id', alice.id));
});

test('blocks remove relationships, hide accounts, and reports stay private', async () => {
  const post = result(await admin.from('posts').insert({ user_id: alice.id, caption: 'Block visibility post' }).select('id').single());
  result(await bob.client.from('user_blocks').insert({ blocker_id: bob.id, blocked_id: alice.id }));
  assert.deepEqual(result(await bob.client.from('profiles').select('id').eq('id', alice.id)), []);
  assert.deepEqual(result(await bob.client.from('posts').select('id').eq('id', post.id)), []);
  assert.deepEqual(result(await bob.client.from('follows').select('follower_id').eq('follower_id', bob.id).eq('following_id', alice.id)), []);
  result(await bob.client.from('reports').insert({ reporter_id: bob.id, reported_user_id: alice.id, reason: 'Integration safety test' }));
  assert.equal(result(await bob.client.from('reports').select('id').eq('reported_user_id', alice.id)).length, 1);
  assert.deepEqual(result(await alice.client.from('reports').select('id').eq('reported_user_id', alice.id)), []);
  result(await bob.client.from('user_blocks').delete().eq('blocked_id', alice.id));
});

test('bookmark collections and saved posts are private to their owner', async () => {
  const post = result(await admin.from('posts').insert({ user_id: alice.id, caption: 'Saved into collection' }).select('id').single());
  result(await alice.client.from('saved_collections').insert({ user_id: alice.id, name: 'Weekend ideas' }));
  result(await alice.client.from('saved_posts').insert({ user_id: alice.id, post_id: post.id, collection: 'Weekend ideas' }));
  assert.deepEqual(result(await alice.client.from('saved_collections').select('name')), [{ name: 'Weekend ideas' }]);
  assert.deepEqual(result(await alice.client.from('saved_posts').select('post_id,collection')), [{ post_id: post.id, collection: 'Weekend ideas' }]);
  assert.deepEqual(result(await bob.client.from('saved_collections').select('name')), []);
  assert.deepEqual(result(await bob.client.from('saved_posts').select('post_id')), []);
});

test('posts, follows, likes, comments, story storage and notifications', async () => {
  const post = result(await admin.from('posts').insert({
    user_id: alice.id, caption: 'Integration test post',
  }).select('id').single());
  // Use the guest account as actor so the prior private-account approval test's
  // follow notification cannot leak into this test's event assertions.
  result(await outsider.client.from('follows').insert({ follower_id: outsider.id, following_id: alice.id }));
  result(await outsider.client.from('post_likes').insert({ user_id: outsider.id, post_id: post.id }));
  result(await outsider.client.from('post_comments').insert({ user_id: outsider.id, post_id: post.id, body: 'Hello' }));
  const metrics = result(await alice.client.from('posts').select('likes:post_likes(count),comments:post_comments(count)').eq('id', post.id).single());
  assert.equal(metrics.likes[0].count, 1);
  assert.equal(metrics.comments[0].count, 1);
  const notifications = result(await alice.client.from('notifications').select('type,post_id').eq('actor_id', outsider.id));
  assert.deepEqual(notifications.map(({ type }) => type).sort(), ['comment', 'follow', 'like']);
  assert.ok(notifications.filter(({ type }) => type !== 'follow').every(({ post_id }) => post_id === post.id));
  result(await outsider.client.from('follows').delete().eq('following_id', alice.id));
  assert.deepEqual(result(await outsider.client.from('notifications').select('id').eq('user_id', alice.id)), []);

  const bucket = alice.client.storage.from('media');
  const path = `${alice.id}/stories/test.txt`;
  result(await bucket.upload(path, 'story fixture', { contentType: 'text/plain' }));
  const { data: { publicUrl } } = bucket.getPublicUrl(path);
  const story = result(await admin.from('stories').insert({
    user_id: alice.id, file_url: publicUrl, file_type: 'image', visibility: 'public',
  }).select('id').single());
  const visible = result(await bob.client.from('stories').select('file_url').eq('id', story.id).single());
  assert.equal(visible.file_url, publicUrl);
  const media = await fetch(visible.file_url, { signal: AbortSignal.timeout(10_000) });
  assert.equal(media.status, 200);
  assert.equal(await media.text(), 'story fixture');
  result(await alice.client.from('posts').delete().eq('id', post.id));
  assert.deepEqual(result(await bob.client.from('posts').select('id').eq('id', post.id)), []);
});

test('Explore can derive topic preferences from the signed-in viewer own likes', async () => {
  const post = result(await admin.from('posts').insert({
    user_id: alice.id, caption: 'A caption about #Travel and #Books',
  }).select('id').single());
  result(await alice.client.from('post_likes').insert({ user_id: alice.id, post_id: post.id }));
  const liked = result(await alice.client.from('post_likes').select('post_id').eq('user_id', alice.id));
  assert.ok(liked.some(({ post_id }) => post_id === post.id));
  const captions = result(await alice.client.from('posts').select('caption').in('id', liked.map(({ post_id }) => post_id)));
  assert.ok(captions.some(({ caption }) => caption.includes('#Travel')));
});

test('photo and video attachments are published and served for posts and stories', async () => {
  const bucket = alice.client.storage.from('media');
  const fixtures = [
    { type: 'image', mime: 'image/png', path: 'public/icons/icon-192.png' },
    { type: 'video', mime: 'video/mp4', path: 'public/assets/video/hero-video.mp4' },
  ];
  for (const folder of ['posts', 'stories']) {
    for (const fixture of fixtures) {
      const bytes = await readFile(fixture.path);
      const path = `${alice.id}/${folder}/${fixture.path.split('/').pop()}`;
      result(await bucket.upload(path, bytes, { contentType: fixture.mime }));
      const { data: { publicUrl } } = bucket.getPublicUrl(path);
      const { id } = result(await admin.from(folder).insert({
        user_id: alice.id, file_url: publicUrl, file_type: fixture.type,
        ...(folder === 'stories' ? { visibility: 'public' } : {}),
      }).select('id').single());
      const saved = result(await bob.client.from(folder).select('file_url,file_type').eq('id', id).single());
      assert.equal(saved.file_type, fixture.type);
      const served = await fetch(saved.file_url, { signal: AbortSignal.timeout(10_000) });
      assert.equal(served.status, 200);
      assert.equal(served.headers.get('content-type')?.split(';')[0], fixture.mime);
      assert.ok(Buffer.from(await served.arrayBuffer()).equals(bytes));
    }
  }
});

test('private stories require both follows and keep the archive owner-only', async () => {
  // The preceding block test correctly removes this relationship.
  result(await bob.client.from('follows').insert({ follower_id: bob.id, following_id: alice.id }));
  const path = `${alice.id}/stories/private.png`;
  const bytes = await readFile('public/icons/icon-192.png');
  result(await alice.client.storage.from('story-media').upload(path, bytes, { contentType: 'image/png' }));
  const { id } = result(await admin.from('stories').insert({
    user_id: alice.id, file_url: `story-media:${path}`, file_type: 'image',
    stickers: [
      { type: 'text', text: 'Weekend', x: 50, y: 48 },
      { type: 'poll', question: 'Coffee or tea?', options: ['Coffee', 'Tea'], x: 50, y: 76 },
      { type: 'location', location: 'Wellington', x: 50, y: 26 },
      { type: 'music', title: 'Midnight City', artist: 'M83', x: 50, y: 58 },
    ],
  }).select('id').single());
  const storiesFor = (client, storyId) => client.from('stories').select('id,stickers').eq('id', storyId);
  assert.deepEqual(result(await storiesFor(bob.client, id)), []);
  assert.deepEqual(result(await storiesFor(outsider.client, id)), []);

  result(await alice.client.from('follows').insert({ follower_id: alice.id, following_id: bob.id }));
  assert.deepEqual(result(await storiesFor(bob.client, id)), [{ id, stickers: [
    { type: 'text', text: 'Weekend', x: 50, y: 48 },
    { type: 'poll', question: 'Coffee or tea?', options: ['Coffee', 'Tea'], x: 50, y: 76 },
    { type: 'location', location: 'Wellington', x: 50, y: 26 },
    { type: 'music', title: 'Midnight City', artist: 'M83', x: 50, y: 58 },
  ] }]);
  const initialPoll = result(await bob.client.rpc('story_poll_results', { story_id_input: id, sticker_index_input: 1 }));
  assert.deepEqual(initialPoll, { counts: [0, 0], total: 0, myVote: null });
  assert.equal(result(await bob.client.rpc('vote_story_poll', {
    story_id_input: id, sticker_index_input: 1, option_index_input: 1,
  })), true);
  assert.deepEqual(result(await bob.client.rpc('story_poll_results', { story_id_input: id, sticker_index_input: 1 })), {
    counts: [0, 1], total: 1, myVote: 1,
  });
  result(await bob.client.rpc('vote_story_poll', { story_id_input: id, sticker_index_input: 1, option_index_input: 0 }));
  assert.deepEqual(result(await alice.client.rpc('story_poll_results', { story_id_input: id, sticker_index_input: 1 })), {
    counts: [1, 0], total: 1, myVote: null,
  });
  assert.ok((await alice.client.rpc('vote_story_poll', {
    story_id_input: id, sticker_index_input: 1, option_index_input: 1,
  })).error, 'story owners cannot vote in their own polls');
  assert.ok((await outsider.client.rpc('story_poll_results', { story_id_input: id, sticker_index_input: 1 })).error,
    'outsiders cannot inspect poll results');
  assert.ok((await outsider.client.rpc('vote_story_poll', {
    story_id_input: id, sticker_index_input: 1, option_index_input: 0,
  })).error, 'outsiders cannot vote in the poll');
  assert.ok((await bob.client.from('story_poll_votes').insert({
    story_id: id, sticker_index: 1, user_id: bob.id, option_index: 0,
  })).error, 'clients cannot bypass the vote function');
  assert.ok((await bob.client.rpc('vote_story_poll', {
    story_id_input: id, sticker_index_input: 0, option_index_input: 0,
  })).error, 'text sticker indices cannot be used as polls');
  const bobUrl = result(await bob.client.storage.from('story-media').createSignedUrl(path, 60));
  assert.ok(bobUrl.signedUrl);
  assert.ok((await outsider.client.storage.from('story-media').download(path)).error);
  const expired = result(await admin.from('stories').insert({
    user_id: alice.id, file_url: `story-media:${path}`, file_type: 'image',
    created_at: '2000-01-01T00:00:00Z',
  }).select('id').single());
  assert.deepEqual(result(await storiesFor(bob.client, expired.id)), []);
  assert.deepEqual(result(await storiesFor(alice.client, expired.id)), [{ id: expired.id, stickers: [] }]);

  result(await alice.client.from('follows').delete().eq('follower_id', alice.id).eq('following_id', bob.id));
  assert.deepEqual(result(await storiesFor(bob.client, id)), []);
  const invalid = await bob.client.from('stories').insert({
    user_id: bob.id, file_url: `story-media:${path}`, file_type: 'image',
  });
  assert.equal(invalid.error?.code, '42501');
});

test('highlighted archived stories are visible only to the profile audience', async () => {
  const archived = result(await admin.from('stories').insert({
    user_id: alice.id, file_url: 'https://example.com/highlight.jpg', file_type: 'image', visibility: 'public',
    created_at: '2000-01-01T00:00:00Z',
  }).select('id').single());
  const highlight = result(await alice.client.from('story_highlights').insert({
    user_id: alice.id, title: 'Favorites', story_ids: [archived.id],
  }).select('id').single());
  const foreignStory = await outsider.client.from('story_highlights').insert({
    user_id: outsider.id, title: 'Someone else’s Story', story_ids: [archived.id],
  });
  assert.equal(foreignStory.error?.code, '42501');
  assert.deepEqual(result(await outsider.client.from('story_highlights').select('title').eq('id', highlight.id)), [{ title: 'Favorites' }]);
  assert.deepEqual(result(await outsider.client.from('stories').select('id').eq('id', archived.id)), [{ id: archived.id }]);
  const unauthorizedUpdate = await outsider.client.from('story_highlights').update({ title: 'Tampered' }).eq('id', highlight.id).select('id');
  assert.deepEqual(result(unauthorizedUpdate), []);
  result(await alice.client.from('story_highlights').update({ title: 'Favorites edited' }).eq('id', highlight.id));
  assert.deepEqual(result(await alice.client.from('story_highlights').select('title').eq('id', highlight.id)), [{ title: 'Favorites edited' }]);
  result(await alice.client.from('profiles').update({ account_visibility: 'private' }).eq('id', alice.id));
  assert.deepEqual(result(await outsider.client.from('story_highlights').select('id').eq('id', highlight.id)), []);
  assert.deepEqual(result(await outsider.client.from('stories').select('id').eq('id', archived.id)), []);
  result(await alice.client.from('profiles').update({ account_visibility: 'public' }).eq('id', alice.id));
  result(await alice.client.from('story_highlights').delete().eq('id', highlight.id));
  assert.deepEqual(result(await alice.client.from('story_highlights').select('id').eq('id', highlight.id)), []);
});

test('reciprocal chat starts share a thread and older clients cannot duplicate it', async () => {
  const [first, second] = await Promise.all([
    alice.client.rpc('get_or_create_direct_chat', { other_id: outsider.id }),
    outsider.client.rpc('get_or_create_direct_chat', { other_id: alice.id }),
  ]);
  const chatId = result(first);
  assert.ok(chatId);
  assert.equal(result(second), chatId);
  assert.deepEqual(result(await alice.client.from('chats').select('id')
    .contains('participants', [alice.id, outsider.id])), [{ id: chatId }]);
  assert.equal(result(await alice.client.rpc('get_or_create_direct_chat', { other_id: outsider.id })), chatId);
  const duplicate = await outsider.client.from('chats').insert({ participants: [outsider.id, alice.id] });
  assert.equal(duplicate.error?.code, '42501');
  const anonymous = createClient(url.href, key, { auth: { persistSession: false, autoRefreshToken: false } });
  assert.ok((await anonymous.rpc('get_or_create_direct_chat', { other_id: alice.id })).error);
  assert.equal((await alice.client.rpc('get_or_create_direct_chat', { other_id: alice.id })).error?.code, '22023');
  assert.equal((await alice.client.rpc('get_or_create_direct_chat', { other_id: randomUUID() })).error?.code, '23503');
});

test('private chat membership, realtime message, and chat media', async () => {
  const chatId = result(await alice.client.rpc('get_or_create_direct_chat', { other_id: bob.id }));
  const chat = { id: chatId };
  assert.equal(result(await bob.client.rpc('get_or_create_direct_chat', { other_id: alice.id })), chat.id);
  assert.deepEqual(result(await bob.client.from('chats').select('id')
    .or(`participants.eq.{${bob.id},${alice.id}},participants.eq.{${alice.id},${bob.id}}`)
    .order('created_at').order('id').limit(1).maybeSingle()), chat);
  const unauthorized = await outsider.client.from('chats').insert({
    participants: [alice.id, bob.id],
  });
  assert.equal(unauthorized.error?.code, '42501');
  const invalidChat = await alice.client.from('chats').insert({ participants: [alice.id, alice.id] });
  assert.equal(invalidChat.error?.code, '42501');
  assert.deepEqual(result(await outsider.client.from('chats').select('id').eq('id', chat.id)), []);

  const { session } = result(await bob.client.auth.getSession());
  await bob.client.realtime.setAuth(session.access_token);
  let signalChangesReady;
  let signalMessage;
  const changesReady = new Promise((resolve) => { signalChangesReady = resolve; });
  const messageReceived = new Promise((resolve) => { signalMessage = resolve; });
  const channel = bob.client.channel(`chat-${chat.id}`)
    .on('system', {}, ({ extension, status }) => {
      if (extension === 'postgres_changes') signalChangesReady(status);
    })
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chat.id}`,
    }, ({ new: message }) => signalMessage(message))
    .subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') signalChangesReady(status);
    });
  const status = await Promise.race([changesReady, new Promise((resolve) => {
    AbortSignal.timeout(12_000).addEventListener('abort', () => resolve('TIMED_OUT'));
  })]);
  assert.equal(status, 'ok', 'Postgres Changes must be listening before the test sends a message');
  result(await alice.client.from('messages').insert({ chat_id: chat.id, sender_id: alice.id, content: 'Hello from Alice' }));
  const message = await Promise.race([messageReceived, new Promise((resolve) => {
    AbortSignal.timeout(12_000).addEventListener('abort', () => resolve(null));
  })]);
  assert.equal(message?.content, 'Hello from Alice');
  await bob.client.removeChannel(channel);

  assert.deepEqual(result(await outsider.client.from('messages').select('id').eq('chat_id', chat.id)), []);
  const notice = result(await bob.client.from('notifications').select('type,chat_id').eq('chat_id', chat.id).single());
  assert.deepEqual(notice, { type: 'message', chat_id: chat.id });
  const path = `${alice.id}/chats/${chat.id}/test.txt`;
  result(await alice.client.storage.from('chat-media').upload(path, 'private fixture', { contentType: 'text/plain' }));
  const blob = result(await bob.client.storage.from('chat-media').download(path));
  assert.equal(await blob.text(), 'private fixture');
  assert.ok((await outsider.client.storage.from('chat-media').download(path)).error);
});

test('group chats validate membership, keep chats private, and deliver messages to every member', async () => {
  const chatId = result(await alice.client.rpc('create_group_chat', {
    group_title: 'Weekend crew', member_ids: [bob.id, outsider.id],
  }));
  assert.ok(chatId);
  const group = result(await alice.client.from('chats').select('id,chat_type,title,participants').eq('id', chatId).single());
  assert.equal(group.chat_type, 'group');
  assert.equal(group.title, 'Weekend crew');
  assert.deepEqual([...group.participants].sort(), [alice.id, bob.id, outsider.id].sort());
  assert.deepEqual(result(await bob.client.from('chats').select('id').eq('id', chatId)), [{ id: chatId }]);
  assert.deepEqual(result(await outsider.client.from('chats').select('id').eq('id', chatId)), [{ id: chatId }]);
  assert.deepEqual(result(await mallory.client.from('chats').select('id').eq('id', chatId)), []);

  const tooSmall = await alice.client.rpc('create_group_chat', { group_title: 'Tiny', member_ids: [bob.id] });
  assert.equal(tooSmall.error?.code, '22023');
  const duplicate = await alice.client.rpc('create_group_chat', { group_title: 'Duplicates', member_ids: [bob.id, bob.id] });
  assert.equal(duplicate.error?.code, '22023');
  const callerIncluded = await alice.client.rpc('create_group_chat', { group_title: 'Caller twice', member_ids: [alice.id, bob.id] });
  assert.equal(callerIncluded.error?.code, '22023');
  const noTitle = await alice.client.rpc('create_group_chat', { group_title: '  ', member_ids: [bob.id, outsider.id] });
  assert.equal(noTitle.error?.code, '22023');
  assert.equal((await mallory.client.from('chats').insert({ participants: [alice.id, bob.id] })).error?.code, '42501');

  const sentMessage = result(await bob.client.from('messages')
    .insert({ chat_id: chatId, sender_id: bob.id, content: 'Group hello' })
    .select('created_at').single());
  assert.deepEqual(result(await alice.client.from('messages').select('content').eq('chat_id', chatId)), [{ content: 'Group hello' }]);
  assert.deepEqual(result(await outsider.client.from('messages').select('content').eq('chat_id', chatId)), [{ content: 'Group hello' }]);
  assert.deepEqual(result(await mallory.client.from('messages').select('content').eq('chat_id', chatId)), []);
  result(await outsider.client.rpc('mark_chat_delivered', {
    target_chat_id: chatId, delivered_through: new Date(Date.now() + 60_000).toISOString(),
  }));
  result(await outsider.client.rpc('mark_chat_read', { target_chat_id: chatId, read_through: sentMessage.created_at }));
  assert.deepEqual(result(await alice.client.from('chat_read_states')
    .select('user_id,last_read_at,last_delivered_at').eq('chat_id', chatId)), [
    { user_id: outsider.id, last_read_at: sentMessage.created_at, last_delivered_at: sentMessage.created_at },
  ]);
  assert.equal((await mallory.client.rpc('mark_chat_read', { target_chat_id: chatId, read_through: sentMessage.created_at })).error?.code, '42501');
  assert.equal((await bob.client.from('chat_read_states').insert({
    chat_id: chatId, user_id: bob.id, last_read_at: sentMessage.created_at,
  })).error?.code, '42501');
  assert.equal(result(await alice.client.from('notifications').select('id').eq('chat_id', chatId)).length, 1);
  assert.equal(result(await outsider.client.from('notifications').select('id').eq('chat_id', chatId)).length, 1);
});

test('private group attachments can be shared only by a member in their own conversation path', async () => {
  const chatId = result(await alice.client.rpc('create_group_chat', {
    group_title: 'Group media', member_ids: [bob.id, outsider.id],
  }));
  const directId = result(await alice.client.rpc('get_or_create_direct_chat', { other_id: bob.id }));
  const senderFiles = alice.client.storage.from('chat-media');
  const outsiderFiles = mallory.client.storage.from('chat-media');
  const path = `${alice.id}/chats/${chatId}/group-fixture.txt`;
  const otherChatPath = `${alice.id}/chats/${directId}/direct-fixture.txt`;
  const options = { contentType: 'text/plain' };

  try {
    result(await senderFiles.upload(path, 'Private group attachment', options));
    const shared = result(await alice.client.from('messages').insert({
      chat_id: chatId, sender_id: alice.id, content: 'Group attachment', file_url: path, file_type: 'document',
    }).select('id,file_url').single());
    assert.equal(shared.file_url, path);

    for (const member of [bob, outsider]) {
      const files = member.client.storage.from('chat-media');
      const blob = result(await files.download(path));
      assert.equal(await blob.text(), 'Private group attachment');
      assert.ok(result(await files.createSignedUrl(path, 60)).signedUrl);
      assert.deepEqual(result(await member.client.from('messages').select('id').eq('id', shared.id)), [{ id: shared.id }]);
    }

    assert.ok((await outsiderFiles.download(path)).error);
    assert.ok((await outsiderFiles.createSignedUrl(path, 60)).error);
    assert.ok((await outsiderFiles.upload(`${mallory.id}/chats/${chatId}/unauthorized.txt`, 'denied', options)).error);
    assert.ok((await bob.client.storage.from('chat-media').upload(`${alice.id}/chats/${chatId}/impersonated.txt`, 'denied', options)).error);
    assert.ok((await bob.client.storage.from('chat-media').update(path, 'modified', options)).error);

    result(await senderFiles.upload(otherChatPath, 'Private direct attachment', options));
    for (const attachment of [
      { sender_id: alice.id, chat_id: chatId, file_url: otherChatPath, file_type: 'document', client: alice.client },
      { sender_id: bob.id, chat_id: chatId, file_url: path, file_type: 'document', client: bob.client },
      { sender_id: alice.id, chat_id: chatId, file_url: path + '-missing', file_type: 'document', client: alice.client },
    ]) {
      const { client, ...message } = attachment;
      assert.equal((await client.from('messages').insert(message)).error?.code, '42501');
    }
    assert.ok((await outsider.client.storage.from('chat-media').download(otherChatPath)).error);
    assert.ok((await senderFiles.upload(`${alice.id}/chats/unknown/group-fixture.txt`, 'denied', options)).error);
  } finally {
    await admin.storage.from('chat-media').remove([path, otherChatPath]);
  }
});

test('message replies preserve a same-chat quote and deny cross-chat references', async () => {
  const directId = result(await alice.client.rpc('get_or_create_direct_chat', { other_id: bob.id }));
  const groupId = result(await alice.client.rpc('create_group_chat', {
    group_title: 'Reply fixtures', member_ids: [bob.id, outsider.id],
  }));
  const original = result(await alice.client.from('messages').insert({
    chat_id: directId, sender_id: alice.id, content: 'Original direct message',
  }).select('id').single());
  const reply = result(await bob.client.from('messages').insert({
    chat_id: directId, sender_id: bob.id, content: 'Direct reply', reply_to_id: original.id,
  }).select('id').single());
  const readReply = (client, id) => client.from('messages')
    .select('id,reply_to_id,quote:message_reply_target(id,sender_id,content)').eq('id', id);

  assert.deepEqual(result(await readReply(alice.client, reply.id)), [{
    id: reply.id, reply_to_id: original.id,
    quote: { id: original.id, sender_id: alice.id, content: 'Original direct message' },
  }]);
  assert.deepEqual(result(await readReply(outsider.client, reply.id)), []);
  const crossChat = await bob.client.from('messages').insert({
    chat_id: groupId, sender_id: bob.id, content: 'Cross-chat quote', reply_to_id: original.id,
  });
  assert.equal(crossChat.error?.code, '23503');
  const ownId = randomUUID();
  const selfReply = await alice.client.from('messages').insert({
    id: ownId, chat_id: groupId, sender_id: alice.id, content: 'Self reference', reply_to_id: ownId,
  });
  assert.equal(selfReply.error?.code, '23514');

  const groupOriginal = result(await alice.client.from('messages').insert({
    chat_id: groupId, sender_id: alice.id, content: 'Original group message',
  }).select('id').single());
  const groupReply = result(await outsider.client.from('messages').insert({
    chat_id: groupId, sender_id: outsider.id, content: 'Group reply', reply_to_id: groupOriginal.id,
  }).select('id').single());
  assert.deepEqual(result(await readReply(bob.client, groupReply.id)), [{
    id: groupReply.id, reply_to_id: groupOriginal.id,
    quote: { id: groupOriginal.id, sender_id: alice.id, content: 'Original group message' },
  }]);
  assert.deepEqual(result(await readReply(mallory.client, groupReply.id)), []);

  result(await admin.from('messages').delete().eq('id', original.id));
  assert.deepEqual(result(await readReply(bob.client, reply.id)), [{ id: reply.id, reply_to_id: null, quote: null }]);
  const remaining = result(await bob.client.from('messages').select('chat_id,content').eq('id', reply.id).single());
  assert.deepEqual(remaining, { chat_id: directId, content: 'Direct reply' });
});

test('message history search is scoped to the conversation and pages past tied timestamps', async () => {
  const directId = result(await alice.client.rpc('get_or_create_direct_chat', { other_id: bob.id }));
  const groupId = result(await alice.client.rpc('create_group_chat', {
    group_title: 'Search fixtures', member_ids: [bob.id, outsider.id],
  }));
  const history = Array.from({ length: 22 }, (_, index) => ({
    id: randomUUID(), chat_id: groupId, sender_id: index % 2 ? alice.id : bob.id,
    content: `Old search fixture ${index}: Blue café`, created_at: '2024-02-01T13:00:00.765432Z',
  }));
  const direct = { id: randomUUID(), chat_id: directId, sender_id: bob.id, content: 'Blue café in a direct chat' };
  const recent = Array.from({ length: 501 }, () => ({
    chat_id: groupId, sender_id: outsider.id, content: 'Blue but missing the second term',
  }));
  result(await admin.from('messages').insert([...history, direct, ...recent], { defaultToNull: false }));

  const first = await searchChatMessages(bob.client, groupId, 'BLUE, CAFÉ');
  assert.equal(first.messages.length, 20);
  assert.ok(first.next);
  result(await admin.from('messages').insert({ chat_id: groupId, sender_id: alice.id, content: 'New blue café' }));
  const second = await searchChatMessages(bob.client, groupId, 'BLUE, CAFÉ', { before: first.next });
  assert.equal(second.next, null);
  assert.deepEqual([...first.messages, ...second.messages].map(({ id }) => id), history.map(({ id }) => id).sort().reverse());
  assert.deepEqual((await searchChatMessages(bob.client, directId, 'café blue')).messages.map(({ id }) => id), [direct.id]);
  assert.deepEqual(await searchChatMessages(outsider.client, directId, 'blue café'), { messages: [], next: null });
  assert.deepEqual(await searchChatMessages(mallory.client, groupId, 'blue café'), { messages: [], next: null });
  assert.deepEqual(await searchChatMessages(bob.client, groupId, 'absent term'), { messages: [], next: null });
});

test('message edit is server-only and preserves private group reply metadata', async () => {
  const chatId = result(await alice.client.rpc('create_group_chat', {
    group_title: 'Edit fixtures', member_ids: [bob.id, outsider.id],
  }));
  const original = result(await alice.client.from('messages').insert({
    chat_id: chatId, sender_id: alice.id, content: 'Original group text',
    edited_at: '2026-01-01T00:00:00Z',
  }).select('id,edited_at').single());
  assert.equal(original.edited_at, null);
  const reply = result(await bob.client.from('messages').insert({
    chat_id: chatId, sender_id: bob.id, content: 'Story reply:\nBefore correcting the message', reply_to_id: original.id,
  }).select('id,created_at').single());

  const params = {
    target_chat: chatId, target_message: reply.id, author: bob.id, expected_edit: null,
    new_text: 'Corrected message',
  };
  const denied = await bob.client.rpc('edit_chat_message', params);
  assert.equal(denied.error?.code, '42501');
  const directWrite = await bob.client.from('messages').update({ content: 'Bypass' }).eq('id', reply.id).select('id');
  assert.deepEqual(result(directWrite), []);
  assert.equal(result(await admin.rpc('edit_chat_message', { ...params, author: alice.id })), null);
  assert.equal(result(await admin.rpc('edit_chat_message', { ...params, target_chat: randomUUID() })), null);
  const edit = result(await admin.rpc('edit_chat_message', params));
  assert.equal(edit.text, 'Story reply:\nCorrected message');
  assert.ok(edit.editedAt);
  assert.equal(result(await admin.rpc('edit_chat_message', params)), null, 'a stale edit cannot replace the correction');
  assert.deepEqual(result(await outsider.client.from('messages').select('content,created_at,edited_at,reply_to_id').eq('id', reply.id)), [{
    content: edit.text, created_at: reply.created_at, edited_at: edit.editedAt, reply_to_id: original.id,
  }]);
  assert.deepEqual(result(await mallory.client.from('messages').select('content').eq('id', reply.id)), []);
});

test('forwarded media stays private until the server creates the destination message', async () => {
  const sourceChat = result(await alice.client.rpc('get_or_create_direct_chat', { other_id: bob.id }));
  const destinationChat = result(await bob.client.rpc('create_group_chat', {
    group_title: 'Forwarding fixtures', member_ids: [outsider.id, mallory.id],
  }));
  const sourcePath = `${alice.id}/chats/${sourceChat}/fixture.txt`;
  const destinationId = randomUUID();
  const copyPath = `${bob.id}/chats/${destinationChat}/forwarded-${destinationId}-${randomUUID()}.txt`;
  const adminFiles = admin.storage.from('chat-media');
  const bobFiles = bob.client.storage.from('chat-media');
  const recipientFiles = outsider.client.storage.from('chat-media');
  const options = { contentType: 'text/plain' };
  try {
    result(await alice.client.storage.from('chat-media').upload(sourcePath, 'Original file', options));
    const source = result(await alice.client.from('messages').insert({
      chat_id: sourceChat, sender_id: alice.id, content: 'Forward me', file_url: sourcePath, file_type: 'document',
    }).select('id').single());
    assert.ok((await bobFiles.upload(copyPath, 'Forged copy', options)).error);
    result(await adminFiles.copy(sourcePath, copyPath));
    assert.ok((await bobFiles.download(copyPath)).error);
    assert.ok((await recipientFiles.createSignedUrl(copyPath, 60)).error);
    assert.deepEqual(result(await recipientFiles.list(`${bob.id}/chats/${destinationChat}`)), []);

    const spoofed = await bob.client.from('messages').insert({ chat_id: destinationChat, sender_id: bob.id, content: 'spoof', forwarded: true });
    assert.equal(spoofed.error?.code, '42501');
    const parameters = {
      actor: bob.id, source_chat: sourceChat, source_message: source.id, destination_chat: destinationChat,
      forwarded_message: destinationId, expected_edit: null, attachment_copy: copyPath,
    };
    assert.equal((await bob.client.rpc('forward_chat_message', parameters)).error?.code, '42501');
    assert.equal(result(await admin.rpc('forward_chat_message', { ...parameters, attachment_copy: sourcePath })), null);
    assert.deepEqual(result(await admin.rpc('forward_chat_message', parameters)), { id: destinationId, path: copyPath });
    const blob = result(await recipientFiles.download(copyPath));
    assert.equal(await blob.text(), 'Original file');
    assert.ok((await bobFiles.update(copyPath, 'Modified file', options)).error);
    assert.ok((await recipientFiles.download(sourcePath)).error);
    assert.ok((await alice.client.storage.from('chat-media').download(copyPath)).error);
  } finally {
    await adminFiles.remove([sourcePath, copyPath]);
  }
});

test('Unsend serializes shared attachment retirement and reports a redacted Realtime update', async () => {
  const chatId = result(await alice.client.rpc('create_group_chat', {
    group_title: 'Unsend fixtures', member_ids: [bob.id, outsider.id],
  }));
  const path = `${alice.id}/chats/${chatId}/shared-file.txt`;
  const files = alice.client.storage.from('chat-media');
  const recipients = bob.client.storage.from('chat-media');
  const options = { contentType: 'text/plain' };
  let channel;
  try {
    result(await files.upload(path, 'Shared file', options));
    const attached = await alice.client.from('messages').insert(['First message', 'Second message'].map((content) => ({
      chat_id: chatId, sender_id: alice.id, content, file_url: path, file_type: 'document',
    }))).select('id');
    const [first, second] = result(attached);
    const params = { actor: alice.id, target_chat: chatId, target_message: first.id };
    assert.equal((await alice.client.rpc('unsend_chat_message', params)).error?.code, '42501');
    assert.equal((await alice.client.from('messages').insert({
      chat_id: chatId, sender_id: alice.id, unsent_at: new Date().toISOString(),
    })).error?.code, '42501');

    const { session } = result(await bob.client.auth.getSession());
    await bob.client.realtime.setAuth(session.access_token);
    let ready, update;
    const changesReady = new Promise((resolve) => { ready = resolve; });
    const changed = new Promise((resolve) => { update = resolve; });
    channel = bob.client.channel(`unsend-${chatId}`)
      .on('system', {}, ({ extension, status }) => { if (extension === 'postgres_changes') ready(status); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
        ({ new: message }) => { if (message.id === first.id) update(message); })
      .subscribe((status) => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') ready(status); });
    const deadline = new Promise((resolve) => AbortSignal.timeout(12_000).addEventListener('abort', () => resolve(null)));
    assert.equal(await Promise.race([changesReady, deadline]), 'ok');

    assert.deepEqual(result(await admin.rpc('unsend_chat_message', params)), { id: first.id, path: null });
    const event = await Promise.race([changed, deadline]);
    assert.ok(event?.unsent_at);
    assert.equal(event.content, '');
    assert.equal(event.file_url, null);
    assert.equal(await result(await recipients.download(path)).text(), 'Shared file');

    const last = { ...params, target_message: second.id };
    const [removed, retry] = await Promise.all([admin.rpc('unsend_chat_message', last), admin.rpc('unsend_chat_message', last)]);
    assert.deepEqual(result(removed), { id: second.id, path });
    assert.deepEqual(result(retry), { id: second.id, path });
    assert.ok((await recipients.createSignedUrl(path, 60)).error);
    assert.ok((await files.update(path, 'Replacement', options)).error);
    assert.equal((await alice.client.from('messages').insert({
      chat_id: chatId, sender_id: alice.id, content: 'Reused', file_url: path, file_type: 'document',
    })).error?.code, '42501');
    const retired = await alice.client.from('retired_chat_attachments').select('file_path');
    assert.equal(retired.error?.code, '42501');
  } finally {
    if (channel) await bob.client.removeChannel(channel);
    await admin.storage.from('chat-media').remove([path]);
  }
});

test('group admins manage membership and a removed member receives a private revocation', async () => {
  const chatId = result(await alice.client.rpc('create_group_chat', {
    group_title: 'Managed group', member_ids: [bob.id, outsider.id],
  }));
  const manage = (user, action, target_member = null, new_title = null) => user.client.rpc('manage_group_chat', {
    target_chat: chatId, action, target_member, new_title,
  });
  const getGroup = (client) => client.from('chats').select('title,participants,group_admin_ids,chat_type').eq('id', chatId).maybeSingle();
  const path = `${alice.id}/chats/${chatId}/management-test.txt`;
  const sourceFiles = alice.client.storage.from('chat-media');
  const addedFiles = mallory.client.storage.from('chat-media');
  let channel;
  try {
    assert.deepEqual(result(await getGroup(bob.client)).group_admin_ids, [alice.id]);
    assert.equal((await manage(mallory, 'leave')).error?.code, '42501');
    for (const action of ['rename', 'add', 'remove', 'promote', 'demote']) {
      assert.equal((await manage(bob, action, outsider.id, 'Unauthorised')).error?.code, '42501');
    }
    assert.equal((await alice.client.from('chats').update({ group_admin_ids: [bob.id] }).eq('id', chatId)).error?.code, '42501');
    assert.equal((await manage(alice, 'demote', alice.id)).error?.code, '22023');
    assert.equal((await manage(alice, 'rename', null, '   ')).error?.code, '22023');
    result(await manage(alice, 'rename', null, '  Renamed group  '));
    assert.equal(result(await getGroup(outsider.client)).title, 'Renamed group');

    result(await sourceFiles.upload(path, 'Earlier group attachment', { contentType: 'text/plain' }));
    result(await alice.client.from('messages').insert({
      chat_id: chatId, sender_id: alice.id, content: 'Earlier group message', file_url: path, file_type: 'document',
    }));
    assert.ok((await addedFiles.createSignedUrl(path, 60)).error);

    result(await mallory.client.from('user_blocks').insert({ blocker_id: mallory.id, blocked_id: bob.id }));
    assert.equal((await manage(alice, 'add', mallory.id)).error?.code, '42501');
    result(await mallory.client.from('user_blocks').delete().eq('blocker_id', mallory.id).eq('blocked_id', bob.id));
    result(await manage(alice, 'add', mallory.id));
    result(await manage(alice, 'add', mallory.id));
    assert.equal(result(await getGroup(mallory.client)).participants.length, 4);
    assert.deepEqual(result(await mallory.client.from('messages').select('content').eq('chat_id', chatId)), [{ content: 'Earlier group message' }]);
    assert.equal(await result(await addedFiles.download(path)).text(), 'Earlier group attachment');
    assert.deepEqual(result(await alice.client.from('group_membership_changes').select('active').eq('chat_id', chatId)), []);
    assert.equal((await mallory.client.from('group_membership_changes').update({ active: false }).eq('chat_id', chatId)).error?.code, '42501');

    result(await manage(alice, 'promote', bob.id));
    assert.equal((await manage(alice, 'remove', bob.id)).error?.code, '22023');
    const { session } = result(await mallory.client.auth.getSession());
    await mallory.client.realtime.setAuth(session.access_token);
    let setReady, setEvent;
    const ready = new Promise((resolve) => { setReady = resolve; });
    const removed = new Promise((resolve) => { setEvent = resolve; });
    const deadline = new Promise((resolve) => AbortSignal.timeout(12_000).addEventListener('abort', () => resolve(null)));
    channel = mallory.client.channel(`group-removal-${chatId}`)
      .on('system', {}, ({ extension, status }) => { if (extension === 'postgres_changes') setReady(status); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'group_membership_changes', filter: `chat_id=eq.${chatId}` },
        ({ new: membership }) => { if (membership.active === false) setEvent(membership); })
      .subscribe((status) => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setReady(status); });
    assert.equal(await Promise.race([ready, deadline]), 'ok');
    result(await manage(bob, 'remove', mallory.id));
    assert.deepEqual(await Promise.race([removed, deadline]), { chat_id: chatId, user_id: mallory.id, active: false });
    assert.equal(result(await getGroup(mallory.client)), null);
    assert.deepEqual(result(await mallory.client.from('messages').select('id').eq('chat_id', chatId)), []);
    assert.ok((await addedFiles.createSignedUrl(path, 60)).error);
    assert.equal((await mallory.client.from('messages').insert({ chat_id: chatId, sender_id: mallory.id, content: 'No access' })).error?.code, '42501');

    result(await manage(bob, 'demote', alice.id));
    assert.equal((await manage(alice, 'rename', null, 'No access')).error?.code, '42501');
    result(await manage(alice, 'leave'));
    assert.equal(result(await getGroup(alice.client)), null);
    assert.equal(result(await getGroup(bob.client)).participants.length, 2);
    result(await manage(bob, 'leave'));
    assert.deepEqual(result(await getGroup(outsider.client)), {
      title: 'Renamed group', participants: [outsider.id], group_admin_ids: [outsider.id], chat_type: 'group',
    });
    result(await manage(outsider, 'leave'));
    assert.equal(result(await getGroup(outsider.client)), null);
    assert.deepEqual(result(await getGroup(admin)).participants, []);
  } finally {
    if (channel) await mallory.client.removeChannel(channel);
    await admin.storage.from('chat-media').remove([path]);
  }
});

test('group photos deny direct writes and follow current membership', async () => {
  const chatId = result(await alice.client.rpc('create_group_chat', {
    group_title: 'Photo permissions', member_ids: [bob.id, outsider.id],
  }));
  const payload = { target_chat: chatId, actor: alice.id, photo_base64: 'AA==' };
  assert.equal((await alice.client.rpc('set_group_chat_photo', payload)).error?.code, '42501');
  assert.equal((await alice.client.from('group_chat_photos').insert({ chat_id: chatId, version: randomUUID(), webp_base64: 'AA==' })).error?.code, '42501');
  assert.equal((await alice.client.from('chats').update({ group_photo_version: randomUUID() }).eq('id', chatId)).error?.code, '42501');
  assert.equal(result(await admin.rpc('set_group_chat_photo', { ...payload, actor: bob.id })), false);
  assert.equal(result(await admin.rpc('set_group_chat_photo', payload)), true);
  const photo = result(await bob.client.from('group_chat_photos').select('version,webp_base64').eq('chat_id', chatId).single());
  assert.equal(photo.webp_base64, payload.photo_base64);
  assert.equal(result(await bob.client.from('chats').select('group_photo_version').eq('id', chatId).single()).group_photo_version, photo.version);
  assert.deepEqual(result(await mallory.client.from('group_chat_photos').select('version').eq('chat_id', chatId)), []);
  result(await alice.client.rpc('manage_group_chat', { target_chat: chatId, action: 'remove', target_member: bob.id }));
  assert.deepEqual(result(await bob.client.from('group_chat_photos').select('version').eq('chat_id', chatId)), []);
  assert.equal(result(await admin.rpc('set_group_chat_photo', { ...payload, photo_base64: null })), true);
  assert.deepEqual(result(await outsider.client.from('group_chat_photos').select('version').eq('chat_id', chatId)), []);
});

test('muted in-app alerts suppress future events without dropping activity or other recipients', async () => {
  const [recipient, actor, other] = await Promise.all(['alert_owner', 'alert_actor', 'alert_peer'].map(register));
  const muted = recipient.client.from('muted_notification_types');
  const alerts = (client, id) => client.from('notifications').select('type').eq('user_id', id).eq('actor_id', actor.id);
  const post = result(await admin.from('posts').insert({ user_id: recipient.id, caption: 'Alert choices fixture' }).select('id').single());
  const group = result(await recipient.client.rpc('create_group_chat', { group_title: 'Alert choices', member_ids: [actor.id, other.id] }));
  const comment = (body) => actor.client.from('post_comments').insert({ user_id: actor.id, post_id: post.id, body });

  try {
    result(await comment('Earlier comment'));
    const disabled = ['like', 'comment', 'follow', 'message'];
    result(await muted.insert(disabled.map((event_type) => ({ user_id: recipient.id, event_type }))));
    result(await muted.upsert({ user_id: recipient.id, event_type: 'like' }, { onConflict: 'user_id,event_type', ignoreDuplicates: true }));
    assert.equal((await muted.insert({ user_id: recipient.id, event_type: 'invalid' })).error?.code, '23514');
    assert.deepEqual(result(await actor.client.from('muted_notification_types').select('event_type').eq('user_id', recipient.id)), []);
    assert.equal((await actor.client.from('muted_notification_types').insert({ user_id: recipient.id, event_type: 'like' })).error?.code, '42501');
    assert.deepEqual(result(await actor.client.from('muted_notification_types').delete().eq('user_id', recipient.id).select()), []);
    assert.equal(result(await muted.select('event_type')).length, 4);

    result(await actor.client.from('post_likes').insert({ user_id: actor.id, post_id: post.id }));
    result(await comment('Muted comment'));
    result(await actor.client.from('follows').insert({ follower_id: actor.id, following_id: recipient.id }));
    result(await actor.client.from('messages').insert({ chat_id: group, sender_id: actor.id, content: 'Muted message alert' }));
    assert.deepEqual(result(await alerts(recipient.client, recipient.id)), [{ type: 'comment' }]);
    assert.deepEqual(result(await alerts(other.client, other.id)), [{ type: 'message' }]);
    assert.deepEqual(result(await recipient.client.from('messages').select('content').eq('chat_id', group)), [{ content: 'Muted message alert' }]);

    result(await muted.delete().eq('user_id', recipient.id).eq('event_type', 'comment'));
    result(await comment('Enabled again'));
    assert.deepEqual(result(await alerts(recipient.client, recipient.id)), [{ type: 'comment' }, { type: 'comment' }]);
  } finally {
    await admin.from('chats').delete().eq('id', group);
    await Promise.all([recipient, actor, other].map(({ id }) => admin.auth.admin.deleteUser(id)));
  }
});

test('push queues are private, avoid muted events, and allow only one active claim', async () => {
  const [recipient, actor] = await Promise.all(['push_owner', 'push_actor'].map(register));
  const endpoint = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`;
  const subscribe = { actor: recipient.id, target: endpoint, public_key: 'fixture', secret: 'fixture' };
  const chat = result(await recipient.client.rpc('get_or_create_direct_chat', { other_id: actor.id }));
  const send = (content) => actor.client.from('messages').insert({ chat_id: chat, sender_id: actor.id, content });
  const pending = () => admin.from('web_push_jobs').select('id').eq('notification_id', notification);
  let notification;
  try {
    assert.equal((await recipient.client.rpc('save_web_push_subscription', subscribe)).error?.code, '42501');
    result(await admin.from('web_push_dispatch').upsert({ id: true, callback_url: 'http://127.0.0.1:1/fixture' }));
    assert.equal(result(await admin.rpc('save_web_push_subscription', subscribe)), true);
    assert.equal((await recipient.client.from('web_push_subscriptions').select('endpoint')).error?.code, '42501');
    result(await send('Push enabled'));
    notification = result(await recipient.client.from('notifications').select('id').eq('chat_id', chat).single()).id;
    const [job] = result(await pending());
    assert.ok(job?.id);
    assert.equal((await recipient.client.rpc('claim_web_push_job', { target: job.id })).error?.code, '42501');
    assert.deepEqual(result(await admin.rpc('claim_web_push_job', { target: job.id })), [{
      user_id: recipient.id, endpoint, p256dh: 'fixture', auth_key: 'fixture',
    }]);
    assert.equal(result(await admin.rpc('claim_web_push_job', { target: job.id })), null);

    result(await admin.from('web_push_jobs').update({ lease_until: '2000-01-01T00:00:00Z' }).eq('id', job.id));
    result(await recipient.client.from('muted_notification_types').insert({ user_id: recipient.id, event_type: 'message' }));
    assert.deepEqual(result(await admin.rpc('claim_web_push_job', { target: job.id })), []);
    result(await send('Push muted'));
    assert.equal(result(await recipient.client.from('notifications').select('id').eq('chat_id', chat)).length, 1);
  } finally {
    await admin.from('web_push_dispatch').delete().eq('id', true);
    await admin.from('chats').delete().eq('id', chat);
    await Promise.all([recipient, actor].map(({ id }) => admin.auth.admin.deleteUser(id)));
  }
});
