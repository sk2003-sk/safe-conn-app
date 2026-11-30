import assert from 'node:assert/strict';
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
  social: ['/posts', '/explore', '/stories', '/profile/smoke-user', '/p/00000000-0000-4000-8000-000000000001'],
  messaging: ['/chat', '/chat/00000000-0000-4000-8000-000000000001', '/notifications'],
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

test('unknown routes return 404', async () => {
  const response = await fetch(origin + '/smoke-missing-route', { signal: AbortSignal.timeout(10_000) });
  assert.equal(response.status, 404);
  await response.body.cancel();
});

test('manifest points to available app icons', async () => {
  const response = await fetch(origin + '/manifest.webmanifest', { signal: AbortSignal.timeout(10_000) });
  assert.equal(response.status, 200);
  const manifest = await response.json();
  assert.equal(manifest.start_url, '/posts');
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
