import { assertEquals } from '@std/assert';
import * as shape from '../../../../packages/shared/src/answers.ts';
import { anAdult, asService, signIn, type SignedIn } from './local.ts';
import { allPages, send } from './people.ts';
import { add, aShopItem } from './shop.ts';

const refusal = ({ status, body }: { status: number; body: { code: string } }) => [
  status,
  body.code,
];
async function aPhoto(person: SignedIn, kind: string): Promise<string> {
  const file = Deno.readFileSync(new URL('../photos/phone.jpg', import.meta.url));
  const body = { kind, mimeType: 'image/jpeg', byteSize: file.length };
  const { id, upload } = (await send('POST', 'media', person, body)).body;
  const sent = await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file });
  await sent.body?.cancel();
  assertEquals((await send('POST', `media/${id}/complete`, person)).status, 200);
  return id;
}

Deno.test('a list shows its total against the budget, with a reason for each warning', async () => {
  const [person, sofa] = await Promise.all([anAdult(), aShopItem()]);
  await send('POST', 'scans', person, { method: 'qr', code: sofa.tag });
  const key = crypto.randomUUID();
  const wanted = { name: ' Home ', kind: 'shortlist', budgetPaise: 2500000 };
  const made = await send('POST', 'lists', person, wanted, key);
  assertEquals([made.status, made.body.name], [201, 'Home']);
  assertEquals((await send('POST', 'lists', person, wanted, key)).body.id, made.body.id);
  const path = `lists/${made.body.id}`;

  const added = await send('PUT', `${path}/items/${sofa.variantId}`, person, {});
  assertEquals(added.status, 200, JSON.stringify(added.body));
  const list = shape.list.parse(added.body);
  assertEquals([list.totalPaise, list.withoutPrice], [2999900, 0]);
  const [item] = list.items;
  assertEquals(
    [item!.product!.name, item!.offer!.shop!.id, item!.priceFrom],
    ['Cane Sofa', sofa.shopId, 'offer'],
  );
  assertEquals(list.warnings, [{ code: 'OVER_BUDGET', overByPaise: 499900 }]);

  await send('POST', 'owned-items', person, { name: 'Cane sofa', group: 'furniture' });
  const checkId = await add('checks', {
    user_id: person.id,
    kind: 'fit',
    variant_id: sofa.variantId,
    verdict: 'no',
    weakest_trust: 'measured',
    margin_mm: -40,
    inputs: {},
    result: {},
    rules_version: '1',
  });
  const doubted = shape.list.parse((await send('GET', path, person)).body);
  assertEquals(
    doubted.warnings.map(({ code }) => code),
    ['OVER_BUDGET', 'ALREADY_OWNED', 'DOES_NOT_FIT'],
  );
  const no = doubted.warnings.find(({ code }) => code === 'DOES_NOT_FIT');
  assertEquals(no, {
    code: 'DOES_NOT_FIT',
    variantId: sofa.variantId,
    checkId,
    checkKind: 'fit',
    marginMm: -40,
  });

  const free = await send('PATCH', path, person, { budgetPaise: null });
  assertEquals(
    [free.body.budgetPaise, free.body.name],
    [null, 'Home'],
    'only what is named changes',
  );
  const bought = await send('PUT', `${path}/items/${sofa.variantId}`, person, { state: 'bought' });
  assertEquals(shape.list.parse(bought.body).warnings, [], 'bought things are no longer doubted');
  for (let twice = 0; twice < 2; twice++) {
    const empty = await send('DELETE', `${path}/items/${sofa.variantId}`, person);
    assertEquals([empty.status, shape.list.parse(empty.body).items], [200, []]);
  }
  shape.deleted.parse((await send('DELETE', path, person)).body);
  assertEquals(refusal(await send('GET', path, person)), [404, 'NOT_FOUND']);
});

Deno.test('lists come page by page, newest first', async () => {
  const person = await anAdult();
  for (const name of ['1', '2', '3', '4', '5']) await send('POST', 'lists', person, { name });
  const all = await allPages('lists', person, shape.lists);
  assertEquals(
    all.map(({ name }) => name),
    ['5', '4', '3', '2', '1'],
  );
  assertEquals((await allPages('lists', person, shape.lists, 5)).length, 5, 'a full last page');
});

Deno.test('history by date and by shop, without what was deleted', async () => {
  const [person, sofa, chair] = await Promise.all([anAdult(), aShopItem(), aShopItem()]);
  const first = (await send('POST', 'scans', person, { method: 'qr', code: sofa.tag })).body;
  await send('POST', 'scans', person, { method: 'qr', code: chair.tag });
  await send('POST', 'products', person, { name: 'Old lamp', group: 'decor', pricePaise: 50000 });
  await add('scans', { user_id: person.id, method: 'barcode', status: 'no_match' });

  const read = (query = '') => allPages(`scans${query}`, person, shape.scanHistory);
  const all = await read();
  assertEquals(
    all.map((scan) => [scan.method, scan.product!.name, scan.shop?.id ?? null]),
    [
      ['manual', 'Old lamp', null],
      ['qr', 'Cane Sofa', chair.shopId],
      ['qr', 'Cane Sofa', sofa.shopId],
    ],
  );
  assertEquals(
    all.map(({ pricePaise }) => pricePaise),
    [50000, 2999900, 2999900],
  );
  // The server's own time: Docker's clock is not exactly this computer's.
  const between = all[1]!.scannedAt;
  const ids = (scans: { id: string }[]) => scans.map(({ id }) => id);
  assertEquals(ids(await read(`?shopId=${sofa.shopId}`)), [first.id]);
  assertEquals(ids(await read(`?to=${between}`)), [first.id]);
  assertEquals((await read(`?from=${between}`)).length, 2);
  for (const bad of ['shopId=x', 'from=yesterday', 'to=2026-12-31']) {
    assertEquals((await send('GET', `scans?${bad}`, person)).status, 400, bad);
  }

  await asService('PATCH', `offers?id=eq.${sofa.offerId}`, { archived_at: between });
  assertEquals(
    (await read(`?shopId=${sofa.shopId}`))[0]!.shop!.name,
    'Asha Furniture',
    'the shop stays',
  );
  shape.deleted.parse((await send('DELETE', `scans/${first.id}`, person)).body);
  assertEquals((await read()).length, 2);
  assertEquals((await send('DELETE', `scans/${first.id}`, person)).status, 404);
});

Deno.test('owned things keep their photo, bill and warranty', async () => {
  const person = await anAdult();
  const [photoMediaId, billMediaId, otherBill] = await Promise.all(
    ['product', 'document', 'document'].map((kind) => aPhoto(person, kind)),
  );
  const fan = { name: 'Fan', group: 'appliance', billMediaId };
  const key = crypto.randomUUID();
  const made = await send(
    'POST',
    'owned-items',
    person,
    { ...fan, photoMediaId, purchasedOn: '2026-10-20' },
    key,
  );
  assertEquals(made.status, 201, JSON.stringify(made.body));
  const first = shape.ownedItem.parse(made.body);
  const again = await send(
    'POST',
    'owned-items',
    person,
    { ...fan, photoMediaId, purchasedOn: '2026-10-20' },
    key,
  );
  assertEquals(again.body.id, first.id, 'a double tap');
  assertEquals((await fetch(first.bill!.url)).status, 200);
  const second = shape.ownedItem.parse(
    (await send('POST', 'owned-items', person, { ...fan, name: 'Light' })).body,
  );

  const changed = await send('PATCH', `owned-items/${first.id}`, person, {
    warrantyEndsOn: '2028-10-20',
    facts: [{ key: 'width_mm', value: 1200, source: 'user_tape' }],
  });
  const now = shape.ownedItem.parse(changed.body);
  assertEquals(
    [now.name, now.purchasedOn, now.warrantyEndsOn],
    ['Fan', '2026-10-20', '2028-10-20'],
  );
  assertEquals(now.facts, [
    { key: 'width_mm', value: 1200, unit: 'mm', source: 'user_tape', trust: 'measured' },
  ]);

  // One bill for two things: it goes with the second.
  const billStatus = async (id: string) => (await send('GET', `media/${id}`, person)).status;
  shape.deleted.parse((await send('DELETE', `owned-items/${first.id}`, person)).body);
  assertEquals(
    (await allPages('owned-items', person, shape.ownedItems)).map(({ id }) => id),
    [second.id],
  );
  assertEquals(await billStatus(billMediaId!), 200, 'the other thing still needs it');
  await send('PATCH', `owned-items/${second.id}`, person, { billMediaId: otherBill });
  assertEquals(await billStatus(billMediaId!), 404, 'replaced, so deleted');
  await send('DELETE', `owned-items/${second.id}`, person);
  assertEquals(await billStatus(otherBill!), 404, 'deleted with its last item');
  assertEquals(await billStatus(photoMediaId!), 404, 'and so is a photo that nothing shows');
});

Deno.test('another person, a child and a guest get nothing', async () => {
  const [owner, other, child, sofa] = await Promise.all([
    anAdult(),
    anAdult(),
    signIn(),
    aShopItem(),
  ]);
  const scan = (await send('POST', 'scans', owner, { method: 'qr', code: sofa.tag })).body.id;
  const list = (await send('POST', 'lists', owner, { name: 'Mine' })).body.id;
  const thing = (await send('POST', 'owned-items', owner, { name: 'Bed', group: 'furniture' })).body
    .id;
  const calls: [string, string, unknown?][] = [
    ['DELETE', `scans/${scan}`],
    ['GET', `lists/${list}`],
    ['PATCH', `lists/${list}`, { name: 'Yours' }],
    ['PUT', `lists/${list}/items/${sofa.variantId}`, {}],
    ['DELETE', `lists/${list}/items/${sofa.variantId}`],
    ['DELETE', `lists/${list}`],
    ['PATCH', `owned-items/${thing}`, { name: 'Yours' }],
    ['DELETE', `owned-items/${thing}`],
  ];
  for (const [method, path, body] of calls) {
    assertEquals(
      refusal(await send(method, path, other, body)),
      [404, 'NOT_FOUND'],
      `${method} ${path}`,
    );
    assertEquals(refusal(await send(method, path, child, body)), [403, 'ADULTS_ONLY'], path);
    assertEquals((await send(method, path, { token: '' }, body)).status, 401, path);
  }
  for (const path of ['scans', 'lists', 'owned-items', 'previews']) {
    assertEquals((await send('GET', path, other)).body.items, [], path);
    assertEquals((await send('GET', path, { token: '' })).status, 401, path);
  }
  assertEquals((await send('GET', `lists/${list}`, owner)).body.name, 'Mine', 'nothing changed');
  for (const body of [{}, { name: '' }, { kind: 'x', name: 'a' }, { name: 'a', budgetPaise: -1 }]) {
    assertEquals((await send('POST', 'lists', owner, body)).status, 400, JSON.stringify(body));
  }
});
