import { assert, assertEquals, assertRejects } from '@std/assert';
import postgres from 'postgres';
import '../../../../workers/preview/local.ts';
import { testMaker } from '../../../../workers/preview/test-maker.ts';
import {
  type Job,
  type Maker,
  type Moment,
  Stopped,
  takeJob,
  work,
} from '../../../../workers/preview/work.ts';
import { readFile } from '../../_shared/media/files.ts';
import {
  anAdult,
  type Answer,
  asService,
  call,
  databaseUrl,
  signIn,
  type SignedIn,
} from './local.ts';

const send = (
  method: string,
  path: string,
  { token }: Pick<SignedIn, 'token'>,
  body?: unknown,
  key: string = crypto.randomUUID(),
) => call(method, `/functions/v1/${path}`, { token, body, headers: { 'idempotency-key': key } });
const problem = ({ status, body }: Answer) => [status, body.code];

interface Shopper extends SignedIn {
  photo: string;
  variant: string;
}
/** Someone who agreed, with a photo of themselves and an item of their own. */
async function aShopper(): Promise<Shopper> {
  const person = await anAdult();
  const { policyVersion } = (await send('GET', 'me/consents', person)).body;
  await send('PUT', 'me/consents/preview_processing', person, { policyVersion });
  const file = Deno.readFileSync(new URL('../photos/phone.jpg', import.meta.url));
  const body = { kind: 'person', mimeType: 'image/jpeg', byteSize: file.length };
  const { id, upload } = (await send('POST', 'media', person, body)).body;
  const sent = await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file });
  await sent.body?.cancel();
  await send('POST', `media/${id}/complete`, person);
  const facts = [{ key: 'width_mm', value: 60, source: 'user_tape' }];
  const item = { name: 'Glasses', group: 'wearable', facts };
  const product = (await send('POST', 'products', person, item)).body;
  return { ...person, photo: id, variant: product.variants[0].id };
}
const wish = ({ photo, variant }: Shopper) => ({
  kind: 'person',
  subjectMediaId: photo,
  items: [{ variantId: variant }],
});
const start = async (person: Shopper): Promise<string> => {
  const { status, body } = await send('POST', 'previews', person, wish(person));
  assertEquals([status, body.status, body.pollAfterMs], [202, 'queued', 2000]);
  return body.id;
};
const read = async (person: SignedIn, id: string) =>
  (await send('GET', `previews/${id}`, person)).body;

/** The job of this preview. Jobs left behind by a test run that was stopped are finished first. */
async function jobOf(id: string): Promise<Job> {
  for (let job = await takeJob(); job; job = await takeJob()) {
    if (job.id === id) return job;
    await work(job, testMaker);
  }
  throw new Error('The job is not in the queue');
}
/** As if its worker had been silent for 3 minutes. */
async function silence(id: string) {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    await sql`UPDATE pgmq.q_preview_free SET vt = clock_timestamp() - interval '1 second'
      WHERE message ->> 'previewId' = ${id}`;
  } finally {
    await sql.end();
  }
}
const triesOf = async (id: string): Promise<{ id: string; passed: boolean | null }[]> =>
  (await asService('GET', `preview_attempts?preview_id=eq.${id}&order=attempt_number`)).body;
const picturesOf = async (id: string) =>
  (await Promise.all((await triesOf(id)).map((one) => readFile(`made/${one.id}`, 1e8)))).filter(
    Boolean,
  ).length;

/** A maker that counts what would cost money. */
function counting(changes: Partial<Maker> = {}) {
  const used = { made: 0, judged: 0 };
  const inner = { ...testMaker, ...changes };
  const maker: Maker = {
    ...inner,
    make: (...all) => (used.made++, inner.make(...all)),
    judge: (...all) => (used.judged++, inner.judge(...all)),
  };
  return { maker, used };
}

Deno.test('a preview is asked for, made and shown', async () => {
  const person = await aShopper();
  const id = await start(person);
  assertEquals((await read(person, id)).image, null);
  assertEquals(await work(await jobOf(id), testMaker), 'ready');
  const shown = await read(person, id);
  assertEquals([shown.status, shown.isAiGenerated, shown.pollAfterMs], ['ready', true, null]);
  assertEquals(shown.notices, ['COLOUR_MAY_DIFFER', 'SIZE_NOT_TO_SCALE']);
  assertEquals(shown.items[0].product.name, 'Glasses');
  assertEquals(shown.items[0].dimensions, {
    widthMm: { value: 60, trust: 'measured', source: 'user_tape' },
  });
  const picture = await fetch(shown.image.url);
  const wanted = await Deno.readFile(
    new URL('../../../../workers/preview/test-picture.png', import.meta.url),
  );
  assertEquals(new Uint8Array(await picture.arrayBuffer()), wanted);
  assert(shown.image.url.includes('/previews/made/'), 'apart from the photos people send');
});

Deno.test('a worker that crashes at any moment repeats nothing that was finished', async () => {
  const person = await aShopper();
  // When it dies, and then how many pictures were made and judged, and tries used, by both workers.
  // Only 'made' pays twice: the answer was lost on its way, before anything could be saved.
  const cases: [Moment, number, number, number][] = [
    ['taken', 1, 1, 1],
    ['begun', 1, 1, 2],
    ['made', 2, 1, 2],
    ['saved', 1, 1, 1],
    ['judged', 1, 1, 1],
  ];
  for (const [moment, made, judged, tries] of cases) {
    const id = await start(person);
    const { maker, used } = counting();
    const at = (now: Moment) => {
      if (now === moment) throw new Stopped();
    };
    await assertRejects(async () => work(await jobOf(id), maker, { at }), Stopped);
    await silence(id);
    assertEquals(await work(await jobOf(id), maker), 'ready', moment);
    assertEquals(
      [used.made, used.judged, (await triesOf(id)).length],
      [made, judged, tries],
      moment,
    );
    const shown = await read(person, id);
    assertEquals((await fetch(shown.image.url)).status, 200, moment);
  }
  const pictures = await asService(
    'GET',
    `media_assets?owner_user_id=eq.${person.id}&kind=eq.generated`,
  );
  assertEquals(pictures.body.length, cases.length, 'one picture for each preview');
});

Deno.test('a worker process that is really killed is followed by another', async () => {
  const person = await aShopper();
  const id = await start(person);
  const root = new URL('../../../../', import.meta.url);
  const worker = new Deno.Command('deno', {
    args: [
      'run',
      '--config',
      'supabase/functions/deno.json',
      '--allow-net=127.0.0.1',
      '--allow-read',
      '--allow-env',
      '--allow-run=pnpm',
      'workers/preview/main.ts',
      '60000',
    ],
    cwd: root,
    stdout: 'piped',
    stderr: 'null',
  }).spawn();
  let said = '';
  for await (const part of worker.stdout.pipeThrough(new TextDecoderStream())) {
    said += part;
    if (said.includes('making')) break;
  }
  worker.kill('SIGKILL');
  await worker.status;
  assertEquals((await read(person, id)).status, 'generating');
  await silence(id);
  const { maker, used } = counting();
  assertEquals(await work(await jobOf(id), maker), 'ready');
  assertEquals([used.made, (await triesOf(id)).length], [1, 2], 'the lost try counts');
});

Deno.test('a slow worker that wakes up late changes nothing', async () => {
  const person = await aShopper();
  const id = await start(person);
  const slow = await jobOf(id);
  const { maker, used } = counting({
    async make(job, signal) {
      // While the first is busy, its time runs out and a second worker does the whole job.
      if (job === slow) {
        await silence(id);
        assertEquals(await work(await jobOf(id), testMaker), 'ready');
      }
      return testMaker.make(job, signal);
    },
  });
  assertEquals(await work(slow, maker), 'stopped');
  assertEquals([used.made, used.judged], [1, 0]);
  const shown = await read(person, id);
  assertEquals([shown.status, (await fetch(shown.image.url)).status], ['ready', 200]);
});

Deno.test(
  'three poor pictures are declined, three broken tries fail, and neither is kept',
  async () => {
    const person = await aShopper();
    const poor = counting({
      judge: () => Promise.resolve({ passed: false, scores: { colour: 9 }, costMicroUsd: 5 }),
    });
    const first = await start(person);
    assertEquals(await work(await jobOf(first), poor.maker), 'declined');
    assertEquals([poor.used.made, await picturesOf(first)], [3, 0]);
    const declined = await read(person, first);
    assertEquals(
      [declined.status, declined.declineReason, declined.image],
      ['declined', 'NOT_ACCURATE', null],
    );

    const broken = counting({ make: () => Promise.reject(new Error('away')) });
    const second = await start(person);
    assertEquals(await work(await jobOf(second), broken.maker, { restMs: 0 }), 'failed');
    assertEquals([broken.used.made, (await read(person, second)).status], [3, 'failed']);

    const unfit = counting({ inspect: () => Promise.resolve('PHOTO_NOT_ALLOWED') });
    const third = await start(person);
    assertEquals(await work(await jobOf(third), unfit.maker), 'declined');
    assertEquals(unfit.used.made, 0, 'a photo that is not allowed goes no further');
  },
);

Deno.test('withdrawing consent while it is made stops it and deletes the picture', async () => {
  const person = await aShopper();
  const id = await start(person);
  const { maker } = counting({
    async make(job, signal) {
      await send('DELETE', 'me/consents/preview_processing', person);
      return testMaker.make(job, signal);
    },
  });
  assertEquals(await work(await jobOf(id), maker), 'stopped');
  assertEquals([(await read(person, id)).status, await picturesOf(id)], ['cancelled', 0]);
  assertEquals(problem(await send('POST', 'previews', person, wish(person))), [
    403,
    'CONSENT_REQUIRED',
  ]);
});

Deno.test('a waiting preview can be cancelled, one being made cannot', async () => {
  const person = await aShopper();
  const [waiting, busy] = [await start(person), await start(person)];
  for (let i = 0; i < 2; i++) {
    assertEquals(
      (await send('POST', `previews/${waiting}/cancel`, person)).body.status,
      'cancelled',
    );
  }
  const job = await jobOf(busy);
  assertEquals(problem(await send('POST', `previews/${busy}/cancel`, person)), [
    409,
    'WRONG_STATE',
  ]);
  assertEquals(await work(job, testMaker), 'ready');
});

Deno.test('a double tap is one preview, and nobody reaches that of another', async () => {
  const [asha, ravi] = await Promise.all([aShopper(), aShopper()]);
  const key = crypto.randomUUID();
  const answers = await Promise.all(
    [1, 2, 3].map(() => send('POST', 'previews', asha, wish(asha), key)),
  );
  assertEquals(new Set(answers.map(({ status, body }) => `${status} ${body.id}`)).size, 1);
  const { id } = answers[0]!.body;
  for (const answer of [
    await send('GET', `previews/${id}`, ravi),
    await send('POST', `previews/${id}/cancel`, ravi),
    await send('POST', 'previews', ravi, { ...wish(ravi), subjectMediaId: asha.photo }),
    await send('POST', 'previews', ravi, { ...wish(ravi), items: wish(asha).items }),
  ]) {
    assertEquals(problem(answer), [404, 'NOT_FOUND']);
  }
  assertEquals((await send('POST', `previews/${id}/cancel`, asha)).status, 200);
});

Deno.test('wrong, too many and paused requests are refused', async () => {
  const [child, person] = await Promise.all([signIn(), aShopper()]);
  assertEquals((await send('POST', 'previews', child, {})).body.code, 'ADULTS_ONLY');
  const good = wish(person);
  const items = [...good.items, ...good.items];
  for (const body of [
    { ...good, kind: 'occasion' },
    { ...good, kind: 'space' },
    { ...good, items },
    { ...good, items: [] },
    { ...good, kind: 'fabric' },
    { kind: 'ageing', items: good.items, options: { years: 11 } },
    { ...good, items: [{ ...good.items[0], placement: { x: 2, y: 0 } }] },
    { ...good, kind: 'redesign', subjectMediaId: crypto.randomUUID(), more: 1 },
  ]) {
    const answer = await send('POST', 'previews', person, body);
    assertEquals(problem(answer), [400, 'INVALID_REQUEST'], JSON.stringify(body));
  }
  await asService('POST', 'app_settings', { key: 'previews_paused', value: true });
  try {
    assertEquals(problem(await send('POST', 'previews', person, good)), [503, 'PREVIEWS_PAUSED']);
  } finally {
    await asService('DELETE', 'app_settings?key=eq.previews_paused');
  }
  await asService('PATCH', `rate_limits?key=eq.preview:${person.id}`, { used: 10 });
  assertEquals((await send('POST', 'previews', person, good)).status, 429);
});
