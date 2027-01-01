// Runs by itself, after the live tests: its worker and its jobs take whatever is waiting.
import { assert, assertEquals, assertMatch, assertRejects } from '@std/assert';
import { strFromU8, unzipSync } from 'fflate';
import postgres from 'postgres';
import * as shape from '../../../../packages/shared/src/answers.ts';
import '../../../../workers/preview/local.ts';
import { testMaker } from '../../../../workers/preview/test-maker.ts';
import { takeJob, work } from '../../../../workers/preview/work.ts';
import { readFile, saveFile } from '../../_shared/media/files.ts';
import { deleteAccount } from '../../_shared/privacy/account.ts';
import { call, databaseUrl, lastMail, me, signIn, type SignedIn } from '../live/local.ts';
import { aShopper, send, type Shopper, wish } from '../live/people.ts';

const LIMIT = 50_000_000;

async function withDatabase(run: (sql: postgres.Sql) => Promise<void>) {
  const sql = postgres(databaseUrl, { max: 3 });
  try {
    await run(sql);
  } finally {
    await sql.end();
  }
}
const vault = async (sql: postgres.Sql, name: string): Promise<string> =>
  (await sql`SELECT decrypted_secret AS s FROM vault.decrypted_secrets WHERE name = ${name}`)[0]!.s;
/** What the timer does every 5 minutes. */
async function runJobs(sql: postgres.Sql) {
  const secret = await vault(sql, 'jobs_secret');
  const headers = { 'x-jobs-secret': secret };
  const { status, body } = await call('POST', '/functions/v1/jobs/privacy', { headers });
  assertEquals(status, 200);
  return body;
}
/** Until this is so: the real timer may be working on the same things at this moment. */
async function until(so: () => Promise<boolean>, what: string) {
  for (let i = 0; i < 60; i++) {
    if (await so()) return;
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error(`Never happened: ${what}`);
}
async function aPreview(person: Shopper): Promise<string> {
  const { id } = (await send('POST', 'previews', person, wish(person))).body;
  for (let job = await takeJob(); job; job = await takeJob()) {
    await work(job, testMaker);
    if (job.id === id) return id;
  }
  throw new Error('The preview was not in the queue');
}
const filesOf = async (sql: postgres.Sql, { id }: SignedIn): Promise<string[]> =>
  (await sql`SELECT files_of_user(${id}) AS f`)[0]!.f;
const isThere = async (key: string) => (await readFile(key, LIMIT)) !== null;
const ask = (person: SignedIn, kind: string, key?: string) =>
  send('POST', 'me/data-requests', person, { kind }, key);

Deno.test('a deleted preview or photo takes its files with it', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    const [first, second] = [await aPreview(person), await aPreview(person)];
    const files = await filesOf(sql, person);
    assertEquals((await Promise.all(files.map(isThere))).filter(Boolean).length, 3);

    const { url } = (await send('GET', `previews/${first}`, person)).body.image;
    assertEquals((await send('DELETE', `previews/${first}`, person)).body, {
      id: first,
      status: 'deleted',
    });
    assertEquals((await send('GET', `previews/${first}`, person)).status, 404);
    const gone = await fetch(url);
    await gone.body?.cancel();
    assert(!gone.ok, 'a link that was given before');

    assertEquals((await send('GET', `media/${person.photo}`, person)).body.previewCount, 1);
    const { body } = await send('DELETE', `media/${person.photo}`, person);
    shape.photoDeleted.parse(body);
    assertEquals(body, { id: person.photo, status: 'deleted', previewsDeleted: 1 });
    assertEquals((await send('GET', `previews/${second}`, person)).status, 404);
    for (const key of files) assertEquals(await isThere(key), false, 'no file is left');
  }),
);

Deno.test('a deleted account leaves no file and no personal data', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    await me('PATCH', person.token, { displayName: 'Asha Trace', locale: 'hi-IN' });
    await aPreview(person);
    await send('POST', 'lists', person, { name: 'Trace' });
    await send('POST', 'owned-items', person, { name: 'Trace', group: 'decor' });
    await send('POST', 'previews', person, wish(person));
    // A picture that a worker saved just before it died.
    const [lost] =
      await sql`INSERT INTO preview_attempts (preview_id, attempt_number, method, provider, model)
      SELECT id, 1, 'generate', 'test', 'test' FROM previews WHERE user_id = ${person.id} AND status = 'queued' RETURNING id`;
    await saveFile(`made/${lost!.id}`, new Uint8Array([1]), 'image/png');
    await ask(person, 'export');
    await runJobs(sql);
    // An upload link that is used after everything is gone.
    const photo = { kind: 'product', mimeType: 'image/jpeg', byteSize: 3 };
    const late = (await send('POST', 'media', person, photo)).body;
    const files = (await filesOf(sql, person)).filter((key) => key !== `new/${late.id}`);
    assertEquals((await Promise.all(files.map(isThere))).every(Boolean), true);
    assertEquals(files.map((key) => key.split('/')[0]).sort(), ['exports', 'kept', 'made', 'made']);

    const asked = await ask(person, 'delete_account');
    shape.dataRequest.parse(asked.body);
    assertEquals([asked.status, asked.body.status], [202, 'open']);
    assertEquals((await me('GET', person.token)).status, 401, 'signed out at once');
    const renew = '/auth/v1/token?grant_type=refresh_token';
    assertEquals(
      (await call('POST', renew, { body: { refresh_token: person.refresh } })).status,
      400,
    );
    await runJobs(sql);
    const statusOf = async () =>
      (await sql`SELECT status FROM users WHERE id = ${person.id}`)[0]!.status;
    assertEquals(await statusOf(), 'deletion_pending', 'what had begun may end first');

    await sql`UPDATE data_requests SET requested_at = now() - interval '4 minutes' WHERE id = ${asked.body.id}`;
    // Storage is away: no row may go before its file, or the file would be forgotten.
    const storage = Deno.env.get('R2_ENDPOINT')!;
    Deno.env.set('R2_ENDPOINT', 'http://127.0.0.1:9');
    await assertRejects(() => deleteAccount(asked.body.id, person.id));
    Deno.env.set('R2_ENDPOINT', storage);
    assertEquals(await statusOf(), 'deletion_pending');

    await runJobs(sql);
    await until(async () => (await statusOf()) === 'deleted', 'the account is deleted');
    for (const key of files) assertEquals(await isThere(key), false, key.split('/')[0]);

    // Every row of every table, also those of the sign-in service and of storage.
    const tables =
      await sql`SELECT c.oid::regclass::text AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind = 'r' AND n.nspname IN ('public', 'auth', 'storage', 'pgmq', 'net', 'vault')`;
    const found: string[] = [];
    for (const { name } of tables) {
      const rows = await sql`SELECT 1 FROM ${sql.unsafe(name)} x
        WHERE x::text ILIKE ${`%${person.email}%`} OR x::text LIKE ${`%${person.id}%`} OR x::text LIKE '%Asha Trace%' LIMIT 1`;
      if (rows.length) found.push(name);
    }
    assertEquals(found.sort(), ['data_requests', 'users'], 'only the empty row and the request');

    const sent = await fetch(late.upload.url, {
      method: 'PUT',
      headers: late.upload.headers,
      body: new Uint8Array(3),
    });
    await sent.body?.cancel();
    assertEquals(await isThere(`new/${late.id}`), true, 'the old link still worked');
    await sql`UPDATE file_deletions SET due_at = now() WHERE storage_key = ${`new/${late.id}`}`;
    await runJobs(sql);
    await until(async () => !(await isThere(`new/${late.id}`)), 'the late file is deleted');

    await until(
      async () => (await lastMail(person.email)).subject.includes('हटा दिया'),
      'the last email, in Hindi',
    );
    const again = await signIn(person.email);
    assert(again.id !== person.id, 'the same address can begin again');
    assertEquals((await me('GET', again.token)).body.displayName, null);
  }),
);

Deno.test('an export has the data and the photos, and ends when one of them is deleted', () =>
  withDatabase(async (sql) => {
    const [person, other] = await Promise.all([aShopper(), signIn()]);
    await send('POST', 'lists', person, { name: 'Diwali' });
    const key = crypto.randomUUID();
    const asked = await ask(person, 'export', key);
    assertEquals([asked.status, asked.body.status, asked.body.files], [202, 'open', []]);
    assertEquals((await ask(person, 'export', key)).body.id, asked.body.id, 'a double tap');
    assertEquals((await ask(person, 'export')).body.code, 'WRONG_STATE', 'one at a time');
    const read = async () => (await send('GET', `me/data-requests/${asked.body.id}`, person)).body;
    await runJobs(sql);
    await until(
      async () => (await runJobs(sql), (await read()).status === 'done'),
      'the export is made',
    );

    const ready = shape.dataRequest.parse(await read());
    assertEquals(
      ready.files.map(({ name }) => name),
      ['pehlook-1-of-1.zip'],
    );
    const days = (Date.parse(ready.availableUntil!) - Date.parse(ready.completedAt!)) / 86_400_000;
    assertEquals(Math.round(days), 7);
    const zip = new Uint8Array(await (await fetch(ready.files[0]!.url)).arrayBuffer());
    assertEquals(zip.length, ready.files[0]!.byteSize);
    const files = unzipSync(zip);
    assertEquals(Object.keys(files).sort(), ['data.json', `photos/person-${person.photo}.jpg`]);
    const view = (await send('GET', `media/${person.photo}`, person)).body.view.url;
    const photo = new Uint8Array(await (await fetch(view)).arrayBuffer());
    assertEquals(files[`photos/person-${person.photo}.jpg`], photo, 'the same photo');
    const data = JSON.parse(strFromU8(files['data.json']!));
    assertEquals([data.users.email, data.lists[0].name], [person.email, 'Diwali']);

    assertEquals((await send('GET', `me/data-requests/${asked.body.id}`, other)).status, 404);
    assertEquals(
      (await send('GET', `me/data-requests/${asked.body.id}`, { token: '' })).status,
      401,
    );

    await send('DELETE', `media/${person.photo}`, person);
    assertEquals((await read()).files, [], 'no longer offered');
    await runJobs(sql);
    await until(
      async () =>
        !(await fetch(ready.files[0]!.url).then(async (r) => (await r.body?.cancel(), r.ok))),
      'the ZIP is deleted',
    );
  }),
);

Deno.test('a large export comes in parts, and a child can ask for one too', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    const photo = { kind: 'product', mimeType: 'image/jpeg', byteSize: 10 };
    for (let i = 0; i < 3; i++) await send('POST', 'media', person, photo);
    // Really large, as two parts of 42 and 21 MB. What is inside is not looked at.
    const bytes = new Uint8Array(21 * 1024 * 1024);
    for (let at = 0; at < bytes.length; at += 65536) {
      crypto.getRandomValues(bytes.subarray(at, at + 65536));
    }
    for (const row of await sql`SELECT id FROM media_assets WHERE owner_user_id = ${person.id} AND status = 'pending'`) {
      await saveFile(`kept/${row.id}`, bytes, 'image/jpeg');
      await sql`UPDATE media_assets SET status = 'ready', storage_key = ${`kept/${row.id}`}, byte_size = ${bytes.length}, expires_at = NULL WHERE id = ${row.id}`;
    }
    const { id } = (await ask(person, 'export')).body;
    await runJobs(sql);
    const read = async () => (await send('GET', `me/data-requests/${id}`, person)).body;
    await until(
      async () => (await runJobs(sql), (await read()).status === 'done'),
      'all parts are made',
    );
    const { files } = await read();
    assertEquals(
      files.map(({ name }: { name: string }) => name),
      ['pehlook-1-of-2.zip', 'pehlook-2-of-2.zip'],
    );
    const inside: string[] = [];
    for (const { url } of files) {
      inside.push(
        ...Object.keys(unzipSync(new Uint8Array(await (await fetch(url)).arrayBuffer()))),
      );
    }
    assertEquals(inside.filter((name) => name.startsWith('photos/')).length, 4, 'each photo once');
    assertEquals(new Set(inside).size, 5);

    const child = await signIn();
    assertEquals((await ask(child, 'export')).status, 202);
    assertEquals((await ask(child, 'delete_account')).status, 202);
  }),
);

Deno.test('only the timer can start the jobs, and it really does', () =>
  withDatabase(async (sql) => {
    for (const secret of ['', 'wrong']) {
      const headers = { 'x-jobs-secret': secret };
      const { status, body } = await call('POST', '/functions/v1/jobs/privacy', { headers });
      assertEquals([status, body.code], [403, 'FORBIDDEN']);
    }
    const key = `kept/${crypto.randomUUID()}`;
    await saveFile(key, new Uint8Array([1]), 'image/png');
    await sql`SELECT delete_file(${key})`;
    await sql`SELECT call_jobs()`;
    await until(async () => !(await isThere(key)), 'the file is deleted');
    const [job] = await sql`SELECT schedule, command FROM cron.job WHERE jobname = 'privacy'`;
    assertEquals(job!.schedule, '*/5 * * * *');
    assertMatch(job!.command, /call_jobs/);
  }),
);

Deno.test('three exports a day, and a repeat or a refusal costs none', () =>
  withDatabase(async (sql) => {
    const person = await signIn();
    for (let round = 0; round < 3; round++) {
      const key = crypto.randomUUID();
      const same = await Promise.all([1, 2].map(() => ask(person, 'export', key)));
      for (let again = 0; again < 3; again++) same.push(await ask(person, 'export', key));
      assertEquals(
        same.map(({ status }) => status),
        [202, 202, 202, 202, 202],
      );
      assertEquals(new Set(same.map(({ body }) => body.id)).size, 1);
      // One is being made, and after the third the day is over as well.
      assertEquals((await ask(person, 'export')).status, round < 2 ? 409 : 429);
      await sql`UPDATE data_requests SET status = 'failed' WHERE id = ${same[0]!.body.id}`;
    }
    const refused = await ask(person, 'export');
    assertEquals([refused.status, refused.body.code], [429, 'TOO_MANY_REQUESTS']);
    const wait = Number(refused.headers.get('retry-after'));
    assert(wait > 86_000 && wait <= 86_400);
  }),
);

Deno.test('an export of more files than one call makes goes on at once, by itself', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    // Six photos that say they are large, so that each gets its own ZIP file.
    for (let i = 0; i < 6; i++) {
      const file = `kept/${crypto.randomUUID()}`;
      await saveFile(file, new Uint8Array([1]), 'image/jpeg');
      await sql`INSERT INTO media_assets (owner_user_id, kind, storage_key, mime_type, byte_size, status)
        VALUES (${person.id}, 'product', ${file}, 'image/jpeg', 42000000, 'ready')`;
    }
    // Only this one waits, and the timer itself has nothing else to start with.
    await sql`UPDATE data_requests SET status = 'failed' WHERE kind = 'export' AND status IN ('open', 'running')`;
    const { id } = (await ask(person, 'export')).body;
    await runJobs(sql);
    const read = async () => (await send('GET', `me/data-requests/${id}`, person)).body;
    await until(async () => (await read()).status === 'done', 'the other files are made too');
    assertEquals((await read()).files.length, 6);
  }),
);
