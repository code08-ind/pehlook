import { assert, assertEquals, assertNotEquals } from '@std/assert';
import en from '../../../packages/shared/i18n/en.json' with { type: 'json' };
import hi from '../../../packages/shared/i18n/hi.json' with { type: 'json' };
import { handle, type Method, open, type ProblemCode, ProblemError } from '../_shared/http.ts';

/** The same methods at the function's own address and below it, open to anyone. */
const anyone = (methods: Partial<Record<Method, (req: Request) => unknown>>) => {
  const all = Object.fromEntries(
    Object.entries(methods).map(([method, run]) => [method, open(({ req }) => run(req))]),
  );
  return handle('test', { '/': all, '/:token': all });
};

const CODES: [ProblemCode, number][] = [
  ['INVALID_REQUEST', 400],
  ['SIGN_IN_REQUIRED', 401],
  ['NO_CREDITS', 402],
  ['FORBIDDEN', 403],
  ['CONSENT_REQUIRED', 403],
  ['ADULTS_ONLY', 403],
  ['ACCOUNT_PAUSED', 403],
  ['NOT_FOUND', 404],
  ['WRONG_METHOD', 405],
  ['WRONG_STATE', 409],
  ['IDEMPOTENCY_CONFLICT', 409],
  ['PHOTO_UNREADABLE', 422],
  ['TOO_MANY_REQUESTS', 429],
  ['SERVER_ERROR', 500],
  ['PREVIEWS_PAUSED', 503],
];

const request = () => new Request('http://x/test/private-token-abc?phone=9999999999');

/** Runs one call and returns the answer with the lines it logged. */
async function logged(run: () => Promise<Response>) {
  const lines: string[] = [];
  const { log, error } = console;
  console.log = console.error = (...parts: unknown[]) => void lines.push(parts.join(' '));
  try {
    return { res: await run(), lines };
  } finally {
    Object.assign(console, { log, error });
  }
}

const failing = (code: ProblemCode) =>
  anyone({
    GET: () => {
      throw new ProblemError(code);
    },
  });

Deno.test('every problem has its status, a full problem body and the usual headers', async () => {
  for (const [code, status] of CODES) {
    const { res } = await logged(() => failing(code)(request()));
    const body = await res.json();
    assertEquals([res.status, body.status, body.code], [status, status, code]);
    assertEquals(body.type, 'about:blank');
    assert(body.title, code);
    assertEquals(body.requestId, res.headers.get('x-request-id'));
    assertEquals(res.headers.get('access-control-allow-origin'), '*', code);
    assertEquals(res.headers.get('cache-control'), 'no-store', code);
  }
});

Deno.test('the app has words in both languages for every problem it can meet', () => {
  for (const [code] of CODES) {
    // Only a programming mistake gives a wrong method, so the general words are enough.
    if (code === 'WRONG_METHOD') continue;
    const key = `errors.${code}`;
    assert(key in en && key in hi, key);
  }
});

Deno.test('a refused method names the ones that work', async () => {
  const { res } = await logged(() =>
    anyone({ GET: () => ({}), PUT: () => ({}) })(new Request('http://x/', { method: 'DELETE' })),
  );
  await res.body?.cancel();
  assertEquals(res.headers.get('allow'), 'GET, PUT, OPTIONS');
});

Deno.test('the log never holds the address, because private links carry secrets', async () => {
  for (const run of [anyone({ GET: () => ({}) }), failing('NOT_FOUND')]) {
    const { res, lines } = await logged(() => run(request()));
    await res.body?.cancel();
    assertEquals(lines.length, 1);
    const line = JSON.parse(lines[0]!);
    assertEquals(Object.keys(line), ['function', 'requestId', 'method', 'status', 'ms']);
    assert(!lines[0]!.includes('private-token-abc') && !lines[0]!.includes('9999999999'));
  }
});

Deno.test('every request has its own ID', async () => {
  const run = anyone({ GET: () => ({}) });
  const first = await logged(() => run(request()));
  const second = await logged(() => run(request()));
  await first.res.body?.cancel();
  await second.res.body?.cancel();
  assertNotEquals(first.res.headers.get('x-request-id'), second.res.headers.get('x-request-id'));
});

Deno.test(
  'a rule raised by the database becomes its problem, and other errors stay hidden',
  async () => {
    const raised = (code: string) =>
      anyone({
        GET: () => {
          throw Object.assign(new Error('asha@example.com'), { code });
        },
      });
    for (const [raise, code] of [
      ['PH001', 'CONSENT_REQUIRED'],
      ['PH002', 'WRONG_STATE'],
      ['PH003', 'IDEMPOTENCY_CONFLICT'],
      ['PH004', 'NOT_FOUND'],
      ['PH005', 'PREVIEWS_PAUSED'],
      ['PH006', 'INVALID_REQUEST'],
      ['PH007', 'NO_CREDITS'],
      ['23505', 'SERVER_ERROR'],
      ['constructor', 'SERVER_ERROR'],
    ] as const) {
      const { res } = await logged(() => raised(raise)(request()));
      const text = await res.text();
      assertEquals(JSON.parse(text).code, code);
      assert(!text.includes('asha'));
    }
  },
);
