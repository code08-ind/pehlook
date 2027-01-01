import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { db } from './db.ts';
import { type Call, logError, ProblemError, type Route } from './http.ts';

export interface Person {
  id: string;
  isAdult: boolean;
}

/** For many kinds of broken token the library throws, as if the fault were ours. */
async function readToken(token: string) {
  try {
    return await db().auth.getClaims(token);
  } catch (error) {
    if (isAuthRetryableFetchError(error)) throw error;
    logError('sign-in', error);
    return { data: null, error: new ProblemError('SIGN_IN_REQUIRED') };
  }
}

/** Checks the token's signature and date, then that this sign-in has not ended since. */
async function whoIs(req: Request): Promise<Person> {
  const token = /^Bearer (\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!token) throw new ProblemError('SIGN_IN_REQUIRED');

  const { data, error } = await readToken(token);
  // The sign-in service being away is our problem. Telling the app to sign out would be wrong.
  if (error && isAuthRetryableFetchError(error)) throw error;
  const claims = data?.claims;
  if (error || claims?.role !== 'authenticated' || !claims.sub || !claims.session_id) {
    throw new ProblemError('SIGN_IN_REQUIRED');
  }

  const found = await db()
    .rpc('signed_in', { p_user: claims.sub, p_session: claims.session_id })
    .maybeSingle<{ status: string; is_adult: boolean; wait_seconds: number }>()
    .throwOnError();
  if (!found.data) throw new ProblemError('SIGN_IN_REQUIRED');
  if (found.data.wait_seconds > 0) {
    throw new ProblemError('TOO_MANY_REQUESTS', found.data.wait_seconds);
  }
  if (found.data.status !== 'active') throw new ProblemError('ACCOUNT_PAUSED');
  return { id: claims.sub, isAdult: found.data.is_adult };
}

type Run = (call: Call & { person: Person }) => unknown;

/** Signed in, but not yet declared an adult. Only for reading the account and declaring it. */
export const account = (run: Run): Route => ({
  answer: async (call) => run({ ...call, person: await whoIs(call.req) }),
});

/** A signed-in adult: "User" in docs/04-API-Design.md. */
export const adult = (run: Run): Route =>
  account((call) => {
    if (!call.person.isAdult) throw new ProblemError('ADULTS_ONLY');
    return run(call);
  });
