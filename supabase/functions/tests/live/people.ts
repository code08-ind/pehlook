import { assert } from '@std/assert';
import { anAdult, call, type SignedIn } from './local.ts';

export const send = (
  method: string,
  path: string,
  { token }: Pick<SignedIn, 'token'>,
  body?: unknown,
  key: string = crypto.randomUUID(),
) => call(method, `/functions/v1/${path}`, { token, body, headers: { 'idempotency-key': key } });

export interface Shopper extends SignedIn {
  photo: string;
  variant: string;
}

/** Someone who agreed, with a photo of themselves and an item of their own. */
export async function aShopper(): Promise<Shopper> {
  const person = await anAdult();
  const { policyVersion } = (await send('GET', 'me/consents', person)).body;
  await send('PUT', 'me/consents/preview_processing', person, { policyVersion });
  const file = Deno.readFileSync(new URL('../photos/phone.jpg', import.meta.url));
  const body = { kind: 'person', mimeType: 'image/jpeg', byteSize: file.length };
  const { id, upload } = (await send('POST', 'media', person, body)).body;
  const sent = await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file });
  await sent.body?.cancel();
  await send('POST', `media/${id}/complete`, person);
  const facts = [{ key: 'width_mm', value: 60, source: 'user_tape' }];
  const item = { name: 'Glasses', group: 'wearable', facts };
  const product = (await send('POST', 'products', person, item)).body;
  return { ...person, photo: id, variant: product.variants[0].id };
}

export const wish = ({ photo, variant }: Shopper) => ({
  kind: 'person',
  subjectMediaId: photo,
  items: [{ variantId: variant }],
});

/** Follows the cursors, `limit` at a time, and checks every page. */
export async function allPages<T>(
  path: string,
  person: SignedIn,
  page: { parse: (body: unknown) => { items: T[]; nextCursor: string | null } },
  limit = 2,
): Promise<T[]> {
  const all: T[] = [];
  for (let cursor: string | null = ''; cursor !== null;) {
    const more: string = cursor && `&cursor=${encodeURIComponent(cursor)}`;
    const answer = await send(
      'GET',
      `${path}${path.includes('?') ? '&' : '?'}limit=${limit}${more}`,
      person,
    );
    const { items, nextCursor } = page.parse(answer.body);
    assert(items.length <= limit);
    all.push(...items);
    cursor = nextCursor;
  }
  return all;
}
