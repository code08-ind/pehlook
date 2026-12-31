import { assertEquals, assertMatch } from '@std/assert';
import postgres from 'postgres';
import { asService, call, databaseUrl, signIn, type SignedIn } from './local.ts';

const consents = (method: string, { token }: SignedIn, purpose = '', body?: unknown) =>
  call(method, `/functions/v1/me/consents${purpose && `/${purpose}`}`, { token, body });
async function anAdult() {
  const person = await signIn();
  await call('PATCH', '/functions/v1/me', { token: person.token, body: { adult: true } });
  return person;
}
const preview = (person: SignedIn) =>
  asService('POST', 'previews', { user_id: person.id, kind: 'space' });
const statuses = async (person: SignedIn) =>
  (await asService('GET', `previews?user_id=eq.${person.id}&select=status`)).body.map(
    ({ status }: { status: string }) => status,
  );
const agree = async (person: SignedIn, purpose = 'preview_processing') => {
  const { policyVersion } = (await consents('GET', person)).body;
  return consents('PUT', person, purpose, { policyVersion });
};

Deno.test('someone who has not declared their age gives no consent', async () => {
  const person = await signIn();
  for (const answer of [
    await consents('GET', person),
    await consents('PUT', person, 'marketing', { policyVersion: 'x' }),
    await consents('DELETE', person, 'marketing'),
  ]) {
    assertEquals([answer.status, answer.body.code], [403, 'ADULTS_ONLY']);
  }
});

Deno.test('nothing is agreed at first, and each use is given and ended on its own', async () => {
  const person = await anAdult();
  const { body } = await consents('GET', person);
  assertEquals(
    body.items.map((item: { purpose: string; granted: boolean }) => [item.purpose, item.granted]),
    [
      ['preview_processing', false],
      ['improve_accuracy', false],
      ['style_recommendations', false],
      ['marketing', false],
    ],
  );
  await agree(person, 'improve_accuracy');
  const given = (await agree(person)).body.items;
  assertEquals([given[0].granted, given[1].granted, given[3].granted], [true, true, false]);
  assertEquals(given[0].policyVersion, body.policyVersion);
  assertMatch(given[0].grantedAt, /^20\d\d-.*Z$/);
  const left = (await consents('DELETE', person, 'improve_accuracy')).body.items;
  assertEquals([left[0].granted, left[1].granted, left[1].grantedAt], [true, false, null]);
  assertEquals((await consents('DELETE', person, 'improve_accuracy')).status, 200, 'twice is fine');
});

Deno.test('an unknown use, an old text and a wrong body are refused', async () => {
  const person = await anAdult();
  const code = async (purpose: string, body: unknown) =>
    (await consents('PUT', person, purpose, body)).body.code;
  assertEquals(await code('everything', { policyVersion: 'x' }), 'NOT_FOUND');
  assertEquals(await code('marketing', { policyVersion: 'an-old-text' }), 'WRONG_STATE');
  assertEquals(await code('marketing', {}), 'INVALID_REQUEST');
  assertEquals((await consents('GET', person)).body.items[3].granted, false);
});

Deno.test('one person cannot change the consent of another', async () => {
  const [asha, ravi] = await Promise.all([anAdult(), anAdult()]);
  await agree(asha);
  await consents('DELETE', ravi, 'preview_processing');
  assertEquals((await consents('GET', asha)).body.items[0].granted, true);
  assertEquals((await consents('GET', ravi)).body.items[0].granted, false);
});

Deno.test('withdrawing also catches a preview that is half saved at that moment', async () => {
  const person = await anAdult();
  await agree(person);
  const sql = postgres(databaseUrl, { max: 2 });
  try {
    let withdrawing: Promise<{ status: number }> | undefined;
    await sql.begin(async (saving) => {
      await saving`INSERT INTO previews (user_id, kind) VALUES (${person.id}, 'space')`;
      withdrawing = consents('DELETE', person, 'preview_processing');
      // It must be waiting for this preview, not already finished without it.
      for (let i = 0; i < 100; i++) {
        const [found] = await sql`SELECT count(*)::int AS waiting FROM pg_locks l
          JOIN pg_stat_activity a USING (pid) WHERE NOT l.granted AND a.query LIKE '%withdraw_consent%'`;
        if (found!.waiting) return;
        await new Promise((done) => setTimeout(done, 20));
      }
      throw new Error('The withdrawal did not wait');
    });
    assertEquals((await withdrawing!).status, 200);
    assertEquals(await statuses(person), ['cancelled']);
    assertEquals((await preview(person)).body.code, 'PH001', 'and nothing new starts');
  } finally {
    await sql.end();
  }
});

Deno.test('many taps on agree at once make one record', async () => {
  const person = await anAdult();
  const answers = await Promise.all(Array.from({ length: 8 }, () => agree(person)));
  assertEquals(new Set(answers.map(({ status }) => status)), new Set([200]));
  assertEquals((await asService('GET', `consents?user_id=eq.${person.id}`)).body.length, 1);
});
