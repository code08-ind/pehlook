// Runs by itself, after the live tests, because it fills the preview queues.
import { assert, assertEquals } from '@std/assert';
import postgres from 'postgres';
import { anAdult, databaseUrl } from '../live/local.ts';
import { aShopper, send, type Shopper, wish } from '../live/people.ts';

async function withDatabase(run: (sql: postgres.Sql) => Promise<void>) {
  const sql = postgres(databaseUrl, { max: 30 });
  try {
    await run(sql);
  } finally {
    await sql.end();
  }
}
const clean = async (sql: postgres.Sql, { id }: Shopper) => {
  await sql`UPDATE previews SET status = 'cancelled' WHERE user_id = ${id} AND status = 'queued'`;
  for (const queue of ['q_preview_free', 'q_preview_paid']) {
    await sql`DELETE FROM pgmq.${sql(queue)} q USING previews p
      WHERE (q.message ->> 'previewId')::uuid = p.id AND p.user_id = ${id}`;
  }
};
const balance = async (sql: postgres.Sql, { id }: Shopper) => {
  const [row] = await sql`SELECT a.free_balance, a.paid_balance,
      (SELECT coalesce(sum(change) FILTER (WHERE bucket = 'free'), 0)::int FROM credit_entries WHERE account_id = a.id) AS free_sum,
      (SELECT coalesce(sum(change) FILTER (WHERE bucket = 'paid'), 0)::int FROM credit_entries WHERE account_id = a.id) AS paid_sum
    FROM credit_accounts a WHERE a.user_id = ${id}`;
  assertEquals([row!.free_sum, row!.paid_sum], [row!.free_balance, row!.paid_balance], 'entries');
  return { free: row!.free_balance as number, paid: row!.paid_balance as number };
};
const buy = (sql: postgres.Sql, { id }: Shopper, count: number) =>
  sql`INSERT INTO credit_entries (account_id, change, bucket, reason)
    SELECT id, ${count}, 'paid', 'pack_purchase' FROM credit_accounts WHERE user_id = ${id}`;
/**
 * Needs no photo. Requests with the same photo wait for each other there, and would reach the
 * credits one by one, so that a missing lock on the account went unnoticed.
 */
const ageing = ({ variant }: Shopper) => ({
  kind: 'ageing',
  items: [{ variantId: variant }],
  options: { years: 3 },
});
/** The new preview, or the code of the refusal. */
const start = (sql: postgres.Sql, person: Shopper, key: string) =>
  sql`SELECT start_preview(${person.id}, ${key}, ${sql.json(ageing(person))}) AS id`.then(
    ([row]) => row!.id as string,
    (error) => String(error.code),
  );
const keys = (count: number) => Array.from({ length: count }, () => crypto.randomUUID());

Deno.test('1,000 requests at once take exactly what there is', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    await sql`SELECT read_credits(${person.id})`;
    await buy(sql, person, 300);
    // Every key twice, as from a double tap: 500 wishes for 305 previews.
    const wishes = keys(500);
    const answers = await Promise.all([...wishes, ...wishes].map((key) => start(sql, person, key)));
    const made = answers.filter((answer) => answer !== 'PH007');
    assertEquals(new Set(made).size, 305);
    assertEquals(new Set(answers).size, 306, 'and no other error');
    assertEquals(await balance(sql, person), { free: 0, paid: 0 });
    await clean(sql, person);
    assertEquals(await balance(sql, person), { free: 5, paid: 300 }, 'all given back');
  }),
);

Deno.test('starting, ending, buying and a new month at once never lose or make a credit', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    await sql`SELECT read_credits(${person.id})`;
    await buy(sql, person, 100);
    await Promise.all(keys(40).map((key) => start(sql, person, key)));
    const taken = await sql`SELECT id FROM previews WHERE user_id = ${person.id}`;
    assertEquals(taken.length, 40);
    // Back to last month, so that the many requests below all find a new one.
    await sql`UPDATE credit_entries SET external_reference = NULL WHERE reason = 'monthly_free'
      AND account_id = (SELECT id FROM credit_accounts WHERE user_id = ${person.id})`;
    await sql`UPDATE credit_accounts SET free_month = free_month - interval '1 month' WHERE user_id = ${person.id}`;
    const codes = await Promise.all([
      // First, so that they all meet the new month together.
      ...keys(500).map(() => sql`SELECT read_credits(${person.id})`.then(() => 'ok')),
      ...keys(400).map((key) => start(sql, person, key)),
      // Each ends twice, as when a person cancels while a worker gives up.
      ...[...taken, ...taken].map(({ id }) =>
        sql`UPDATE previews SET status = 'cancelled' WHERE id = ${id} AND status = 'queued'`.then(
          () => 'ok',
        ),
      ),
      ...keys(20).map(() => buy(sql, person, 1).then(() => 'ok')),
    ]);
    assert(codes.every((code) => code === 'ok' || code === 'PH007' || code.length === 36));
    const entries = await sql`SELECT reason, count(*)::int AS times FROM credit_entries
      WHERE account_id = (SELECT id FROM credit_accounts WHERE user_id = ${person.id}) GROUP BY reason`;
    const times = Object.fromEntries(entries.map((row) => [row.reason, row.times]));
    assertEquals(
      [times.preview_return, times.monthly_free],
      [40, 2],
      'given back once, one new month',
    );
    await balance(sql, person);
    await clean(sql, person);
    // 5 free ones were used last month and came back, so this month has 10 at the end.
    assertEquals(await balance(sql, person), { free: 10, paid: 120 });
  }),
);

Deno.test('ten taps with five credits make five previews, through the API', () =>
  withDatabase(async (sql) => {
    const person = await aShopper();
    const answers = await Promise.all(
      keys(10).map((key) => send('POST', 'previews', person, wish(person), key)),
    );
    const count = (status: number) => answers.filter((answer) => answer.status === status).length;
    assertEquals([count(202), count(402)], [5, 5]);
    assertEquals(answers.find(({ status }) => status === 402)!.body.code, 'NO_CREDITS');
    await clean(sql, person);
  }),
);

Deno.test('credits are read with their history, page by page, and only by their owner', () =>
  withDatabase(async (sql) => {
    const [person, other] = await Promise.all([aShopper(), anAdult()]);
    const first = await send('POST', 'previews', person, {
      ...wish(person),
      sponsorTag: 'https://x.in/t/NOSUCHTAG234',
    });
    assertEquals([first.status, first.body.creditsLeft], [202, 4], 'an unknown tag pays nothing');
    await send('POST', `previews/${first.body.id}/cancel`, person);
    assertEquals(
      (await send('GET', `previews/${first.body.id}`, person)).body.creditReturned,
      true,
    );

    const { body } = await send('GET', 'credits', person);
    assertEquals([body.freeLeft, body.paidLeft, body.history.nextCursor], [5, 0, null]);
    assert(Date.parse(body.freeResetsAt) > Date.now());
    const reasons = body.history.items.map(({ reason }: { reason: string }) => reason);
    assertEquals(reasons, ['preview_return', 'preview_reserve', 'monthly_free'], 'newest first');

    const seen: string[] = [];
    for (let cursor: string | null = ''; cursor !== null;) {
      const path: string = `credits?limit=1${cursor && `&cursor=${encodeURIComponent(cursor)}`}`;
      const { history } = (await send('GET', path, person)).body;
      assertEquals(history.items.length, 1);
      seen.push(history.items[0].reason);
      cursor = history.nextCursor;
    }
    assertEquals(seen, reasons, 'the same, one at a time');
    for (const query of [
      'limit=0',
      'limit=101',
      'limit=x',
      'cursor=x',
      `cursor=${btoa('["a","b"]')}`,
    ]) {
      assertEquals((await send('GET', `credits?${query}`, person)).status, 400, query);
    }
    assertEquals((await send('GET', 'credits', other)).body.history.items.length, 1);
    assertEquals((await send('GET', 'credits', { token: '' })).status, 401);
    await clean(sql, person);
  }),
);
