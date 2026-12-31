// The real function, as docs/06-Backend-Design.md section 10 asks: integration, contract and
// no sign-in. It is in the app folder so that it runs once.
import { expect, test } from '@playwright/test';

const HEALTH = 'http://127.0.0.1:58321/functions/v1/health';
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test('health answers without a sign-in, in the shape the apps expect', async ({ request }) => {
  const res = await request.get(HEALTH);
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { status: string; time: string };
  expect(Object.keys(body).sort()).toEqual(['status', 'time']);
  expect(body.status).toBe('ok');
  expect(new Date(body.time).toISOString()).toBe(body.time);
  expect(Math.abs(Date.parse(body.time) - Date.now())).toBeLessThan(60_000);
  expect(res.headers()['x-request-id']).toMatch(ID);
  expect(res.headers()['cache-control']).toBe('no-store');
});

test('a website on another address may ask, with the headers the apps send', async ({
  request,
}) => {
  const res = await request.fetch(HEALTH, {
    method: 'OPTIONS',
    headers: {
      origin: 'https://example.com',
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'apikey, authorization',
    },
  });
  expect(res.ok()).toBe(true);
  expect(res.headers()['access-control-allow-origin']).toBe('*');
  expect(res.headers()['access-control-allow-headers']).toContain('apikey');
  expect(res.headers()['access-control-allow-headers']).toContain('authorization');
});

for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
  test(`health refuses ${method} with a problem`, async ({ request }) => {
    const res = await request.fetch(HEALTH, { method });
    expect(res.status()).toBe(405);
    expect(res.headers()['content-type']).toContain('application/problem+json');
    const body = (await res.json()) as { code: string; requestId: string };
    expect(body.code).toBe('WRONG_METHOD');
    expect(body.requestId).toBe(res.headers()['x-request-id']);
  });
}

test('a function that does not exist is not found', async ({ request }) => {
  const res = await request.get(HEALTH.replace('health', 'no-such-function'));
  expect(res.status()).toBe(404);
});
