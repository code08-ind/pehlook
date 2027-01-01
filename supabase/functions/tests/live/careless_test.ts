import { assertEquals } from '@std/assert';
import { aShopper, send } from './people.ts';
import { anAdult, call, me } from './local.ts';

const problem = ({ status, body }: Awaited<ReturnType<typeof me>>) => [status, body.code];

Deno.test(
  'a token that can not even be read asks to sign in, and is no fault of ours',
  async () => {
    const { token } = await anAdult();
    const [head, body, mark] = token.split('.');
    for (const bad of [
      'abc.def.ghi',
      'x',
      '..',
      'eyJhbGciOiJIUzI1NiJ9.bm90anNvbg.sig',
      `${head}.${body}`,
      `${head}.${body}.`,
      `${head}.${body}.${mark}.${mark}`,
      `${head}.e30.${mark}`,
      `e30.${body}.${mark}`,
      `bnVsbA.${body}.${mark}`,
      // Not UTF-8, and ways to sign that do not exist or do not belong to the key.
      `${head}.${btoa('{"a":"\xff"}')}.${mark}`,
      `${btoa('{"a":"\xff"}')}.${body}.${mark}`,
      ...['XX999', 5, 'RS256', 'none'].map((alg) => {
        const real = JSON.parse(atob(head!.replaceAll('-', '+').replaceAll('_', '/')));
        return `${btoa(JSON.stringify({ ...real, alg }))}.${body}.${mark}`;
      }),
      `${head}.bnVsbA.${mark}`,
      `${head}.${body}.${mark!.slice(0, -4)}AAAA`,
    ]) {
      assertEquals(problem(await me('GET', bad)), [401, 'SIGN_IN_REQUIRED'], bad.slice(0, 40));
    }
    assertEquals((await me('GET', token)).status, 200);
  },
);

Deno.test('text that can not be kept is refused, and every other text is kept', async () => {
  const person = await anAdult();
  for (const bad of ['a\u0000b', 'x\ud800y']) {
    for (const [method, path, body] of [
      ['PATCH', 'me', { displayName: bad }],
      ['PATCH', 'me', { profile: { sizes: { shirt: bad } } }],
      ['POST', 'lists', { name: bad }],
      ['POST', 'owned-items', { name: bad, group: 'decor' }],
      ['POST', 'scans', { method: 'barcode', code: bad }],
      ['POST', 'lists', { name: 'a', [bad]: 1 }],
    ] as const) {
      assertEquals(problem(await send(method, path, person, body)), [400, 'INVALID_REQUEST'], path);
    }
  }
  const name = 'दीवाली 🪔👨‍👩‍👧 “list”';
  assertEquals((await send('POST', 'lists', person, { name })).body.name, name);
});

Deno.test('dates that no calendar has are refused', async () => {
  const person = await anAdult();
  const cursor = (time: string) => `cursor=${btoa(JSON.stringify([time, crypto.randomUUID()]))}`;
  for (const path of [
    'scans?from=0000-01-01T00:00:00Z',
    'scans?to=9999-12-31T23:59:59Z',
    `lists?${cursor('2027-01-01T00:00:00+23:59')}`,
    `credits?${cursor('0000-01-01T00:00:00+00:00')}`,
  ]) {
    assertEquals(problem(await send('GET', path, person)), [400, 'INVALID_REQUEST'], path);
  }
  for (const purchasedOn of ['0000-01-01', '9999-12-31', '2026-02-30']) {
    const thing = { name: 'Bed', group: 'furniture', purchasedOn };
    assertEquals((await send('POST', 'owned-items', person, thing)).status, 400, purchasedOn);
  }
  // Well formed, with the largest time zone there is: it is only another way to write a moment.
  const odd = encodeURIComponent('2026-01-01T00:00:00+23:59');
  assertEquals((await send('GET', `scans?from=${odd}`, person)).status, 200);
});

Deno.test('sending the same upload again is not counted as another one', async () => {
  const person = await aShopper();
  const key = crypto.randomUUID();
  const photo = { kind: 'product', mimeType: 'image/jpeg', byteSize: 10 };
  const ids = new Set<string>();
  for (let round = 0; round < 7; round++) {
    const answers = await Promise.all(
      Array.from({ length: 10 }, () => send('POST', 'media', person, photo, key)),
    );
    for (const { status, body } of answers) {
      assertEquals(status, 201);
      ids.add(body.id);
    }
  }
  assertEquals(ids.size, 1, '70 times, where 60 uploads an hour are allowed');
  await call('DELETE', `/functions/v1/media/${[...ids][0]}`, { token: person.token });
});
