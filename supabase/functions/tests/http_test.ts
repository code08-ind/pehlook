import { assert, assertEquals, assertMatch } from '@std/assert';
import { handle, ProblemError } from '../_shared/http.ts';

const at = (method: string) => new Request('http://x/test?secret=abc', { method });

Deno.test('answers with JSON and a request ID', async () => {
  const res = await handle('test', { GET: () => ({ a: 1 }) })(at('GET'));
  assertEquals(await res.json(), { a: 1 });
  assertMatch(res.headers.get('x-request-id') ?? '', /^[0-9a-f-]{36}$/);
});

Deno.test('a thrown problem keeps its code', async () => {
  const res = await handle('test', {
    GET: () => {
      throw new ProblemError('NOT_FOUND');
    },
  })(at('GET'));
  assertEquals(res.status, 404);
  assertEquals(res.headers.get('content-type'), 'application/problem+json');
  assertEquals((await res.json()).code, 'NOT_FOUND');
});

Deno.test('an unexpected error hides its reason', async () => {
  const res = await handle('test', {
    GET: () => {
      throw new Error('database password is 123');
    },
  })(at('GET'));
  assertEquals(res.status, 500);
  assert(!(await res.text()).includes('123'));
});

Deno.test('other methods are refused, and browsers may ask first', async () => {
  const test = handle('test', { GET: () => ({}) });
  assertEquals((await test(at('POST'))).status, 405);
  const ask = await test(at('OPTIONS'));
  assertEquals(ask.status, 204);
  assertEquals(ask.headers.get('access-control-allow-methods'), 'GET, OPTIONS');
});
