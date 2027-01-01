import { assert, assertEquals, assertNotEquals } from '@std/assert';
import { anAdult, type Answer, asService, call, signIn, type SignedIn } from './local.ts';

const send = (
  method: string,
  path: string,
  { token }: Pick<SignedIn, 'token'>,
  body?: unknown,
  key: string = crypto.randomUUID(),
) => call(method, `/functions/v1/${path}`, { token, body, headers: { 'idempotency-key': key } });
const scan = (person: SignedIn, body: unknown, key?: string) =>
  send('POST', 'scans', person, body, key);

/** Adds a row as a shop's own tools will, and returns its ID. */
async function add(table: string, row: Record<string, unknown>): Promise<string> {
  const id = crypto.randomUUID();
  const { status, body } = await asService('POST', table, { id, ...row });
  if (status !== 201) throw new Error(`${table}: ${JSON.stringify(body)}`);
  return id;
}
const random = (letters: string, length: number) =>
  Array.from({ length }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
/** A new barcode each time, with its right last digit. */
function newBarcode() {
  const start = '890' + random('0123456789', 9);
  const sum = [...start].reduce((all, digit, i) => all + Number(digit) * (i % 2 ? 3 : 1), 0);
  return start + ((10 - (sum % 10)) % 10);
}

/** A sofa in a shop, with a QR tag and a barcode. */
async function aShopItem({ shop = 'verified', visibility = 'public' } = {}) {
  const shopId = await add('shops', { name: 'Asha Furniture', city: 'Jaipur', status: shop });
  const productId = await add('products', {
    product_group: 'furniture',
    name: 'Cane Sofa',
    brand: 'Asha',
    visibility,
    created_by_shop_id: shopId,
  });
  const variantId = await add('product_variants', { product_id: productId, label: 'Green' });
  const url = `https://shop.example/${productId}`;
  const offerId = await add('offers', {
    variant_id: variantId,
    shop_id: shopId,
    price_paise: 2999900,
    stock_status: 'in_stock',
    url,
  });
  await add('product_facts', {
    product_id: productId,
    fact_key: 'width_mm',
    value_number: 2100,
    unit: 'mm',
    source: 'maker',
    trust: 'confirmed',
  });
  const barcode = newBarcode();
  await add('product_identifiers', { variant_id: variantId, scheme: 'gtin', value: `0${barcode}` });
  const tag = random('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 12);
  const made = await asService('POST', 'qr_tags', { code: tag, offer_id: offerId });
  assertEquals(made.status, 201);
  return { shopId, productId, variantId, offerId, url, barcode, tag };
}

async function aPhoto(person: SignedIn, kind = 'jpg', mime = 'image/jpeg') {
  const file = Deno.readFileSync(new URL(`../photos/phone.${kind}`, import.meta.url));
  const body = { kind: 'product', mimeType: mime, byteSize: file.length };
  const { id, upload } = (await send('POST', 'media', person, body)).body;
  const sent = await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file });
  await sent.body?.cancel();
  assertEquals((await send('POST', `media/${id}/complete`, person)).status, 200);
  return id as string;
}
const problem = ({ status, body }: Answer) => [status, body.code];

Deno.test('QR: a shop tag opens the exact item, with its shop and price', async () => {
  const [person, item] = await Promise.all([anAdult(), aShopItem()]);
  for (const code of [item.tag, `https://pehlook.example/t/${item.tag}`]) {
    const { status, body } = await scan(person, { method: 'qr', code });
    assertEquals([status, body.status], [201, 'confirmed']);
    assertEquals([body.product.variantId, body.product.label], [item.variantId, 'Green']);
    assertEquals([body.offer.shop.name, body.offer.pricePaise], ['Asha Furniture', 2999900]);
    assertEquals(body.pricePaise, 2999900);
  }
  const product = (await send('GET', `products/${item.productId}`, person)).body;
  assertEquals([product.name, product.mine, product.variants.length], ['Cane Sofa', false, 1]);
  const [fact] = product.facts;
  assertEquals(
    [fact.key, fact.value, fact.trust, fact.source],
    ['width_mm', 2100, 'confirmed', 'maker'],
  );
});

Deno.test('QR: a tag page opens without sign-in, and shows no phone number', async () => {
  const item = await aShopItem();
  const { status, body } = await call('GET', `/functions/v1/tags/${item.tag}`);
  assertEquals([status, body.product.name, body.offer.pricePaise], [200, 'Cane Sofa', 2999900]);
  assertEquals(Object.keys(body.offer.shop), ['id', 'name', 'city']);
});

Deno.test('QR: a tag that no longer works finds nothing, without an error', async () => {
  const person = await anAdult();
  const now = new Date().toISOString();
  const [off, archived, waiting, hidden, blocked] = await Promise.all([
    aShopItem(),
    aShopItem(),
    aShopItem({ shop: 'pending' }),
    aShopItem({ visibility: 'private' }),
    aShopItem({ visibility: 'blocked' }),
  ]);
  await asService('PATCH', `qr_tags?code=eq.${off.tag}`, { disabled_at: now });
  await asService('PATCH', `offers?id=eq.${archived.offerId}`, { archived_at: now });
  const codes = [off, archived, waiting, hidden, blocked].map(({ tag }) => tag);
  for (const code of [...codes, 'NOSUCHTAG23', 'upi://pay?pa=asha@bank']) {
    const { status, body } = await scan(person, { method: 'qr', code });
    assertEquals([status, body.status, body.product], [201, 'no_match', null], code);
  }
  for (const code of codes) {
    assertEquals(problem(await call('GET', `/functions/v1/tags/${code}`)), [404, 'NOT_FOUND']);
  }
  const kept = await asService('GET', `scans?user_id=eq.${person.id}`);
  assert(!JSON.stringify(kept.body).includes('upi'), 'a payment QR is not kept');
});

Deno.test('barcode: an exact one selects the product', async () => {
  const [person, item] = await Promise.all([anAdult(), aShopItem()]);
  const { body } = await scan(person, { method: 'barcode', code: item.barcode });
  assertEquals([body.status, body.product.variantId], ['confirmed', item.variantId]);
  assertEquals(body.offer, null, 'a barcode does not say which shop');
});

Deno.test('barcode: one with no match goes on to a photo, without an error', async () => {
  const person = await anAdult();
  const hidden = await aShopItem({ visibility: 'private' });
  for (const code of [newBarcode(), '123', hidden.barcode]) {
    const { status, body } = await scan(person, { method: 'barcode', code });
    assertEquals([status, body.status, body.candidates], [201, 'no_match', []]);
  }
  const mediaId = await aPhoto(person);
  assertEquals((await scan(person, { method: 'photo', mediaId })).status, 201);
});

Deno.test('photo: gives suggestions to check, and the person chooses', async () => {
  const person = await anAdult();
  const mediaId = await aPhoto(person);
  // What the recorded answer in _shared/catalog/vision.ts reads.
  const productId = await add('products', {
    product_group: 'kitchen',
    name: 'Induction Pan 24 cm',
    brand: 'Recorded Kitchen',
    visibility: 'public',
  });
  try {
    const variantId = await add('product_variants', { product_id: productId });
    await add('product_identifiers', {
      variant_id: variantId,
      scheme: 'model_number',
      value: 'rk-24',
    });
    const { body } = await scan(person, { method: 'photo', mediaId });
    assertEquals([body.status, body.product], ['needs_choice', null], 'a photo never selects');
    assert(body.candidates.some((one: { variantId: string }) => one.variantId === variantId));
    assertEquals(body.draft.name, 'Induction Pan 24 cm');
    assertEquals(body.draft.facts, [
      { key: 'base_diameter_mm', value: 180, unit: 'mm', trust: 'estimated', source: 'ai' },
    ]);

    const other = await aShopItem();
    const confirm = (variant: string) =>
      send('POST', `scans/${body.id}/confirm`, person, { variantId: variant });
    assertEquals(problem(await confirm(other.variantId)), [409, 'WRONG_STATE'], 'not a candidate');
    for (let i = 0; i < 2; i++) {
      const done = (await confirm(variantId)).body;
      assertEquals([done.status, done.product.variantId], ['confirmed', variantId]);
    }
    assertEquals((await send('GET', `scans/${body.id}`, person)).body.status, 'confirmed');
  } finally {
    await asService('DELETE', `products?id=eq.${productId}`);
  }
});

Deno.test('photo: when the model is away or sees nothing, the person types it in', async () => {
  const person = await anAdult();
  for (const [kind, mime] of [
    ['webp', 'image/webp'],
    ['png', 'image/png'],
  ] as const) {
    const mediaId = await aPhoto(person, kind, mime);
    const { status, body } = await scan(person, { method: 'photo', mediaId });
    assertEquals([status, body.status, body.draft], [201, 'no_match', null], kind);
    const item = { name: 'Steel pan', group: 'kitchen', photos: [{ mediaId }], pricePaise: 89900 };
    const done = (await send('POST', `scans/${body.id}/confirm`, person, { item })).body;
    assertEquals([done.status, done.product.name], ['confirmed', 'Steel pan']);
    assertEquals([done.pricePaise, done.product.photo.url.includes('Signature')], [89900, true]);
    const again = await send('POST', `scans/${body.id}/confirm`, person, { item });
    assertEquals(problem(again), [409, 'WRONG_STATE']);
  }
});

Deno.test('photo: only their own, of a product, and ready', async () => {
  const [asha, ravi] = await Promise.all([anAdult(), anAdult()]);
  const mediaId = await aPhoto(asha);
  assertEquals(problem(await scan(ravi, { method: 'photo', mediaId })), [404, 'NOT_FOUND']);
  const body = { kind: 'product', mimeType: 'image/jpeg', byteSize: 10 };
  const waiting = (await send('POST', 'media', asha, body)).body.id;
  assertEquals(problem(await scan(asha, { method: 'photo', mediaId: waiting })), [
    409,
    'WRONG_STATE',
  ]);
  await asService('PATCH', `rate_limits?key=eq.photo-scan:${ravi.id}`, { used: 60 });
  assertEquals((await scan(ravi, { method: 'photo', mediaId })).status, 429);
});

Deno.test('link: a known address is suggested, and no page is opened', async () => {
  const [person, item] = await Promise.all([anAdult(), aShopItem()]);
  const known = (await scan(person, { method: 'link', url: `${item.url}?utm_source=x#top` })).body;
  assertEquals([known.status, known.candidates[0].variantId], ['needs_choice', item.variantId]);
  const inside = await scan(person, {
    method: 'link',
    url: 'http://127.0.0.1:58321/rest/v1/users',
  });
  assertEquals([inside.status, inside.body.status], [201, 'no_match']);
  assertEquals((await scan(person, { method: 'link', url: 'file:///etc/passwd' })).status, 400);
});

Deno.test('by hand: any item is saved from two photos and three sizes', async () => {
  const person = await anAdult();
  const [front, side] = await Promise.all([aPhoto(person), aPhoto(person)]);
  const size = (key: string, value: number, source = 'user_typed') => ({ key, value, source });
  const item = {
    name: 'Old tin trunk',
    group: 'furniture',
    photos: [{ mediaId: front }, { mediaId: side, view: 'side' }],
    facts: [size('width_mm', 900, 'user_tape'), size('height_mm', 500), size('depth_mm', 450)],
  };
  const key = crypto.randomUUID();
  const answers = await Promise.all(
    [1, 2, 3].map(() => send('POST', 'products', person, item, key)),
  );
  assertEquals(
    answers.map(({ status }) => status),
    [201, 201, 201],
  );
  assertEquals(new Set(answers.map(({ body }) => body.id)).size, 1);
  const { body } = answers[0]!;
  assertEquals(
    [body.mine, body.photos.map(({ view }: { view: string }) => view)],
    [true, ['front', 'side']],
  );
  assertEquals((await fetch(body.photos[0].url)).status, 200);
  const trust = (facts: { key: string; value: unknown; trust: string }[]) =>
    facts.map((fact) => `${fact.key} ${fact.value} ${fact.trust}`);
  assertEquals(trust(body.facts), [
    'depth_mm 450 estimated',
    'height_mm 500 estimated',
    'width_mm 900 measured',
  ]);

  const facts = [size('height_mm', 510, 'user_tape'), { ...size('depth_mm', 1), value: null }];
  const changed = await send('PATCH', `products/${body.id}/facts`, person, { facts });
  assertEquals(trust(changed.body.facts), ['height_mm 510 measured', 'width_mm 900 measured']);

  await send('DELETE', `media/${front}`, person);
  const left = (await send('GET', `products/${body.id}`, person)).body.photos;
  assertEquals(left.length, 1, 'a deleted photo is gone from the item too');
});

Deno.test('nobody reaches the items or scans of another person', async () => {
  const [asha, ravi, item] = await Promise.all([anAdult(), anAdult(), aShopItem()]);
  const mine = (await send('POST', 'products', asha, { name: 'Trunk', group: 'other' })).body;
  const theirs = (await scan(asha, { method: 'link', url: item.url })).body;
  const facts = [{ key: 'width_mm', value: 1, source: 'user_tape' }];
  const choose = { variantId: item.variantId };
  for (const answer of [
    await send('GET', `products/${mine.id}`, ravi),
    await send('PATCH', `products/${mine.id}/facts`, ravi, { facts }),
    await send('GET', `scans/${theirs.id}`, ravi),
    await send('POST', `scans/${theirs.id}/confirm`, ravi, choose),
    await send('GET', 'products/x', ravi),
  ]) {
    assertEquals(problem(answer), [404, 'NOT_FOUND']);
  }
  const shops = await send('PATCH', `products/${item.productId}/facts`, asha, { facts });
  assertEquals(problem(shops), [403, 'FORBIDDEN'], 'a public product is not theirs to change');
  const photo = await aPhoto(asha);
  const stolen = { name: 'Trunk', group: 'other', photos: [{ mediaId: photo }] };
  assertEquals(problem(await send('POST', 'products', ravi, stolen)), [404, 'NOT_FOUND']);
});

Deno.test('only a signed-in adult may scan or save, and wrong requests are refused', async () => {
  const [child, person] = await Promise.all([signIn(), anAdult()]);
  const id = crypto.randomUUID();
  for (const [method, path] of [
    ['POST', 'scans'],
    ['GET', `scans/${id}`],
    ['POST', `scans/${id}/confirm`],
    ['POST', 'products'],
    ['GET', `products/${id}`],
    ['PATCH', `products/${id}/facts`],
  ] as const) {
    assertEquals((await send(method, path, child)).body.code, 'ADULTS_ONLY', path);
    assertEquals((await send(method, path, { token: '' })).body.code, 'SIGN_IN_REQUIRED', path);
  }
  for (const body of [
    {},
    { method: 'manual' },
    { method: 'qr' },
    { method: 'qr', code: 'x', a: 1 },
  ]) {
    assertEquals(problem(await scan(person, body)), [400, 'INVALID_REQUEST']);
  }
  const fact = { key: 'width_mm', value: 900, source: 'maker' };
  const claim = { name: 'Trunk', group: 'other', facts: [fact] };
  assertEquals(
    (await send('POST', 'products', person, claim)).status,
    400,
    'nobody speaks for the maker',
  );
  const noKey = await call('POST', '/functions/v1/scans', {
    token: person.token,
    body: { method: 'qr', code: 'x' },
  });
  assertEquals(problem(noKey), [400, 'INVALID_REQUEST']);
});

Deno.test('the same scan sent again is one scan in the history', async () => {
  const [person, item] = await Promise.all([anAdult(), aShopItem()]);
  const key = crypto.randomUUID();
  const body = { method: 'qr', code: item.tag };
  const answers = await Promise.all([1, 2, 3, 4].map(() => scan(person, body, key)));
  assertEquals(new Set(answers.map((one) => `${one.body.id} ${one.body.status}`)).size, 1);
  assertEquals((await asService('GET', `scans?user_id=eq.${person.id}`)).body.length, 1);
  const other = await scan(person, { ...body, code: 'ANOTHERTAG22' }, key);
  assertEquals(problem(other), [409, 'IDEMPOTENCY_CONFLICT']);
  assertNotEquals((await scan(person, body)).body.id, answers[0]!.body.id, 'a new scan is new');
});
