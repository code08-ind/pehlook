import { assert, assertEquals } from '@std/assert';
import { handle, type Method, open, ProblemError, readJson } from '../_shared/http.ts';

/** The same methods at the function's own address and below it, open to anyone. */
const anyone = (methods: Partial<Record<Method, (req: Request) => unknown>>) => {
  const all = Object.fromEntries(
    Object.entries(methods).map(([method, run]) => [method, open(({ req }) => run(req))]),
  );
  return handle('test', { '/': all, '/:token': all });
};

/** Runs a request and returns the answer with everything it logged. */
async function run(req: Request, work: (req: Request) => unknown) {
  const { error, log } = console;
  const lines: string[] = [];
  console.error = console.log = (line: string) => void lines.push(line);
  try {
    const res = await anyone({ GET: work, POST: work })(req);
    return { res, logs: lines.join('\n') };
  } finally {
    Object.assign(console, { error, log });
  }
}
const post = (body: string) => new Request('http://x/test', { method: 'POST', body });
const PERSONAL = 'asha@example.com 9812345678';

Deno.test('an unexpected error is logged without its message', async () => {
  for (const message of [PERSONAL, `first line\n    at ${PERSONAL}`, `x (${PERSONAL}:1:2)`]) {
    const { res, logs } = await run(new Request('http://x/test'), () => {
      throw Object.assign(new TypeError(message), { code: '23505', detail: PERSONAL });
    });
    assertEquals(res.status, 500);
    assert(!logs.includes('asha') && !logs.includes('98123'), logs);
    const line = JSON.parse(logs.split('\n')[0]!);
    assertEquals([line.error, line.code], ['TypeError', '23505']);
    assert(
      line.at.some((at: string) => at.includes('http_logs_test.ts')),
      'says where it happened',
    );
  }
});

Deno.test('a parse error that nobody caught does not reach the log', async () => {
  const { logs } = await run(post(PERSONAL), (req) => req.json());
  assert(logs.includes('SyntaxError'));
  assert(!logs.includes('asha'), logs);
});

Deno.test('a code that could be personal is left out', async () => {
  const { logs } = await run(new Request('http://x/test'), () => {
    throw Object.assign(new Error('x'), { code: PERSONAL });
  });
  assert(!logs.includes('asha'), logs);
});

Deno.test("a body that is not JSON is the sender's mistake, and is not logged", async () => {
  const { res, logs } = await run(post(PERSONAL), readJson);
  assertEquals([res.status, (await res.json()).code], [400, 'INVALID_REQUEST']);
  assert(!logs.includes('asha'), logs);
  assertEquals(await readJson(post('{"a":1}')), { a: 1 });
});

Deno.test('a method named like a built-in property is refused', async () => {
  for (const method of ['toString', 'constructor', 'hasOwnProperty']) {
    const { res } = await run(new Request('http://x/test', { method }), () => {
      throw new ProblemError('NOT_FOUND');
    });
    assertEquals(res.status, 405);
  }
});
