// Two things at the same moment. Runs by itself, because it fills the preview queues.
import { assertEquals } from '@std/assert';
import postgres from 'postgres';
import { anAdult, databaseUrl } from '../live/local.ts';
import { aShopper, type Shopper, wish } from '../live/people.ts';

async function withDatabase(run: (sql: postgres.Sql) => Promise<void>) {
  const sql = postgres(databaseUrl, { max: 12 });
  try {
    await run(sql);
  } finally {
    await sql.end();
  }
}
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** 'ok', or the database's code. 40P01 is a deadlock. */
const codeOf = (run: Promise<unknown>) =>
  run.then(
    () => 'ok',
    (error) => String(error.code),
  );
const start = (sql: postgres.Sql, person: Shopper, body: object = wish(person)) =>
  sql`SELECT start_preview(${person.id}, ${crypto.randomUUID()}, ${sql.json(body as never)}) AS id`;
const left = async (sql: postgres.Sql, { id }: Shopper) =>
  (await sql`SELECT count(*)::int AS n FROM previews WHERE user_id = ${id}`)[0]!.n;
/** Another photo of the same person, without sending a file. */
async function aPhotoRow(sql: postgres.Sql, { id }: { id: string }, kind: string) {
  const key = `kept/${crypto.randomUUID()}`;
  const [row] =
    await sql`INSERT INTO media_assets (owner_user_id, kind, storage_key, mime_type, status)
    VALUES (${id}, ${kind}, ${key}, 'image/jpeg', 'ready') RETURNING id`;
  return row!.id as string;
}

for (const kind of ['person', 'space'] as const) {
  Deno.test(`a ${kind} photo deleted while a preview of it starts takes that preview too`, () =>
    withDatabase(async (sql) => {
      const person = await aShopper();
      const photo = await aPhotoRow(sql, person, kind);
      const [space] = await sql`INSERT INTO spaces (user_id, kind, name, photo_media_id)
        VALUES (${person.id}, 'room', 'Room', ${kind === 'space' ? photo : null}) RETURNING id`;
      const body =
        kind === 'person'
          ? { ...wish(person), subjectMediaId: photo }
          : { kind, spaceId: space!.id, items: wish(person).items };
      let deleting!: Promise<unknown>;
      await sql.begin(async (open) => {
        await start(open as unknown as postgres.Sql, person, body);
        deleting = sql`SELECT delete_photo(${person.id}, ${photo})`.execute();
        await pause(300);
      });
      await deleting;
      assertEquals(await left(sql, person), 0);
    }),
  );
}

Deno.test('a preview that starts while an older one goes with its photo never deadlocks', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    const codes: string[] = [];
    for (let round = 0; round < 15; round++) {
      const photo = await aPhotoRow(sql, person, 'person');
      const body = { ...wish(person), subjectMediaId: photo };
      await start(sql, person, body);
      codes.push(
        ...(await Promise.all([
          codeOf(start(sql, person, body)),
          codeOf(sql`SELECT delete_photo(${person.id}, ${photo})`),
          codeOf(start(sql, person, body)),
        ])),
      );
      assertEquals(await left(sql, person), 0, 'nothing stays behind');
    }
    assertEquals(
      codes.filter((code) => !['ok', 'PH004'].includes(code)),
      [],
    );
  }),
);

Deno.test('a picture that is ready while the account is deleted never deadlocks', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    const [{ id } = { id: '' }] = await start(sql, person);
    await sql`UPDATE previews SET status = 'generating' WHERE id = ${id}`;
    let asking!: Promise<string>;
    const saving = codeOf(
      sql.begin(async (open) => {
        // As finish_preview does: first the preview, then its picture, which names the person.
        await open`UPDATE previews SET status = 'checking_output' WHERE id = ${id}`;
        const key = crypto.randomUUID();
        asking = codeOf(
          sql`SELECT ask_data_request(${person.id}, ${key}, 'delete_account')`.execute(),
        );
        await pause(300);
        await open`INSERT INTO media_assets (owner_user_id, kind, storage_key, mime_type, status)
          VALUES (${person.id}, 'generated', ${`made/${crypto.randomUUID()}`}, 'image/png', 'ready')`;
      }),
    );
    assertEquals([await saving, await asking], ['ok', 'ok']);
  }),
);

Deno.test('a bill for two things goes, also when both are deleted at once', () =>
  withDatabase(async (sql) => {
    const person = await anAdult();
    for (let round = 0; round < 10; round++) {
      const bill = await aPhotoRow(sql, person, 'document');
      const items = await sql`INSERT INTO owned_items (user_id, product_group, name, bill_media_id)
        SELECT ${person.id}, 'decor', 'Thing', ${bill} FROM generate_series(1, 2) RETURNING id`;
      await Promise.all(items.map(({ id }) => sql`SELECT delete_owned_item(${person.id}, ${id})`));
      const [row] = await sql`SELECT status FROM media_assets WHERE id = ${bill}`;
      assertEquals(row!.status, 'deleted');
    }
  }),
);

Deno.test('a photo deleted while its preview ends never deadlocks', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    const [{ id } = { id: '' }] = await start(sql, person);
    let deleting!: Promise<string>;
    const ending = codeOf(
      sql.begin(async (open) => {
        // As end_preview does: the same row twice. The second time, Postgres looks at the photo too.
        await open`UPDATE previews SET status = 'checking_output' WHERE id = ${id}`;
        deleting = codeOf(sql`SELECT delete_photo(${person.id}, ${person.photo})`.execute());
        await pause(300);
        await open`UPDATE previews SET status = 'failed', completed_at = now() WHERE id = ${id}`;
      }),
    );
    assertEquals([await ending, await deleting], ['ok', 'ok']);
    assertEquals(await left(sql, person), 0);
  }),
);

Deno.test('no preview waits for a worker once the account is being deleted', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    let asking!: Promise<unknown>;
    await sql.begin(async (open) => {
      await start(open as unknown as postgres.Sql, person);
      const key = crypto.randomUUID();
      asking = sql`SELECT ask_data_request(${person.id}, ${key}, 'delete_account')`.execute();
      await pause(300);
    });
    await asking;
    const rows = await sql`SELECT status FROM previews WHERE user_id = ${person.id}`;
    assertEquals(
      rows.map(({ status }) => status),
      ['cancelled'],
    );
    assertEquals(await codeOf(start(sql, person)), 'PH002', 'and no other can start');
  }),
);
