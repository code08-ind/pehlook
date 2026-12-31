/** Titles for logs and developers. The apps show their own words for each code. */
const PROBLEMS = {
  INVALID_REQUEST: [400, 'Something in the request is missing or wrong'],
  SIGN_IN_REQUIRED: [401, 'Sign in first'],
  FORBIDDEN: [403, 'Not allowed'],
  NOT_FOUND: [404, 'Not found'],
  WRONG_METHOD: [405, 'Wrong method'],
  TOO_MANY_REQUESTS: [429, 'Too many tries'],
  SERVER_ERROR: [500, 'Something went wrong'],
} as const;
export type ProblemCode = keyof typeof PROBLEMS;

/** Throw this to send an error. Anything else thrown becomes SERVER_ERROR and is logged. */
export class ProblemError extends Error {
  constructor(readonly code: ProblemCode) {
    super(code);
  }
}

/** Reads a JSON body. A body that isn't JSON is the sender's mistake, not ours. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ProblemError('INVALID_REQUEST');
  }
}

/**
 * What a log may say about an unexpected error: its kind, its code and where it happened.
 * Never its message, which can repeat what a person sent, a row or a private link.
 */
function describe(error: unknown) {
  if (!(error instanceof Error)) return { error: 'Unknown error' };
  const { code } = error as { code?: unknown };
  return {
    error: error.constructor.name,
    ...(typeof code === 'string' && /^[A-Z0-9_]{1,30}$/.test(code) && { code }),
    at: (error.stack ?? '')
      .replace(error.message, '')
      .split('\n')
      .filter((line) => /^\s+at .+:\d+:\d+\)?$/.test(line))
      .map((line) => line.trim()),
  };
}

// Sign-in travels in a header, never in a cookie, so any website may ask without risk.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, idempotency-key',
  'Access-Control-Expose-Headers': 'x-request-id, retry-after',
};

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Run = (req: Request) => unknown;

/**
 * Wraps a function: request ID, CORS, method check, JSON answers and problem+json errors.
 * It logs the function's name, never the address, because private links carry secrets in theirs.
 */
export function handle(name: string, methods: Partial<Record<Method, Run>>) {
  const allowed = [...Object.keys(methods), 'OPTIONS'].join(', ');

  return async (req: Request): Promise<Response> => {
    const requestId = crypto.randomUUID();
    const started = performance.now();
    const headers = { ...CORS, 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...headers, 'Access-Control-Allow-Methods': allowed },
      });
    }

    let res: Response;
    try {
      const run = Object.hasOwn(methods, req.method) ? methods[req.method as Method] : undefined;
      if (!run) throw new ProblemError('WRONG_METHOD');
      res = Response.json(await run(req), { headers });
    } catch (error) {
      const code = error instanceof ProblemError ? error.code : 'SERVER_ERROR';
      if (code === 'SERVER_ERROR') {
        console.error(JSON.stringify({ function: name, requestId, ...describe(error) }));
      }
      const [status, title] = PROBLEMS[code];
      res = new Response(JSON.stringify({ type: 'about:blank', title, status, code, requestId }), {
        status,
        headers: {
          ...headers,
          'Content-Type': 'application/problem+json',
          ...(code === 'WRONG_METHOD' && { Allow: allowed }),
        },
      });
    }

    const ms = Math.round(performance.now() - started);
    console.log(
      JSON.stringify({ function: name, requestId, method: req.method, status: res.status, ms }),
    );
    return res;
  };
}
