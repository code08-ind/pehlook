// The exit gate of phase 3: no address lets one person see or change what is another's.
import { assert, assertEquals } from '@std/assert';
import { anAdult, asService, call, signIn, type SignedIn } from './local.ts';
import { aShopper, send, type Shopper, wish } from './people.ts';
import { aShopItem } from './shop.ts';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
const functions = new URL('../../', import.meta.url);

/** Every method of every address, read from the functions themselves, so a new one can't be missed. */
async function routes() {
  const found: string[] = [];
  for await (const { name, isDirectory } of Deno.readDir(functions)) {
    if (!isDirectory || name.startsWith('_') || name === 'tests') continue;
    const code = await Deno.readTextFile(new URL(`${name}/index.ts`, functions));
    const keys = [...code.matchAll(/'(\/[^']*)':\s*\{/g)];
    keys.forEach((key, i) => {
      const block = code.slice(key.index, keys[i + 1]?.index);
      for (const [, method] of block.matchAll(/\b(GET|POST|PUT|PATCH|DELETE):/g)) {
        found.push(`${method} ${name}${key[1] === '/' ? '' : key[1]}`);
      }
    });
  }
  return found.sort();
}

/** For anyone, and for somebody who has not declared to be an adult yet. */
const OPEN = ['GET health', 'GET tags/:code', 'POST jobs/privacy'];
const OWN_ACCOUNT = ['GET me', 'PATCH me', 'POST me/data-requests', 'GET me/data-requests/:id'];
const ADULT = [
  'GET me/consents',
  'PUT me/consents/:purpose',
  'DELETE me/consents/:purpose',
  'POST media',
  'GET media/:id',
  'DELETE media/:id',
  'POST media/:id/complete',
  'GET scans',
  'POST scans',
  'GET scans/:id',
  'DELETE scans/:id',
  'POST scans/:id/confirm',
  'POST products',
  'GET products/:id',
  'PATCH products/:id/facts',
  'GET owned-items',
  'POST owned-items',
  'PATCH owned-items/:id',
  'DELETE owned-items/:id',
  'GET previews',
  'POST previews',
  'GET previews/:id',
  'DELETE previews/:id',
  'POST previews/:id/cancel',
  'GET lists',
  'POST lists',
  'GET lists/:id',
  'PATCH lists/:id',
  'DELETE lists/:id',
  'PUT lists/:id/items/:variantId',
  'DELETE lists/:id/items/:variantId',
  'GET credits',
];

const address = (path: string) =>
  path.replace(':purpose', 'marketing').replace(/:[a-zA-Z]+/g, () => crypto.randomUUID());

Deno.test('every address is known here, so that a new one gets its own checks', async () => {
  assertEquals(await routes(), [...OPEN, ...OWN_ACCOUNT, ...ADULT].sort());
});

Deno.test('without sign-in every private address asks for it, and a child is stopped', async () => {
  const child = await signIn();
  for (const route of [...OWN_ACCOUNT, ...ADULT]) {
    const [method, path] = route.split(' ') as [Method, string];
    const url = `/functions/v1/${address(path)}`;
    for (const token of [undefined, 'not-a-token']) {
      const { status, body } = await call(method, url, { token });
      assertEquals([status, body.code], [401, 'SIGN_IN_REQUIRED'], route);
    }
    if (!ADULT.includes(route)) continue;
    const { status, body } = await call(method, url, { token: child.token });
    assertEquals([status, body.code], [403, 'ADULTS_ONLY'], route);
  }
});

/** So that the jobs of later tests do not find a queue of exports that nobody waits for. */
const forgetRequests = (...people: { id: string }[]) =>
  asService('PATCH', `data_requests?status=eq.open&user_id=in.(${people.map((p) => p.id)})`, {
    status: 'failed',
  });

/** A person with one of everything, and the names of what is only theirs. */
async function withEverything() {
  const [owner, shop] = await Promise.all([aShopper(), aShopItem()]);
  const made = async (path: string, body: unknown) => {
    const answer = await send('POST', path, owner, body);
    assert(answer.status < 300, `${path}: ${JSON.stringify(answer.body)}`);
    return answer.body.id as string;
  };
  const scan = await made('scans', { method: 'qr', code: shop.tag });
  const item = (await send('POST', 'products', owner, { name: 'Private trunk', group: 'other' }))
    .body;
  const owned = await made('owned-items', { name: 'Private bed', group: 'furniture' });
  const list = await made('lists', { name: 'Private list' });
  const request = await made('me/data-requests', { kind: 'export' });
  // Rows as a worker leaves them, without a place in the queue: this test runs beside others.
  const preview = async (status: string) => {
    const id = crypto.randomUUID();
    const row = { id, user_id: owner.id, kind: 'person', status };
    const saved = await asService('POST', 'previews', {
      ...row,
      ...(status === 'failed' && { completed_at: new Date().toISOString() }),
    });
    assertEquals(saved.status, 201, JSON.stringify(saved.body));
    return id;
  };
  return {
    owner,
    shop,
    ids: {
      photo: owner.photo,
      scan,
      product: item.id as string,
      privateVariant: item.variants[0].id as string,
      owned,
      list,
      request,
      ended: await preview('failed'),
      waiting: await preview('queued'),
    },
  };
}

Deno.test('a signed-in adult can not see, change or borrow what another owns', async () => {
  const [{ owner, shop, ids }, other] = await Promise.all([withEverything(), aShopper()]);
  const own = (await send('POST', 'lists', other, { name: 'Other' })).body.id;
  const thing = (await send('POST', 'owned-items', other, { name: 'Stool', group: 'furniture' }))
    .body.id;
  const manual = (await send('POST', 'products', other, { name: 'Box', group: 'other' })).body;
  const facts = [{ key: 'width_mm', value: 1, source: 'user_tape' }];
  const put = `lists/${own}/items`;
  const calls: [Method, string, unknown?][] = [
    ['GET', `me/data-requests/${ids.request}`],
    ['GET', `media/${ids.photo}`],
    ['DELETE', `media/${ids.photo}`],
    ['POST', `media/${ids.photo}/complete`],
    ['GET', `scans/${ids.scan}`],
    ['DELETE', `scans/${ids.scan}`],
    ['POST', `scans/${ids.scan}/confirm`, { variantId: shop.variantId }],
    ['GET', `products/${ids.product}`],
    ['PATCH', `products/${ids.product}/facts`, { facts }],
    ['PATCH', `owned-items/${ids.owned}`, { name: 'Taken' }],
    ['DELETE', `owned-items/${ids.owned}`],
    ['GET', `previews/${ids.ended}`],
    ['DELETE', `previews/${ids.ended}`],
    ['POST', `previews/${ids.waiting}/cancel`],
    ['DELETE', `previews/${ids.waiting}`],
    ['GET', `lists/${ids.list}`],
    ['PATCH', `lists/${ids.list}`, { name: 'Taken' }],
    ['DELETE', `lists/${ids.list}`],
    ['PUT', `lists/${ids.list}/items/${shop.variantId}`, {}],
    ['DELETE', `lists/${ids.list}/items/${shop.variantId}`],
    // Their IDs inside a request of one's own.
    ['POST', 'scans', { method: 'photo', mediaId: ids.photo }],
    ['POST', 'products', { name: 'x', group: 'other', photos: [{ mediaId: ids.photo }] }],
    ['POST', 'owned-items', { name: 'x', group: 'other', photoMediaId: ids.photo }],
    ['POST', 'owned-items', { name: 'x', group: 'other', billMediaId: ids.photo }],
    ['POST', 'owned-items', { name: 'x', group: 'other', variantId: ids.privateVariant }],
    ['PATCH', `owned-items/${thing}`, { photoMediaId: ids.photo }],
    ['PATCH', `owned-items/${thing}`, { variantId: ids.privateVariant }],
    ['PUT', `${put}/${ids.privateVariant}`, {}],
    ['PUT', `${put}/${shop.variantId}`, { previewId: ids.ended }],
    ['POST', 'previews', { ...wish(other), subjectMediaId: ids.photo }],
    ['POST', 'previews', { ...wish(other), items: [{ variantId: ids.privateVariant }] }],
  ];
  for (const [method, path, body] of calls) {
    const answer = await send(method, path, other, body);
    assertEquals(
      [answer.status, answer.body.code],
      [404, 'NOT_FOUND'],
      `${method} ${path} ${JSON.stringify(body)}`,
    );
  }

  // Their own lists hold only their own, and nothing of the owner changed.
  const names = async (person: Shopper, path: string) =>
    (await send('GET', path, person)).body.items.map((one: { name?: string }) => one.name);
  assertEquals(await names(other, 'lists'), ['Other']);
  assertEquals(await names(other, 'owned-items'), ['Stool']);
  assertEquals(await names(other, 'previews'), []);
  // Their history is their two items, and no scan of the owner.
  const history = (await send('GET', 'scans', other)).body.items;
  assertEquals(history.length, 2);
  assertEquals(history[0].product.productId, manual.id);
  assert(!history.some((one: { id: string }) => one.id === ids.scan));
  assertEquals((await send('GET', `lists/${own}`, other)).body.items, []);
  assertEquals((await send('GET', `media/${ids.photo}`, owner)).body.status, 'ready');
  assertEquals((await send('GET', `lists/${ids.list}`, owner)).body.name, 'Private list');
  assertEquals(await names(owner, 'owned-items'), ['Private bed']);
  assertEquals((await send('GET', `previews/${ids.waiting}`, owner)).body.status, 'queued');
  assertEquals((await send('POST', `previews/${ids.waiting}/cancel`, owner)).status, 200);
  await forgetRequests(owner);
});

/** The POSTs that the design marks as safe to send twice, but previews: they fill the queue. */
const RETRIED: [string, object, object][] = [
  [
    'media',
    { kind: 'product', mimeType: 'image/jpeg', byteSize: 10 },
    { kind: 'document', mimeType: 'image/jpeg', byteSize: 10 },
  ],
  ['scans', { method: 'barcode', code: '123' }, { method: 'barcode', code: '456' }],
  ['products', { name: 'Trunk', group: 'other' }, { name: 'Chair', group: 'furniture' }],
  ['owned-items', { name: 'Bed', group: 'furniture' }, { name: 'Fan', group: 'appliance' }],
  ['lists', { name: 'Home' }, { name: 'Gifts' }],
  ['me/data-requests', { kind: 'export' }, { kind: 'delete_account' }],
];

Deno.test('a retry key is needed, repeats the first answer, and refuses another body', async () => {
  const [person, other]: SignedIn[] = await Promise.all([anAdult(), anAdult()]);
  for (const [path, body, changed] of RETRIED) {
    const url = `/functions/v1/${path}`;
    for (const headers of [undefined, { 'idempotency-key': 'once' }]) {
      const answer = await call('POST', url, { token: person!.token, body, headers });
      assertEquals([answer.status, answer.body.code], [400, 'INVALID_REQUEST'], path);
    }
    const key = crypto.randomUUID();
    const first = await send('POST', path, person!, body, key);
    const again = await send('POST', path, person!, body, key);
    assert(first.status < 300, `${path}: ${JSON.stringify(first.body)}`);
    assertEquals([again.status, again.body.id], [first.status, first.body.id], path);
    const refused = await send('POST', path, person!, changed, key);
    assertEquals([refused.status, refused.body.code], [409, 'IDEMPOTENCY_CONFLICT'], path);
    // The key of one person is not that of another.
    const theirs = await send('POST', path, other!, body, key);
    assert(theirs.status < 300 && theirs.body.id !== first.body.id, path);
  }
  await forgetRequests(person!, other!);
});

Deno.test('a list of any kind refuses a limit or a cursor that makes no sense', async () => {
  const person = await anAdult();
  for (const path of ['scans', 'lists', 'owned-items', 'previews', 'credits']) {
    for (const query of ['limit=0', 'limit=101', 'limit=1.5', 'cursor=x']) {
      const { status, body } = await send('GET', `${path}?${query}`, person);
      assertEquals([status, body.code], [400, 'INVALID_REQUEST'], `${path}?${query}`);
    }
    assertEquals((await send('GET', `${path}?limit=100`, person)).status, 200, path);
  }
});
