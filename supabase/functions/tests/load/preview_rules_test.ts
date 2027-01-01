// Previews as the API promises them: every kind, who pays, and what comes back.
// Runs by itself, after the live tests: a worker in one of those would take these previews.
import { assert, assertEquals } from '@std/assert';
import * as shape from '../../../../packages/shared/src/answers.ts';
import { testMaker } from '../../../../workers/preview/test-maker.ts';
import { type Maker, takeJob, work } from '../../../../workers/preview/work.ts';
import { asService, type Answer } from '../live/local.ts';
import { aShopper, send, type Shopper, wish } from '../live/people.ts';
import { add, aShopItem } from '../live/shop.ts';
import { jobOf, opens, runJobs, until, untilExported, withDatabase } from './jobs.ts';

const problem = ({ status, body }: Answer) => [status, body.code];
const read = async (person: Shopper, id: string) =>
  (await send('GET', `previews/${id}`, person)).body;
const credits = async (person: Shopper) =>
  shape.credits.parse((await send('GET', 'credits', person)).body);
const start = async (person: Shopper, body: object = wish(person)): Promise<string> => {
  const answer = await send('POST', 'previews', person, body);
  assertEquals(answer.status, 202, JSON.stringify(answer.body));
  return answer.body.id;
};
const cancel = (person: Shopper, id: string) => send('POST', `previews/${id}/cancel`, person);

/** A room, as the spaces of phase 5 will save it. */
const aRoom = (person: Shopper, photo: string | null) =>
  add('spaces', { user_id: person.id, kind: 'room', name: 'Hall', photo_media_id: photo });
async function aRoomPhoto(person: Shopper): Promise<string> {
  const file = Deno.readFileSync(new URL('../photos/phone.jpg', import.meta.url));
  const body = { kind: 'space', mimeType: 'image/jpeg', byteSize: file.length };
  const { id, upload } = (await send('POST', 'media', person, body)).body;
  const sent = await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file });
  await sent.body?.cancel();
  await send('POST', `media/${id}/complete`, person);
  return id;
}
async function anItem(person: Shopper, group: string): Promise<string> {
  const item = { name: `A ${group}`, group };
  return (await send('POST', 'products', person, item)).body.variants[0].id;
}

Deno.test('a room and a wall are previewed, and go with the photo of the room', async () => {
  const person = await aShopper();
  const photo = await aRoomPhoto(person);
  const [room, bare] = [await aRoom(person, photo), await aRoom(person, null)];
  const [sofa, lamp, paint] = [
    await anItem(person, 'furniture'),
    await anItem(person, 'decor'),
    await anItem(person, 'surface'),
  ];
  const furnished = {
    kind: 'space',
    spaceId: room,
    items: [{ variantId: sofa, placement: { x: 0.4, y: 0.7 } }, { variantId: lamp }],
    options: { light: 'warm_evening', quality: 'standard' },
  };
  assertEquals(
    problem(await send('POST', 'previews', person, { ...furnished, spaceId: bare })),
    [409, 'WRONG_STATE'],
    'a space needs a photo',
  );
  const wall = { kind: 'surface', spaceId: room, items: [{ variantId: paint }] };
  assertEquals(
    problem(await send('POST', 'previews', person, { ...wall, items: [{ variantId: sofa }] })),
    [400, 'INVALID_REQUEST'],
    'a sofa is no paint',
  );
  const other = await aShopper();
  assertEquals(
    problem(await send('POST', 'previews', other, { ...wall, items: wish(other).items })),
    [404, 'NOT_FOUND'],
    'the room of another',
  );
  assertEquals((await credits(person)).freeLeft, 5, 'nothing refused is paid for');

  const ids = [await start(person, furnished), await start(person, wall)];
  for (const id of ids) assertEquals(await work(await jobOf(id), testMaker), 'ready');
  const shown = await read(person, ids[0]!);
  assertEquals(
    shown.items.map((item: { variantId: string }) => item.variantId),
    [sofa, lamp],
  );
  assertEquals(shown.notices, ['COLOUR_MAY_DIFFER', 'SIZE_NOT_TO_SCALE']);
  assert(await opens(shown.image.url));
  assertEquals((await send('GET', `media/${photo}`, person)).body.previewCount, 2);
  assertEquals((await send('DELETE', `media/${photo}`, person)).body.previewsDeleted, 2);
  for (const id of ids) assertEquals((await send('GET', `previews/${id}`, person)).status, 404);
  assertEquals(await opens(shown.image.url), false);
});

Deno.test('outfit, fabric, new design and ageing are accepted with what they need', async () => {
  const person = await aShopper();
  const own = person.variant;
  const ring = await anItem(person, 'jewellery');
  const shirt = await anItem(person, 'clothing');
  const file = Deno.readFileSync(new URL('../photos/phone.jpg', import.meta.url));
  const body = { kind: 'product', mimeType: 'image/jpeg', byteSize: file.length };
  const { id: gold, upload } = (await send('POST', 'media', person, body)).body;
  await (
    await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file })
  ).body?.cancel();
  await send('POST', `media/${gold}/complete`, person);
  const subjectMediaId = person.photo;
  for (const wanted of [
    { kind: 'outfit', subjectMediaId, items: [{ variantId: own }, { variantId: shirt }] },
    {
      kind: 'fabric',
      subjectMediaId,
      items: [{ variantId: shirt }],
      options: { garment: 'kurta' },
    },
    { kind: 'redesign', subjectMediaId: gold, items: [{ variantId: ring }] },
    { kind: 'ageing', items: [{ variantId: own }], options: { years: 3 } },
  ]) {
    const id = await start(person, wanted);
    assertEquals(await work(await jobOf(id), testMaker), 'ready', wanted.kind);
    assertEquals((await read(person, id)).kind, wanted.kind);
  }
});

Deno.test('an outfit has each item once', async () => {
  const person = await aShopper();
  const twice = [{ variantId: person.variant }, { variantId: person.variant }];
  const body = { kind: 'outfit', subjectMediaId: person.photo, items: twice };
  const answer = await send('POST', 'previews', person, body);
  assertEquals([answer.status, answer.body.code], [400, 'INVALID_REQUEST']);
});

Deno.test('a preview with no picture gives the credit back, and says so', async () => {
  const person = await aShopper();
  const poor: Maker = {
    ...testMaker,
    judge: () => Promise.resolve({ passed: false, scores: {}, costMicroUsd: 0 }),
  };
  const broken: Maker = { ...testMaker, make: () => Promise.reject(new Error('away')) };
  const unfit: Maker = { ...testMaker, inspect: () => Promise.resolve('PHOTO_NOT_ALLOWED') };
  for (const [maker, status, reason] of [
    [poor, 'declined', 'NOT_ACCURATE'],
    [unfit, 'declined', 'PHOTO_NOT_ALLOWED'],
    [broken, 'failed', null],
  ] as const) {
    const id = await start(person);
    assertEquals((await credits(person)).freeLeft, 4);
    assertEquals((await read(person, id)).creditReturned, false, 'not while it waits');
    assertEquals(await work(await jobOf(id), maker, { restMs: 0 }), status);
    const ended = await read(person, id);
    assertEquals(
      [ended.status, ended.declineReason, ended.creditReturned, ended.pollAfterMs, ended.image],
      [status, reason, true, null, null],
    );
    const { freeLeft, history } = await credits(person);
    assertEquals(
      [freeLeft, history.items[0]!.reason, history.items[0]!.previewId],
      [5, 'preview_return', id],
    );
    assertEquals(problem(await cancel(person, id)), [409, 'WRONG_STATE']);
  }
});

Deno.test('a job that breaks five workers is put aside, and costs nothing', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    const id = await start(person);
    const silent =
      () => sql`UPDATE pgmq.q_preview_free SET vt = clock_timestamp() - interval '1 second'
      WHERE message ->> 'previewId' = ${id}`;
    await jobOf(id);
    for (let i = 0; i < 4; i++) {
      await silent();
      await jobOf(id);
    }
    await silent();
    for (let job = await takeJob(); job; job = await takeJob()) {
      assert(job.id !== id, 'not a sixth time');
      await work(job, testMaker);
    }
    const ended = await read(person, id);
    assertEquals([ended.status, ended.creditReturned], ['failed', true]);
    assertEquals((await credits(person)).freeLeft, 5);
  }),
);

Deno.test(
  'while previews are paused nothing is taken, and an accepted one still answers',
  async () => {
    const person = await aShopper();
    const key = crypto.randomUUID();
    const before = (await send('POST', 'previews', person, wish(person), key)).body;
    await asService('POST', 'app_settings', { key: 'previews_paused', value: true });
    try {
      const refused = await send('POST', 'previews', person, wish(person));
      assertEquals(problem(refused), [503, 'PREVIEWS_PAUSED']);
      assertEquals((await send('POST', 'previews', person, wish(person), key)).body.id, before.id);
      assertEquals((await credits(person)).freeLeft, 4);
      assertEquals((await send('GET', 'previews', person)).body.items.length, 1);
    } finally {
      await asService('DELETE', 'app_settings?key=eq.previews_paused');
    }
    await cancel(person, before.id);
    const after = await start(person);
    await cancel(person, after);
  },
);

Deno.test(
  'a preview key repeats without counting, and one being made cannot be deleted',
  async () => {
    const person = await aShopper();
    const key = crypto.randomUUID();
    const first = (await send('POST', 'previews', person, wish(person), key)).body;
    for (let i = 0; i < 12; i++) {
      const again = await send('POST', 'previews', person, wish(person), key);
      assertEquals([again.status, again.body.id, again.body.creditsLeft], [202, first.id, 4]);
    }
    const changed = { ...wish(person), options: { light: 'shade' } };
    assertEquals(problem(await send('POST', 'previews', person, changed, key)), [
      409,
      'IDEMPOTENCY_CONFLICT',
    ]);
    for (const headers of [undefined, 'once']) {
      const answer = await send('POST', 'previews', person, wish(person), headers ?? '');
      assertEquals(problem(answer), [400, 'INVALID_REQUEST']);
    }

    const maker: Maker = {
      ...testMaker,
      async make(...job) {
        const early = await send('DELETE', `previews/${first.id}`, person);
        assertEquals(problem(early), [409, 'WRONG_STATE']);
        assertEquals(problem(await cancel(person, first.id)), [409, 'WRONG_STATE']);
        return testMaker.make(...job);
      },
    };
    assertEquals(await work(await jobOf(first.id), maker), 'ready');
    assertEquals((await send('DELETE', `previews/${first.id}`, person)).status, 200);
    assertEquals((await send('DELETE', `previews/${first.id}`, person)).status, 404);
    assertEquals((await credits(person)).freeLeft, 4, 'a finished one stays paid for');
  },
);

Deno.test('a shop pays for its tag, and gets the preview back when there is no picture', () =>
  withDatabase(async (sql) => {
    const [person, sofa] = await Promise.all([aShopper(), aShopItem()]);
    const account = await add('credit_accounts', { shop_id: sofa.shopId });
    await add('shop_subscriptions', {
      shop_id: sofa.shopId,
      plan: 'starter',
      status: 'active',
      included_previews: 50,
      period_start: new Date(Date.now() - 86_400_000).toISOString(),
      period_end: new Date(Date.now() + 86_400_000).toISOString(),
    });
    await asService('POST', 'credit_entries', {
      account_id: account,
      change: 3,
      bucket: 'free',
      reason: 'plan_allowance',
    });
    const shopLeft = async () =>
      (await sql`SELECT free_balance AS n FROM credit_accounts WHERE id = ${account}`)[0]!.n;
    const wanted = {
      kind: 'person',
      subjectMediaId: person.photo,
      items: [{ variantId: sofa.variantId }],
      sponsorTag: `https://pehlook.example/t/${sofa.tag}`,
    };
    const paid = await send('POST', 'previews', person, wanted);
    assertEquals([paid.status, paid.body.creditsLeft, await shopLeft()], [202, 5, 2]);
    assertEquals((await credits(person)).history.items.length, 1, 'only their own month');
    await cancel(person, paid.body.id);
    assertEquals(await shopLeft(), 3, 'the shop has it again');
    assertEquals((await credits(person)).freeLeft, 5, 'and the person got nothing of it');
    assertEquals((await read(person, paid.body.id)).creditReturned, true);

    const made = await start(person, wanted);
    assertEquals(await work(await jobOf(made), testMaker), 'ready');
    assertEquals([await shopLeft(), (await credits(person)).freeLeft], [2, 5]);

    await asService('PATCH', `shops?id=eq.${sofa.shopId}`, { status: 'suspended' });
    const own = await send('POST', 'previews', person, wanted);
    assertEquals([own.body.creditsLeft, await shopLeft()], [4, 2], 'a suspended shop pays nothing');
    await cancel(person, own.body.id);
  }),
);

Deno.test('a new month gives free previews again, and leaves paid ones as they were', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    await credits(person);
    await sql`INSERT INTO credit_entries (account_id, change, bucket, reason)
      SELECT id, 7, 'paid', 'pack_purchase' FROM credit_accounts WHERE user_id = ${person.id}`;
    for (let i = 0; i < 2; i++) await cancel(person, await start(person));
    const used = await start(person);
    assertEquals(await work(await jobOf(used), testMaker), 'ready');
    const before = await credits(person);
    assertEquals([before.freeLeft, before.paidLeft], [4, 7]);
    // As if all of that was last month.
    await sql`UPDATE credit_entries SET external_reference = NULL WHERE reason = 'monthly_free'
      AND account_id = (SELECT id FROM credit_accounts WHERE user_id = ${person.id})`;
    await sql`UPDATE credit_accounts SET free_month = free_month - interval '1 month'
      WHERE user_id = ${person.id}`;
    const now = await credits(person);
    assertEquals([now.freeLeft, now.paidLeft], [5, 7]);
    assertEquals(
      now.history.items.slice(0, 2).map(({ reason, change }) => [reason, change]),
      [
        ['monthly_free', 5],
        ['expiry', -4],
      ],
    );
    // The first midnight of a month in India is 18:30 of the last day in UTC.
    const resets = new Date(Date.parse(now.freeResetsAt) + 5.5 * 3_600_000);
    assertEquals(resets.toISOString().slice(8), `01T00:00:00.000Z`);
    assert(resets.getTime() > Date.now());
    assertEquals((await read(person, used)).status, 'ready');
  }),
);

Deno.test('an export ends after 7 days, and its file is deleted', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    const ask = { kind: 'export' };
    const { id } = (await send('POST', 'me/data-requests', person, ask)).body;
    const show = async () =>
      shape.dataRequest.parse((await send('GET', `me/data-requests/${id}`, person)).body);
    await untilExported(sql, async () => (await show()).status);
    const [zip] = (await show()).files;
    const move = (left: string) =>
      sql`UPDATE data_requests SET files_until = now() + ${left}::interval WHERE id = ${id}`;

    await move('1 minute');
    await sql`SELECT clean_up()`;
    await runJobs(sql);
    assertEquals((await show()).files.length, 1, 'still there shortly before the end');
    assert(await opens(zip!.url));

    // Well past: Docker's clock can be a little behind this computer's.
    await move('-1 minute');
    const over = await show();
    assertEquals([over.status, over.files], ['done', []]);
    assert(over.availableUntil !== null);
    await sql`SELECT clean_up()`;
    await runJobs(sql);
    await until(async () => !(await opens(zip!.url)), 'the ZIP is deleted');
  }),
);
