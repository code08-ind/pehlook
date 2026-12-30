import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './app.js';
import { readConfig } from './config.js';

const allowed = 'http://localhost:3000';
let app: NestExpressApplication;
let base: string;

before(async () => {
  app = await createApp({ WEB_ORIGINS: [allowed] }, { quiet: true });
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});
after(() => app.close());

test('health answers with a request ID', async () => {
  const res = await fetch(`${base}/v1/health`);
  assert.equal(res.status, 200);
  assert.equal(((await res.json()) as { status: string }).status, 'ok');
  assert.match(res.headers.get('x-request-id') ?? '', /^[0-9a-f-]{36}$/);
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('errors use problem+json in the reader’s language', async () => {
  const res = await fetch(`${base}/v1/nothing`, { headers: { 'Accept-Language': 'hi-IN' } });
  assert.equal(res.status, 404);
  assert.match(res.headers.get('content-type') ?? '', /^application\/problem\+json/);
  const body = (await res.json()) as Record<string, unknown>;
  assert.equal(body['code'], 'NOT_FOUND');
  assert.equal(body['title'], 'यह हमें नहीं मिला');
  assert.equal(body['requestId'], res.headers.get('x-request-id'));
});

test('broken JSON is a 400, not a server error', async () => {
  const res = await fetch(`${base}/v1/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(res.status, 400);
  assert.equal(((await res.json()) as { code: string }).code, 'INVALID_REQUEST');
});

test('only listed websites may call from a browser', async () => {
  const from = (origin: string) => fetch(`${base}/v1/health`, { headers: { Origin: origin } });
  assert.equal((await from(allowed)).headers.get('access-control-allow-origin'), allowed);
  assert.equal(
    (await from('https://other.example')).headers.get('access-control-allow-origin'),
    null,
  );
});

test('wrong settings stop the program', () => {
  assert.throws(() => readConfig({ PORT: 'abc' }));
  assert.deepEqual(readConfig({ WEB_ORIGINS: ' a, b,' }), { PORT: 4000, WEB_ORIGINS: ['a', 'b'] });
});
