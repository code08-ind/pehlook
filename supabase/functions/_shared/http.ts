import { z, type ZodType } from 'zod';

/** Titles for logs and developers. The apps show their own words for each code. */
const PROBLEMS = {
  INVALID_REQUEST: [400, 'Something in the request is missing or wrong'],
  SIGN_IN_REQUIRED: [401, 'Sign in first'],
  NO_CREDITS: [402, 'No previews are left'],
  FORBIDDEN: [403, 'Not allowed'],
  CONSENT_REQUIRED: [403, 'The needed consent is missing'],
  ADULTS_ONLY: [403, 'Declare that you are an adult first'],
  ACCOUNT_PAUSED: [403, 'This account is paused'],
  NOT_FOUND: [404, 'Not found'],
  WRONG_METHOD: [405, 'Wrong method'],
  WRONG_STATE: [409, 'Not allowed in the current state'],
  IDEMPOTENCY_CONFLICT: [409, 'This key was used for a different request'],
  PHOTO_UNREADABLE: [422, 'Not a photo this can read'],
  TOO_MANY_REQUESTS: [429, 'Too many tries'],
  SERVER_ERROR: [500, 'Something went wrong'],
  PREVIEWS_PAUSED: [503, 'No previews are made now'],
} as const;
export type ProblemCode = keyof typeof PROBLEMS;

/** Rules the database keeps itself, by the code it raises. See supabase/migrations. */
const RAISED: Record<string, ProblemCode> = {
  PH001: 'CONSENT_REQUIRED',
  PH002: 'WRONG_STATE',
  PH003: 'IDEMPOTENCY_CONFLICT',
  PH004: 'NOT_FOUND',
  PH005: 'PREVIEWS_PAUSED',
  PH006: 'INVALID_REQUEST',
  PH007: 'NO_CREDITS',
};

function problemOf(error: unknown): ProblemCode {
  if (error instanceof ProblemError) return error.code;
  const code = error instanceof Error && 'code' in error ? String(error.code) : '';
  return (Object.hasOwn(RAISED, code) && RAISED[code]) || 'SERVER_ERROR';
}

/** Throw this to send an error. Anything else thrown becomes SERVER_ERROR and is logged. */
export class ProblemError extends Error {
  constructor(
    readonly code: ProblemCode,
    /** Seconds until it may work again. */
    readonly retryAfter?: number,
  ) {
    super(code);
  }
}

/** The database can't keep an empty character or half of an emoji. */
function storable(key: string, value: unknown) {
  for (const text of [key, value]) {
    if (typeof text === 'string' && (text.includes('\0') || !text.isWellFormed())) {
      throw new TypeError('Not text');
    }
  }
  return value;
}

/** Reads a JSON body. A body that isn't JSON is the sender's mistake, not ours. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return JSON.parse(await req.text(), storable);
  } catch {
    throw new ProblemError('INVALID_REQUEST');
  }
}

/** Reads a JSON body of a known shape. What is wrong with it is not said, because it repeats the input. */
export async function readBody<T>(req: Request, shape: ZodType<T>): Promise<T> {
  const { success, data } = shape.safeParse(await readJson(req));
  if (!success) throw new ProblemError('INVALID_REQUEST');
  return data;
}

const uuid = z.uuid();

/** An ID from the address. One that can't exist is simply not found. */
export function idOf(part: string | undefined): string {
  const { success, data } = uuid.safeParse(part);
  if (!success) throw new ProblemError('NOT_FOUND');
  return data;
}

/** The `Idempotency-Key` header, which makes it safe to send a request twice. */
export function retryKey(req: Request): string {
  const { success, data } = uuid.safeParse(req.headers.get('idempotency-key'));
  if (!success) throw new ProblemError('INVALID_REQUEST');
  return data;
}

/** Return this to answer 201, or 202 for something that is made later, in place of 200. */
export class Created {
  constructor(
    readonly body: unknown,
    readonly status: 201 | 202 = 201,
  ) {}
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

/** For a problem the person never sees, because there is another way to go on. */
export const logError = (where: string, error: unknown) =>
  console.error(JSON.stringify({ function: where, ...describe(error) }));

// Sign-in travels in a header, never in a cookie, so any website may ask without risk.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, idempotency-key',
  'Access-Control-Expose-Headers': 'x-request-id, retry-after',
};

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface Call {
  req: Request;
  /** The parts of the address named in the route, such as `id` in `/devices/:id`. */
  params: Record<string, string>;
}

/** Who may call, and what then happens. Made by `open` here, or by `account` and `adult` in auth.ts. */
export interface Route {
  answer: (call: Call) => unknown;
}

/** For anyone, signed in or not. */
export const open = (run: (call: Call) => unknown): Route => ({ answer: run });

/** Each address after the function's name, and the methods it has. */
export type Routes = Record<string, Partial<Record<Method, Route>>>;

function find(routes: Routes, name: string, req: Request) {
  const parts = new URL(req.url).pathname.split('/').filter(Boolean);
  if (parts[0] === name) parts.shift();
  for (const [path, methods] of Object.entries(routes)) {
    const wanted = path.split('/').filter(Boolean);
    if (wanted.length !== parts.length) continue;
    const params: Record<string, string> = {};
    const same = wanted.every((part, i) => {
      if (!part.startsWith(':')) return part === parts[i];
      params[part.slice(1)] = parts[i]!;
      return true;
    });
    if (same) return { methods, params };
  }
}

/**
 * Wraps a function: request ID, CORS, address and method check, JSON answers and problem+json errors.
 * It logs the function's name, never the address, because private links carry secrets in theirs.
 */
export function handle(name: string, routes: Routes) {
  return async (req: Request): Promise<Response> => {
    const requestId = crypto.randomUUID();
    const started = performance.now();
    const headers = { ...CORS, 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
    const found = find(routes, name, req);
    const methods = found?.methods ?? {};
    const allowed = [...Object.keys(methods), 'OPTIONS'].join(', ');

    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...headers, 'Access-Control-Allow-Methods': allowed },
      });
    }

    let res: Response;
    try {
      if (!found) throw new ProblemError('NOT_FOUND');
      const route = Object.hasOwn(methods, req.method) ? methods[req.method as Method] : undefined;
      if (!route) throw new ProblemError('WRONG_METHOD');
      const answer = await route.answer({ req, params: found.params });
      res =
        answer instanceof Created
          ? Response.json(answer.body, { headers, status: answer.status })
          : Response.json(answer, { headers });
    } catch (error) {
      const code = problemOf(error);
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
          ...(error instanceof ProblemError &&
            error.retryAfter && { 'Retry-After': String(error.retryAfter) }),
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
