import { assertEquals, assertNotEquals } from '@std/assert';
import { call, me, signIn } from './local.ts';

const wait = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));
const renew = (refresh_token: string) =>
  call('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token } });

Deno.test('renewing gives new tokens, and using an old one again ends the sign-in', async () => {
  const first = await signIn();
  const second = await renew(first.refresh);
  const third = await renew(second.body.refresh_token);
  assertEquals([second.status, third.status], [200, 200]);
  assertNotEquals(first.refresh, third.body.refresh_token);
  assertEquals((await me('GET', third.body.access_token)).status, 200);

  // Within 10 seconds it may be a bad connection. After that it is a stolen token.
  await wait(10.5);
  assertEquals((await renew(first.refresh)).status, 400);
  const { status, body } = await me('GET', third.body.access_token);
  assertEquals([status, body.code], [401, 'SIGN_IN_REQUIRED'], 'out at once');
  // The service counts the same 10 seconds for the token it has just taken away.
  await wait(10.5);
  assertEquals((await renew(third.body.refresh_token)).status, 400, 'and can not come back');
});

Deno.test(
  'the last token before this one still works, for a phone that lost the answer',
  async () => {
    // The sign-in service allows this on purpose, and we can't change it: see docs/04-API-Design.md.
    const first = await signIn();
    const second = await renew(first.refresh);
    await wait(10.5);
    const again = await renew(first.refresh);
    assertEquals([again.status, again.body.refresh_token], [200, second.body.refresh_token]);
  },
);
