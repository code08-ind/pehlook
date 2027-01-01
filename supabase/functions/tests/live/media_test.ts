import { assert, assertEquals, assertNotEquals } from '@std/assert';
import { AwsClient } from 'aws4fetch';
import { clean } from '../../_shared/media/clean.ts';
import { anAdult, asService, call, local, signIn, type SignedIn } from './local.ts';

const PHOTO = Deno.readFileSync(new URL('../photos/phone.jpg', import.meta.url));
const FILES = `${local('STORAGE_S3_URL')}/photos`;

const media = (
  method: string,
  { token }: Pick<SignedIn, 'token'>,
  path = '',
  body?: unknown,
  key: string | null = crypto.randomUUID(),
) =>
  call(method, `/functions/v1/media${path}`, {
    token,
    body,
    ...(key && { headers: { 'idempotency-key': key } }),
  });
const ask = (person: SignedIn, kind = 'product', file: Uint8Array = PHOTO, key?: string) =>
  media('POST', person, '', { kind, mimeType: 'image/jpeg', byteSize: file.length }, key);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const send = async ({ upload }: any, file: Uint8Array<ArrayBuffer> = PHOTO) => {
  const res = await fetch(upload.url, {
    method: upload.method,
    headers: upload.headers,
    body: file,
  });
  await res.body?.cancel();
  return res.status;
};
const open = async (url: string) => {
  const res = await fetch(url);
  return { status: res.status, bytes: new Uint8Array(await res.arrayBuffer()) };
};
async function uploaded(person: SignedIn, kind?: string) {
  const { body } = await ask(person, kind);
  assertEquals(await send(body), 200);
  const done = await media('POST', person, `/${body.id}/complete`);
  assertEquals(done.status, 200);
  return done.body;
}
const agree = async ({ token }: SignedIn) => {
  const path = '/functions/v1/me/consents';
  const { policyVersion } = (await call('GET', path, { token })).body;
  await call('PUT', `${path}/preview_processing`, { token, body: { policyVersion } });
};

/** Looks into the storage with its own key, as nobody outside can. */
const storage = new AwsClient({
  accessKeyId: local('S3_PROTOCOL_ACCESS_KEY_ID'),
  secretAccessKey: local('S3_PROTOCOL_ACCESS_KEY_SECRET'),
  service: 's3',
  region: 'auto',
});
const exists = async (key: string) => {
  const res = await storage.fetch(`${FILES}/${key}`);
  await res.body?.cancel();
  return res.ok;
};
const keyOf = async (id: string) =>
  (await asService('GET', `media_assets?id=eq.${id}&select=storage_key`)).body[0].storage_key;

Deno.test('a photo is saved without its location, and the one that came is gone', async () => {
  const person = await anAdult();
  const asked = await ask(person);
  assertEquals([asked.status, asked.body.status], [201, 'pending']);
  assertEquals(await send(asked.body), 200);
  const { body } = await media('POST', person, `/${asked.body.id}/complete`);
  assertEquals([body.status, body.widthPx, body.heightPx], ['ready', 64, 96]);

  const { status, bytes } = await open(body.view.url);
  assertEquals(status, 200);
  assertEquals(bytes, clean(PHOTO)!.bytes);
  assert(!new TextDecoder('latin1').decode(bytes).includes('Secret'));
  assertEquals(await exists(`new/${body.id}`), false);

  const again = await media('POST', person, `/${body.id}/complete`);
  assertEquals([again.status, again.body.status], [200, 'ready'], 'finishing twice is fine');
  assertEquals((await media('GET', person, `/${body.id}`)).body.kind, 'product');
});

Deno.test(
  'a view link works for 5 minutes, and cannot be made longer or opened without',
  async () => {
    const person = await anAdult();
    const { id, view } = await uploaded(person);
    const url = new URL(view.url);
    assertEquals(url.searchParams.get('X-Amz-Expires'), '300');
    const left = Date.parse(view.expiresAt) - Date.now();
    assert(left > 280_000 && left <= 300_000);

    const longer = new URL(url);
    longer.searchParams.set('X-Amz-Expires', '9000');
    assertEquals((await open(longer.href)).status, 403);
    assertEquals((await open(url.origin + url.pathname)).status, 403);
    const plain = `/storage/v1/object/photos/${await keyOf(id)}`;
    assertNotEquals((await call('GET', plain, { token: person.token })).status, 200);

    // The same link as it was signed a moment more, and a moment less, than 5 minutes ago.
    const signedAgo = async (seconds: number) => {
      const old = new URL(url.origin + url.pathname);
      old.searchParams.set('X-Amz-Expires', '300');
      const datetime = new Date(Date.now() - seconds * 1000)
        .toISOString()
        .replace(/[:-]|\.\d+/g, '');
      return (await storage.sign(old, { aws: { signQuery: true, datetime } })).url;
    };
    assertEquals((await open(await signedAgo(280))).status, 200);
    assertNotEquals((await open(await signedAgo(301))).status, 200);
  },
);

Deno.test('an upload link takes only the size and type that was asked for', async () => {
  const person = await anAdult();
  const { body } = await ask(person);
  const larger = new Uint8Array(PHOTO.length + 1);
  assertEquals(await send(body, larger), 403);
  const html = { ...body.upload, headers: { 'Content-Type': 'text/html' } };
  assertEquals(await send({ upload: html }), 403);
  assertEquals((await open(body.upload.url)).status, 403, 'and does not show the photo');
  const early = await media('POST', person, `/${body.id}/complete`);
  assertEquals(early.body.code, 'WRONG_STATE', 'nothing has arrived');
  assertEquals((await media('GET', person, `/${body.id}`)).body.view, null);
});

Deno.test('nobody reaches the photo of another person', async () => {
  const [asha, ravi] = await Promise.all([anAdult(), anAdult()]);
  const ready = await uploaded(asha);
  const waiting = (await ask(asha)).body;
  await send(waiting);
  for (const { id } of [ready, waiting, { id: crypto.randomUUID() }, { id: 'x' }]) {
    for (const [method, path] of [
      ['GET', ''],
      ['DELETE', ''],
      ['POST', '/complete'],
    ] as const) {
      const { status, body } = await media(method, ravi, `/${id}${path}`);
      assertEquals([status, body.code], [404, 'NOT_FOUND'], `${method} ${path}`);
    }
  }
  assertEquals((await media('GET', asha, `/${ready.id}`)).body.status, 'ready');
});

Deno.test('only a signed-in adult may send photos', async () => {
  const child = await signIn();
  const id = crypto.randomUUID();
  for (const [method, path] of [
    ['POST', ''],
    ['GET', `/${id}`],
    ['DELETE', `/${id}`],
    ['POST', `/${id}/complete`],
  ] as const) {
    assertEquals((await media(method, child, path)).body.code, 'ADULTS_ONLY');
    assertEquals((await media(method, { token: '' }, path)).body.code, 'SIGN_IN_REQUIRED');
  }
});

Deno.test('a photo of a person needs consent, at the start and at the end', async () => {
  const person = await anAdult();
  assertEquals((await ask(person, 'person')).body.code, 'CONSENT_REQUIRED');
  await agree(person);
  const { body } = await ask(person, 'person');
  await send(body);
  await call('DELETE', '/functions/v1/me/consents/preview_processing', { token: person.token });
  const late = await media('POST', person, `/${body.id}/complete`);
  assertEquals(late.body.code, 'CONSENT_REQUIRED');
  assertEquals((await media('GET', person, `/${body.id}`)).body.view, null);
});

Deno.test('a file that is not a photo is refused and deleted', async () => {
  const person = await anAdult();
  const page = new TextEncoder().encode('<script>alert(1)</script>');
  const { body } = await ask(person, 'product', page);
  assertEquals(await send(body, page), 200);
  for (let i = 0; i < 2; i++) {
    const done = await media('POST', person, `/${body.id}/complete`);
    assertEquals([done.status, done.body.code], [422, 'PHOTO_UNREADABLE']);
  }
  assertEquals(await exists(`new/${body.id}`), false);
  assertEquals((await media('GET', person, `/${body.id}`)).body.status, 'rejected');
});

Deno.test('a deleted photo is gone, its links too, and deleting twice is fine', async () => {
  const person = await anAdult();
  const { id, view } = await uploaded(person);
  const key = await keyOf(id);
  assertEquals(await exists(key), true);
  for (let i = 0; i < 2; i++) {
    const { status, body } = await media('DELETE', person, `/${id}`);
    assertEquals([status, body], [200, { id, status: 'deleted', previewsDeleted: 0 }]);
  }
  assertEquals(await exists(key), false);
  assertEquals((await open(view.url)).status, 404);
  assertEquals((await media('GET', person, `/${id}`)).status, 404);
  assertEquals((await media('POST', person, `/${id}/complete`)).status, 404);
});

Deno.test('a photo past its end date is not shown', async () => {
  const person = await anAdult();
  const { id } = await uploaded(person);
  // Well past: Docker's clock can be a little behind this computer's.
  const past = new Date(Date.now() - 60_000).toISOString();
  await asService('PATCH', `media_assets?id=eq.${id}`, { expires_at: past });
  assertEquals((await media('GET', person, `/${id}`)).status, 404);
});

Deno.test(
  'asking again with the same key gives the same photo, and never a second one',
  async () => {
    const person = await anAdult();
    const key = crypto.randomUUID();
    const answers = await Promise.all([1, 2, 3, 4].map(() => ask(person, 'product', PHOTO, key)));
    assertEquals(new Set(answers.map(({ body }) => body.id)).size, 1);
    assertEquals((await ask(person, 'document', PHOTO, key)).body.code, 'IDEMPOTENCY_CONFLICT');
    await send(answers[0]!.body);
    const done = await Promise.all(
      [1, 2, 3, 4].map(() => media('POST', person, `/${answers[0]!.body.id}/complete`)),
    );
    assertEquals(new Set(done.map(({ status }) => status)), new Set([200]));
    assertEquals((await open(done[0]!.body.view.url)).status, 200);
    assertEquals((await ask(person, 'product', PHOTO, key)).body.code, 'WRONG_STATE');
  },
);

Deno.test('a wrong request is refused, and so are too many', async () => {
  const person = await anAdult();
  const good = { kind: 'product', mimeType: 'image/jpeg', byteSize: 10 };
  for (const body of [
    { ...good, byteSize: 15 * 1024 * 1024 + 1 },
    { ...good, byteSize: 0 },
    { ...good, mimeType: 'image/gif' },
    { ...good, kind: 'generated' },
    { ...good, more: 1 },
  ]) {
    assertEquals((await media('POST', person, '', body)).body.code, 'INVALID_REQUEST');
  }
  assertEquals((await media('POST', person, '', good, null)).body.code, 'INVALID_REQUEST');
  await asService('POST', 'rate_limits', { key: `upload:${person.id}`, used: 60 });
  const refused = await media('POST', person, '', good);
  assertEquals([refused.status, refused.body.code], [429, 'TOO_MANY_REQUESTS']);
  assert(Number(refused.headers.get('retry-after')) > 3000);
});

Deno.test('an upload link ends after 10 minutes', async () => {
  const person = await anAdult();
  const { body } = await ask(person);
  const url = new URL(body.upload.url);
  assertEquals(url.searchParams.get('X-Amz-Expires'), '600');
  const left = Date.parse(body.upload.expiresAt) - Date.now();
  assert(left > 580_000 && left <= 600_000, String(left));

  // The same link as it was signed a little less, and a little more, than 10 minutes ago.
  const signedAgo = async (seconds: number) => {
    const old = new URL(url.origin + url.pathname);
    old.searchParams.set('X-Amz-Expires', '600');
    const datetime = new Date(Date.now() - seconds * 1000).toISOString().replace(/[:-]|\.\d+/g, '');
    const signed = await storage.sign(old, {
      method: 'PUT',
      headers: body.upload.headers,
      aws: { signQuery: true, datetime },
    });
    return { ...body, upload: { ...body.upload, url: signed.url } };
  };
  assertEquals(await send(await signedAgo(570)), 200);
  assertNotEquals(await send(await signedAgo(610)), 200);
});
