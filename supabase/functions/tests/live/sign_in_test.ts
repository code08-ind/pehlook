import { assert, assertEquals, assertMatch } from '@std/assert';
import * as local from './local.ts';

const { askCode, asService, call, lastMail, me, newEmail, signIn, useCode } = local;
const refused = async (token: string | undefined, code = 'SIGN_IN_REQUIRED', status = 401) => {
  const { status: got, body } = await me('GET', token);
  assertEquals([got, body.code], [status, code]);
};

Deno.test('a code by email signs in, and the email is in both languages', async () => {
  const email = newEmail();
  assertEquals((await askCode(email)).status, 200);
  assertEquals(
    (await asService('GET', `users?email=eq.${email}`)).body,
    [],
    'nothing before proof',
  );
  const { subject, html } = await lastMail(email);
  const code = /^(\d{8}) is your Pehlook code$/.exec(subject)?.[1];
  assert(code && html.includes(code) && html.includes('10 minutes') && html.includes('10 मिनट'));

  const { status, body } = await useCode(email, code);
  assertEquals([status, body.expires_in], [200, 900]);
  const mine = await me('GET', body.access_token);
  assertEquals(mine.status, 200);
  assertEquals(mine.body, {
    id: body.user.id,
    email,
    displayName: null,
    locale: 'en-IN',
    adult: false,
    profile: { heightMm: null, householdSize: null, sizes: {}, stylePreferences: {} },
  });
  assertEquals((await useCode(email, code)).status, 403, 'a code works once');
});

Deno.test('a wrong code, or a code for another address, does not sign in', async () => {
  const [mine, other] = [newEmail(), newEmail()];
  await askCode(mine);
  await askCode(other);
  const code = (await lastMail(mine)).subject.slice(0, 8);
  const wrong = code === '00000000' ? '11111111' : '00000000';
  assertEquals((await useCode(mine, wrong)).status, 403);
  assertEquals((await useCode(other, code)).status, 403);
  assertEquals((await useCode(mine, code)).status, 200, 'the right one still works');
});

Deno.test('a password is never enough, for a new or an existing account', async () => {
  const password = 'correct-horse-battery';
  const withPassword = (email: string) =>
    call('POST', '/auth/v1/token?grant_type=password', { body: { email, password } });

  const stranger = newEmail();
  const made = await call('POST', '/auth/v1/signup', { body: { email: stranger, password } });
  assert(!made.body.access_token, 'an unproven address is not signed in');
  assertEquals((await withPassword(stranger)).status, 400);
  // The owner of the address signs in later. The first person's password still opens nothing.
  await new Promise((done) => setTimeout(done, 1100));
  await signIn(stranger);
  assertEquals((await withPassword(stranger)).status, 400);

  const person = await signIn();
  await call('PUT', '/auth/v1/user', { token: person.token, body: { password } });
  assertEquals((await withPassword(person.email)).status, 400);
});

Deno.test('no token, a broken one, a forged one and the public keys are refused', async () => {
  const { token } = await signIn();
  const [head, claims, signature] = token.split('.') as [string, string, string];
  const swap = (change: object) =>
    btoa(
      JSON.stringify({
        ...JSON.parse(atob(claims.replace(/-/g, '+').replace(/_/g, '/'))),
        ...change,
      }),
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  const unsigned = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' })).replace(/=+$/, '');
  await refused(undefined);
  await refused('not-a-token');
  await refused(`${head}.${swap({ sub: crypto.randomUUID() })}.${signature}`);
  await refused(`${head}.${swap({ exp: 9999999999 })}.${signature}`);
  await refused(`${unsigned}.${claims}.`);
  await refused(local.appKey);
  await refused(local.serviceKey);
  assertEquals((await me('GET', token)).status, 200);
});

Deno.test('signing out works at once, on this phone or on all', async () => {
  const email = newEmail();
  const phone = await signIn(email);
  await new Promise((done) => setTimeout(done, 1100));
  const tablet = await signIn(email);
  assertEquals(phone.id, tablet.id);

  await call('POST', '/auth/v1/logout?scope=local', { token: phone.token });
  await refused(phone.token);
  assertEquals((await me('GET', tablet.token)).status, 200, 'the other phone stays');

  await new Promise((done) => setTimeout(done, 1100));
  const again = await signIn(email);
  await call('POST', '/auth/v1/logout?scope=global', { token: tablet.token });
  await refused(tablet.token);
  await refused(again.token);
});

Deno.test('a person reads and changes only their own account', async () => {
  const [asha, ravi] = await Promise.all([signIn(), signIn()]);
  const changes = {
    displayName: '  आशा ',
    locale: 'hi-IN',
    adult: true,
    profile: { heightMm: 1620, sizes: { shirt: 'M' }, stylePreferences: { colours: ['blue'] } },
  };
  const saved = await me('PATCH', asha.token, changes);
  assertEquals(saved.status, 200);
  assertEquals(saved.body, {
    id: asha.id,
    email: asha.email,
    displayName: 'आशा',
    locale: 'hi-IN',
    adult: true,
    profile: { ...changes.profile, householdSize: null },
  });
  // One change leaves the rest, and null empties.
  const next = await me('PATCH', asha.token, { profile: { heightMm: null, householdSize: 4 } });
  assertEquals(next.body.profile, { ...changes.profile, heightMm: null, householdSize: 4 });
  assertEquals([next.body.displayName, next.body.adult], ['आशा', true]);
  const other = (await me('GET', ravi.token)).body;
  assertEquals([other.id, other.displayName, other.adult], [ravi.id, null, false]);
});

Deno.test('the adult declaration keeps its first date and cannot be taken back', async () => {
  const { id, token } = await signIn();
  const date = async () =>
    (await asService('GET', `users?id=eq.${id}&select=adult_declared_at`)).body[0]
      .adult_declared_at;
  assertEquals(await date(), null);
  await me('PATCH', token, { adult: true });
  const first = await date();
  assertMatch(first, /^20\d\d-/);
  await me('PATCH', token, { adult: true });
  assertEquals(await date(), first);
  assertEquals((await me('PATCH', token, { adult: false })).status, 400);
  assertEquals(await date(), first);
});

Deno.test('wrong changes are refused whole, and not repeated in the answer', async () => {
  const { token } = await signIn();
  for (const wrong of [
    { displayName: '   ' },
    { displayName: 'x'.repeat(61) },
    { locale: 'fr-FR' },
    { status: 'active' },
    { id: crypto.randomUUID() },
    { email: 'other@example.com' },
    { profile: { heightMm: 499 } },
    { profile: { heightMm: 1620.5 } },
    { profile: { user_id: crypto.randomUUID() } },
    { profile: { sizes: { __proto__x: 'M' } } },
    { displayName: 'Asha', profile: { householdSize: 0 } },
    [],
    'text',
    null,
  ]) {
    const { status, body } = await me('PATCH', token, wrong);
    assertEquals([status, body.code], [400, 'INVALID_REQUEST'], JSON.stringify(wrong));
  }
  assertEquals((await me('GET', token)).body.displayName, null, 'nothing was saved');
});

Deno.test('a paused account and one being deleted are stopped at once', async () => {
  const { id, token } = await signIn();
  await asService('PATCH', `users?id=eq.${id}`, { status: 'suspended' });
  await refused(token, 'ACCOUNT_PAUSED', 403);
  assertEquals((await me('PATCH', token, { displayName: 'x' })).status, 403);
  await asService('PATCH', `users?id=eq.${id}`, { status: 'active' });
  assertEquals((await me('GET', token)).status, 200);
  await asService('PATCH', `users?id=eq.${id}`, { status: 'deletion_pending' });
  await refused(token);
});

Deno.test('after 120 requests in a minute a person waits, and others do not', async () => {
  const [busy, other] = await Promise.all([signIn(), signIn()]);
  // As if 115 were used, also when they come at the same moment.
  await asService('POST', 'rate_limits', { key: `user:${busy.id}`, used: 115 });
  const answers = await Promise.all(Array.from({ length: 10 }, () => me('GET', busy.token)));
  assertEquals(answers.filter(({ status }) => status === 200).length, 5);
  const stopped = answers.find(({ status }) => status === 429)!;
  assertEquals(stopped.body.code, 'TOO_MANY_REQUESTS');
  const wait = Number(stopped.headers.get('retry-after'));
  assert(wait >= 1 && wait <= 60, String(wait));
  assertEquals((await me('GET', other.token)).status, 200);
});

Deno.test('an address that does not exist is not found, signed in or not', async () => {
  const { token } = await signIn();
  for (const who of [undefined, token]) {
    assertEquals((await call('GET', '/functions/v1/me/nothing', { token: who })).status, 404);
  }
});
