import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';

const url = new URL(process.env.API_URL ?? 'http://127.0.0.1:54321');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname), 'Use a disposable local Supabase project');
const key = process.env.PUBLISHABLE_KEY || process.env.ANON_KEY;
assert.ok(key, 'Supply the local Supabase PUBLISHABLE_KEY or ANON_KEY');
const clients = [];
const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
let alice;
let bob;
let outsider;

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
  [alice, bob, outsider] = await Promise.all(['alice', 'bob', 'guest'].map(register));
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
  assert.equal(ownProfile.default_story_visibility, 'private');
  assert.equal(ownProfile.show_unread_badges, true);
  assert.equal(ownProfile.reduce_motion, false);
  result(await alice.client.from('profiles').update({
    default_story_visibility: 'public', show_unread_badges: false, reduce_motion: true,
  }).eq('id', alice.id));
  const [preferences] = result(await alice.client.rpc('get_my_profile'));
  assert.equal(preferences.default_story_visibility, 'public');
  assert.equal(preferences.show_unread_badges, false);
  assert.equal(preferences.reduce_motion, true);
  assert.ok((await bob.client.from('profiles').select('default_story_visibility').eq('id', alice.id)).error);
  result(await alice.client.auth.resetPasswordForEmail(alice.email));
});

test('posts, follows, likes, comments and notifications', async () => {
  const post = result(await alice.client.from('posts').insert({
    user_id: alice.id, caption: 'Integration test post',
  }).select('id').single());
  result(await bob.client.from('follows').insert({ follower_id: bob.id, following_id: alice.id }));
  result(await bob.client.from('post_likes').insert({ user_id: bob.id, post_id: post.id }));
  result(await bob.client.from('post_comments').insert({ user_id: bob.id, post_id: post.id, body: 'Hello' }));
  const likes = result(await alice.client.from('post_likes')
    .select('user_id,profile:profiles!post_likes_user_id_fkey(username)')
    .eq('post_id', post.id));
  assert.deepEqual(likes, [{ user_id: bob.id, profile: { username: bob.username } }]);
  const comments = result(await alice.client.from('post_comments')
    .select('body,author:profiles!post_comments_user_id_fkey(username)')
    .eq('post_id', post.id));
  assert.deepEqual(comments, [{ body: 'Hello', author: { username: bob.username } }]);
  const notifications = result(await alice.client.from('notifications').select('id,type,post_id,read_at').eq('actor_id', bob.id));
  assert.deepEqual(notifications.map(({ type }) => type).sort(), ['comment', 'follow', 'like']);
  assert.ok(notifications.filter(({ type }) => type !== 'follow').every(({ post_id }) => post_id === post.id));
  assert.deepEqual(result(await outsider.client.from('notifications').select('id').eq('user_id', alice.id)), []);

  assert.ok(notifications.every(({ read_at }) => read_at === null));
  const summary = () => alice.client.rpc('get_unread_activity').single();
  assert.equal(result(await summary()).has_notifications, true);
  const readAt = new Date().toISOString();
  result(await outsider.client.from('notifications').update({ read_at: readAt }).eq('id', notifications[0].id));
  assert.equal(result(await alice.client.from('notifications').select('read_at').eq('id', notifications[0].id).single()).read_at, null);
  assert.ok((await alice.client.from('notifications').update({ content: 'Changed' }).eq('id', notifications[0].id)).error);
  result(await alice.client.from('notifications').update({ read_at: readAt }).eq('user_id', alice.id));
  assert.equal(result(await summary()).has_notifications, false);

  result(await alice.client.from('posts').delete().eq('id', post.id));
  assert.deepEqual(result(await bob.client.from('posts').select('id').eq('id', post.id)), []);
});

test('story audiences protect photos and videos and require mutual follows for private media', async () => {
  const bucket = alice.client.storage.from('story-media');
  const fixtures = [
    { type: 'image', mime: 'image/png', path: 'public/icons/icon-192.png', visibility: 'private' },
    { type: 'video', mime: 'video/mp4', path: 'public/assets/video/hero-video.mp4', visibility: 'public' },
  ];
  // Bob follows Alice after the social notification test. Alice does not follow Bob yet.
  for (const fixture of fixtures) {
    const bytes = await readFile(fixture.path);
    const path = `${alice.id}/stories/${fixture.path.split('/').pop()}`;
    result(await bucket.upload(path, bytes, { contentType: fixture.mime }));
    const row = { user_id: alice.id, file_url: path, file_type: fixture.type };
    const published = result(await alice.client.from('stories').insert(fixture.visibility === 'private'
      ? row : { ...row, visibility: 'public' }).select('id,visibility').single());
    assert.equal(published.visibility, fixture.visibility);

    const lookup = (viewer) => viewer.client.from('stories').select('id').eq('id', published.id);
    const download = (viewer) => viewer.client.storage.from('story-media').download(path);
    if (fixture.visibility === 'private') {
      for (const viewer of [bob, outsider]) {
        assert.deepEqual(result(await lookup(viewer)), []);
        assert.ok((await download(viewer)).error);
      }
      result(await alice.client.from('follows').insert({ follower_id: alice.id, following_id: bob.id }));
      assert.deepEqual(result(await lookup(bob)), [{ id: published.id }]);
      assert.ok(Buffer.from(await result(await download(bob)).arrayBuffer()).equals(bytes));

      result(await alice.client.from('follows').delete().eq('following_id', bob.id));
      assert.deepEqual(result(await lookup(bob)), []);
      assert.ok((await download(bob)).error);
    } else {
      assert.deepEqual(result(await lookup(outsider)), [{ id: published.id }]);
      assert.ok(Buffer.from(await result(await download(outsider)).arrayBuffer()).equals(bytes));
    }

    const { data: { publicUrl } } = bucket.getPublicUrl(path);
    const anonymous = await fetch(publicUrl, { signal: AbortSignal.timeout(10_000) });
    assert.ok(!anonymous.ok);
    await anonymous.body?.cancel();
  }
});

test('reading one conversation clears only its message badge', async () => {
  const chats = result(await alice.client.from('chats').insert([
    { participants: [alice.id, bob.id] }, { participants: [alice.id, bob.id] },
  ]).select('id'));
  const [first, second] = chats;
  const messages = result(await alice.client.from('messages').insert(chats.map(({ id }) => ({
    chat_id: id, sender_id: alice.id, content: 'Unread test',
  }))).select('chat_id,created_at'));
  const unreadChats = async () => result(await bob.client.rpc('get_unread_activity').single()).chat_ids;
  const initiallyUnread = await unreadChats();
  assert.ok(initiallyUnread.includes(first.id) && initiallyUnread.includes(second.id));
  result(await bob.client.from('notifications').update({ read_at: new Date().toISOString() })
    .eq('chat_id', first.id).eq('type', 'message')
    .lte('created_at', messages.find(({ chat_id }) => chat_id === first.id).created_at));
  const remaining = await unreadChats();
  assert.ok(!remaining.includes(first.id) && remaining.includes(second.id));
});

test('private chat membership, realtime message, and chat media', async () => {
  const chat = result(await alice.client.from('chats').insert({
    participants: [alice.id, bob.id],
  }).select('id').single());
  const invalidChat = await alice.client.from('chats').insert({ participants: [alice.id, alice.id] });
  assert.ok(invalidChat.error);
  assert.deepEqual(result(await outsider.client.from('chats').select('id').eq('id', chat.id)), []);

  const { session } = result(await bob.client.auth.getSession());
  await bob.client.realtime.setAuth(session.access_token);
  let signalSubscribed;
  let signalMessage;
  const subscribed = new Promise((resolve) => { signalSubscribed = resolve; });
  const messageReceived = new Promise((resolve) => { signalMessage = resolve; });
  const channel = bob.client.channel(`chat-${chat.id}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chat.id}`,
    }, ({ new: message }) => signalMessage(message))
    .subscribe((status) => {
      if (status !== 'CLOSED') signalSubscribed(status);
    });
  const status = await Promise.race([subscribed, new Promise((resolve) => {
    AbortSignal.timeout(12_000).addEventListener('abort', () => resolve('TIMED_OUT'));
  })]);
  assert.equal(status, 'SUBSCRIBED');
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
