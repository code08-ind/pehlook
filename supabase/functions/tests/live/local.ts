// Talks to the local Supabase as an app would. Needs `pnpm db:start`.
const URL = 'http://127.0.0.1:58321';
const INBOX = 'http://127.0.0.1:58324/api/v1';

/** The local keys, from the running Supabase, so none is written in the code. */
const settings = new TextDecoder().decode(
  (await new Deno.Command('pnpm', { args: ['exec', 'supabase', 'status', '-o', 'env'] }).output())
    .stdout,
);
export const local = (name: string) => {
  const value = new RegExp(`^${name}="?([^"\n]+)`, 'm').exec(settings)?.[1];
  if (!value) throw new Error(`${name} not found. Is the local Supabase running? pnpm db:start`);
  return value;
};
export const appKey = local('ANON_KEY');
export const serviceKey = local('SERVICE_ROLE_KEY');
export const databaseUrl = local('DB_URL');

export interface Answer {
  status: number;
  headers: Headers;
  // Tests look into answers of many shapes, and compare what they find.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

export async function call(
  method: string,
  path: string,
  {
    token,
    body,
    key = appKey,
    headers,
  }: { token?: string; body?: unknown; key?: string; headers?: Record<string, string> } = {},
): Promise<Answer> {
  const res = await fetch(`${URL}${path}`, {
    method,
    headers: {
      apikey: key,
      'content-type': 'application/json',
      ...(token && { authorization: `Bearer ${token}` }),
      ...headers,
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}
export const me = (method: string, token?: string, body?: unknown) =>
  call(method, '/functions/v1/me', { token, body });

/** Every test makes its own people, so tests can run side by side and more than once. */
export const newEmail = () => `test-${crypto.randomUUID()}@example.com`;

export const askCode = (email: string) => call('POST', '/auth/v1/otp', { body: { email } });
export const useCode = (email: string, token: string) =>
  call('POST', '/auth/v1/verify', { body: { type: 'email', email, token } });

/** The newest email to this address. */
export async function lastMail(email: string) {
  for (let i = 0; i < 40; i++) {
    const found = await (
      await fetch(`${INBOX}/search?query=${encodeURIComponent(`to:"${email}"`)}`)
    ).json();
    const id = found.messages?.[0]?.ID;
    if (id) {
      const mail = await (await fetch(`${INBOX}/message/${id}`)).json();
      return { subject: mail.Subject as string, html: mail.HTML as string };
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error('No email came');
}

// For some seconds after a start, the sign-in service sends its own email, which has no code.
for (let i = 0; ; i++) {
  const email = newEmail();
  await askCode(email);
  if (/\d{8}/.test((await lastMail(email)).subject)) break;
  if (i === 30) throw new Error('Emails have no code');
  await new Promise((done) => setTimeout(done, 1000));
}

export interface SignedIn {
  id: string;
  email: string;
  token: string;
  refresh: string;
}
const signedIn = (email: string, { body }: Answer): SignedIn => ({
  id: body.user.id,
  email,
  token: body.access_token,
  refresh: body.refresh_token,
});

export async function signIn(email = newEmail()): Promise<SignedIn> {
  const asked = await askCode(email);
  if (asked.status !== 200) throw new Error(`No code: ${asked.status}`);
  const code = /\b\d{8}\b/.exec((await lastMail(email)).subject)?.[0];
  const answer = await useCode(email, code!);
  if (answer.status !== 200) throw new Error(`Not signed in: ${answer.status}`);
  return signedIn(email, answer);
}

export async function anAdult() {
  const person = await signIn();
  await me('PATCH', person.token, { adult: true });
  return person;
}

/** Changes the database directly, as staff or a job would. */
export const asService = (method: string, path: string, body?: unknown) =>
  call(method, `/rest/v1/${path}`, { key: serviceKey, token: serviceKey, body });
